"""Hourly public observations. All stations share one snapshot and commit pointer.
Heavy Parquet processing runs in Actions, not in a request-time Worker.
"""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime,timedelta,timezone,date
import hashlib,json,math,os,re,statistics,tempfile,time
from pathlib import Path
import urllib.request,urllib.error,urllib.parse
from zoneinfo import ZoneInfo

ROOT=Path(__file__).resolve().parents[1]
UTC=timezone.utc
LOCAL=ZoneInfo('Europe/Dublin')
HOUR=3600000
POINTER='air-quality/current'
PREFIX='air-quality/public/'
BASELINE=ROOT/'public/data/air-quality/baseline.json'
POLLUTANTS={'PM2.5':'pm25','PM10':'pm10','NO2':'no2','O3':'o3',6001:'pm25',5:'pm10',8:'no2',7:'o3'}
EEA='https://eeadmz1-downloads-api-appservice.azurewebsites.net'
MAX_BYTES=20*1024*1024

def encode(data):return json.dumps(data,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
def iso(now):return now.astimezone(UTC).isoformat(timespec='seconds')
def stamp(text):return datetime.fromisoformat(text.replace('Z','+00:00'))
def due(pointer,now):
 last=stamp(pointer['lastAttempt']) if pointer and pointer.get('lastAttempt') else None
 return last is None or int(last.timestamp()//3600)<int(now.timestamp()//3600)

class Store:
 def __init__(self):
  account=os.environ['CLOUDFLARE_ACCOUNT_ID'];namespace=os.environ['AIR_QUALITY_KV_NAMESPACE_ID']
  if not all(re.fullmatch('[a-f0-9]{32}',v) for v in [account,namespace]):raise ValueError('Invalid publication configuration')
  self.base=f'https://api.cloudflare.com/client/v4/accounts/{account}/storage/kv/namespaces/{namespace}/values/'
  self.token=os.environ['CLOUDFLARE_API_TOKEN'];self.writes=0
 def request(self,method,key,raw=None):
  if not key.startswith('air-quality/'):raise ValueError('Air quality key outside its prefix')
  if method=='PUT':
   self.writes+=1
   if self.writes>2 or len(raw)>MAX_BYTES:raise ValueError('Air quality publication exceeds its two-write/20-MiB budget')
  req=urllib.request.Request(self.base+urllib.parse.quote(key,safe=''),data=raw,method=method,headers={'Authorization':'Bearer '+self.token,'Content-Type':'application/json'})
  for attempt in range(2):
   try:
    with urllib.request.urlopen(req,timeout=60) as response:body=response.read()
    if method!='GET' and not json.loads(body).get('success'):raise RuntimeError('Cloudflare rejected publication')
    return body
   except urllib.error.HTTPError as error:
    if method=='GET' and error.code==404:return None
    if error.code not in (500,502,503,504) or attempt:raise RuntimeError(f'Air quality storage {method}: HTTP {error.code}') from None
   except (urllib.error.URLError,TimeoutError):
    if attempt:raise RuntimeError('Air quality storage connection failed') from None
   time.sleep(1)
 def get(self,key):return self.request('GET',key)
 def get_json(self,key):
  raw=self.get(key);return json.loads(raw) if raw else None
 def put(self,key,raw):return self.request('PUT',key,raw)
 def delete(self,key):return self.request('DELETE',key)

class LocalStore:
 def __init__(self,root):self.root=Path(root);self.writes=0
 def get(self,key):
  p=self.root/key;return p.read_bytes() if p.exists() else None
 def get_json(self,key):
  raw=self.get(key);return json.loads(raw) if raw else None
 def put(self,key,raw):
  self.writes+=1
  if self.writes>2 or len(raw)>MAX_BYTES:raise ValueError('Publication budget exceeded')
  p=self.root/key;p.parent.mkdir(parents=True,exist_ok=True);tmp=p.with_suffix('.tmp');tmp.write_bytes(raw);tmp.replace(p)
 def delete(self,key):(self.root/key).unlink(missing_ok=True)

def download(url,payload=None):
 req=urllib.request.Request(url,data=encode(payload) if payload else None,headers={'Content-Type':'application/json','User-Agent':'SalmonOfDataAirQuality/1'})
 with urllib.request.urlopen(req,timeout=60) as response:return response.read()

def eea_urls(stations,now):
 codes={s['eeaCode'] for s in stations if s.get('eeaCode')}
 query={'countries':['IE'],'cities':[],'pollutants':['http://dd.eionet.europa.eu/vocabulary/aq/pollutant/'+p for p in ['6001','5','8','7']],'dataset':1,'dateTimeStart':iso(now-timedelta(days=3)),'dateTimeEnd':iso(now),'aggregationType':'hour'}
 urls=download(EEA+'/ParquetFile/urls',query).decode('utf-8-sig').splitlines()
 accepted=[]
 for url in urls:
  parsed=urllib.parse.urlparse(url)
  if parsed.scheme!='https' or not parsed.hostname or not parsed.hostname.endswith('.blob.core.windows.net'):continue
  if any(code+'Sample' in parsed.path for code in codes):accepted.append(url)
 return accepted

def ni_rows(raw):
 result=defaultdict(dict)
 for graph in json.loads(raw):
  for series in json.loads(graph['json']).get('series',[]):
   p=POLLUTANTS.get(series['name'])
   if not p:continue
   for t,v in series['data']:
    if isinstance(t,(int,float)) and isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) and v>=0:result[p][int(t)]=float(v)
 return result

def epa_rows(raw,code):
 # Parse the public station chart as data; never execute embedded JavaScript.
 text=raw.decode('utf-8-sig');match=re.search(r'var monitor\s*=\s*',text)
 if not match:raise ValueError('EPA station metadata missing')
 monitor=json.JSONDecoder().raw_decode(text[match.end():])[0]
 if monitor.get('code')!=code:raise ValueError('EPA station code mismatch')
 result=defaultdict(dict)
 for name,points in re.findall(r"name:\s*'([^']+)'.*?data:\s*\[(.*?)//endforeach",text,re.S):
  pollutant=POLLUTANTS.get(re.sub(r'<[^>]+>','',name))
  if not pollutant:continue
  for match in re.finditer(r'\[\s*Date\.UTC\(([^)]+)\)\s*,\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*\]',points):
   fields=[int(part.strip()) for part in match.group(1).split(',')]
   if len(fields)!=6:raise ValueError('Unexpected EPA chart timestamp')
   year,month,day,hour,minute,second=fields
   # Date.UTC explicitly specifies UTC; do not apply the EEA reporting offset.
   at=datetime(year,month+1,day,hour,minute,second,tzinfo=UTC)
   value=float(match.group(2))
   if minute==0 and second==0 and math.isfinite(value) and 0<=value<10000:
    result[pollutant][int(at.timestamp()*1000)]=value
 if not any(result.values()):raise ValueError('EPA station has no hourly chart readings')
 return result

def eea_rows(path):
 import duckdb
 with duckdb.connect() as con:rows=con.execute('SELECT "Pollutant","End",CAST("Value" AS DOUBLE),"Validity","AggType","Unit" FROM read_parquet(?)',[str(path)]).fetchall()
 result=defaultdict(dict)
 for pollutant,end,value,validity,aggregation,unit in rows:
  p=POLLUTANTS.get(pollutant)
  if not p or aggregation!='hour' or validity!=1:continue
  if unit not in ['ug.m-3','µg/m3','ug/m3']:raise ValueError('Unexpected EEA concentration unit')
  if value is not None and math.isfinite(value) and 0<=value<10000:
   # EEA reporting time is fixed UTC+01, including Irish winter observations.
   t=int(end.replace(tzinfo=timezone(timedelta(hours=1))).timestamp()*1000);result[p][t]=value
 return result

def merge_snapshot(previous,updates,now,warnings=None):
 result=deepcopy(previous);cutoff=int((now-timedelta(days=36)).timestamp()*1000);end=int(now.timestamp()*1000)
 for station in result['stations']:
  incoming=updates.get(station['code'],{})
  for p,new in incoming.items():
   if p not in station['series']:station['series'][p]={'hourly':[],'daily':[]}
   values=station['series'][p];hours=dict(values['hourly']);hours.update({t:round(v,3) for t,v in new.items() if t<=end})
   groups=defaultdict(list)
   for t,v in sorted(hours.items()):
    day=(datetime.fromtimestamp(t/1000,UTC)-timedelta(seconds=1)).astimezone(LOCAL).date();groups[day].append(v)
   days=dict(values['daily'])
   for d,rows in groups.items():
    start=datetime(d.year,d.month,d.day,tzinfo=LOCAL);expected=int(((start+timedelta(days=1)).timestamp()-start.timestamp())/3600)
    if len(rows)>=math.ceil(expected*.75):days[d.isoformat()]=round(statistics.mean(rows),3)
   values['daily']=sorted(days.items());values['hourly']=[[t,v] for t,v in sorted(hours.items()) if cutoff<=t<=end]
   if hours:values['firstHourly']=min(values.get('firstHourly',min(hours)),min(hours));values['lastHourly']=max(hours)
  # Prune every pollutant even if this source failed; keep its latest observation
  # separately in lastHourly so a delayed source can be identified honestly.
  for values in station['series'].values():values['hourly']=[row for row in values['hourly'] if cutoff<=row[0]<=end]
 result.update(builtAt=iso(now),fetchedAt=iso(now),collectionWarnings=warnings or [])
 validate(result,now)
 return result

def validate(data,now):
 if len(data.get('stations',[]))!=20:raise ValueError('The reviewed 20-station mapping must be retained')
 for station in data['stations']:
  if not -12<station['lon']<-4 or not 50<station['lat']<57:raise ValueError('Invalid station coordinates')
  for p,values in station['series'].items():
   if p not in ['pm25','pm10','no2','o3']:raise ValueError('Unsupported pollutant')
   for rows in [values['hourly'],values['daily']]:
    if rows!=sorted(rows) or len({row[0] for row in rows})!=len(rows):raise ValueError('Duplicate or unsorted observations')
    if any(not isinstance(v,(int,float)) or not math.isfinite(v) or v<0 for _,v in rows):raise ValueError('Invalid concentration')
   if any(t>now.timestamp()*1000 for t,v in values['hourly']):raise ValueError('Future observation')
 if len(encode(data))>MAX_BYTES:raise ValueError('Snapshot exceeds conservative storage limit')

def collect(previous,now):
 updates=defaultdict(lambda:defaultdict(dict));warnings=[];ni=[s for s in previous['stations'] if s['region']=='ni'];roi=[s for s in previous['stations'] if s['region']!='ni']
 jobs=[(s['code'],'https://www.airqualityni.co.uk/api/site/graph/'+s['code']+'/90','ni') for s in ni]
 try:
  urls=eea_urls(roi,now)
  for url in urls:
   station=next(s for s in roi if s['eeaCode']+'Sample' in url);jobs.append((station['code'],url,'eea'))
  if not urls:warnings.append('EPA/EEA: no current files returned')
 except Exception as error:warnings.append('EPA/EEA listing: '+type(error).__name__)
 # EEA fills delayed/backfilled history; the EPA station chart takes precedence
 # for current hourly means. pool.map preserves this source-priority order.
 jobs.extend((s['code'],'https://airquality.ie/station/'+s['code'],'epa') for s in roi)
 def fetch(job):
  code,url,kind=job
  try:
   raw=download(url)
   if kind=='ni':return code,ni_rows(raw),None
   if kind=='epa':return code,epa_rows(raw,code),None
   with tempfile.NamedTemporaryFile(suffix='.parquet') as tmp:
    tmp.write(raw);tmp.flush();return code,eea_rows(tmp.name),None
  except Exception as error:return code,None,code+': '+type(error).__name__
 with ThreadPoolExecutor(max_workers=4) as pool:
  for code,rows,error in pool.map(fetch,jobs):
   if error:warnings.append(error)
   else:
    for p,values in rows.items():updates[code][p].update(values)
 if not any(values for pollutants in updates.values() for values in pollutants.values()):raise RuntimeError('All observation sources failed; accepted snapshot retained')
 result=merge_snapshot(previous,updates,now,warnings)
 result.setdefault('sources',{})['roiLive']='https://airquality.ie/'
 result.setdefault('method',{})['filter']='Published non-negative hourly means from NI Air and EPA. Valid EEA observations fill historical gaps. Missing, negative and future values excluded.'
 return result

def publish(store,snapshot,pointer,now):
 validate(snapshot,now);raw=encode(snapshot);version=hashlib.sha256(raw).hexdigest()[:24]
 # Ignore retrieval timestamps when detecting unchanged station observations.
 digest=hashlib.sha256(encode(snapshot['stations'])).hexdigest()
 if pointer and pointer.get('dataDigest')==digest:
  next_pointer={**pointer,'lastAttempt':iso(now),'lastChecked':iso(now),'lastError':None}
  store.put(POINTER,encode(next_pointer));return next_pointer
 records=[{'version':version,'collectedAt':snapshot['fetchedAt']}] + [r for r in (pointer or {}).get('records',[]) if r['version']!=version][:2]
 next_pointer={'schema':1,'version':version,'dataDigest':digest,'records':records,'lastAttempt':iso(now),'lastChecked':iso(now),'lastSuccess':iso(now),'lastError':None}
 store.put(PREFIX+version,raw);store.put(POINTER,encode(next_pointer))
 for old in (pointer or {}).get('records',[]):
  if old['version'] not in {r['version'] for r in records}:store.delete(PREFIX+old['version'])
 return next_pointer

def run(store,now=None,automatic=False,seed_only=False):
 now=now or datetime.now(UTC);pointer=store.get_json(POINTER)
 if automatic and not due(pointer,now):return {'action':'skip','reason':'already checked this UTC hour'}
 previous=None
 if pointer:
  for record in pointer.get('records',[]):
   raw=store.get(PREFIX+record['version'])
   if raw and hashlib.sha256(raw).hexdigest()[:24]==record['version']:previous=json.loads(raw);break
  if previous is None:raise RuntimeError('Accepted air quality snapshot unavailable; retry after storage propagation')
 else:previous=json.loads(BASELINE.read_bytes())
 try:
  snapshot=previous if seed_only else collect(previous,now)
  validate(snapshot,now);pointer=publish(store,snapshot,pointer,now)
  return {'action':'published','version':pointer['version'],'writes':store.writes,'sourceWarnings':snapshot.get('collectionWarnings',[])}
 except Exception as error:
  # Never replace a successful public version with partial/unvalidated output.
  if pointer:store.put(POINTER,encode({**pointer,'lastAttempt':iso(now),'lastError':type(error).__name__}))
  raise

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--local-dir');parser.add_argument('--automatic',action='store_true');parser.add_argument('--seed-only',action='store_true');args=parser.parse_args()
 print(json.dumps(run(LocalStore(args.local_dir) if args.local_dir else Store(),automatic=args.automatic,seed_only=args.seed_only)))
