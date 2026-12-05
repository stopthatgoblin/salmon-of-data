"""Apply published table observations reviewed 5 December; preserve frozen scenarios."""
from pathlib import Path
import csv, hashlib, json, statistics, subprocess, sys
R=Path(__file__).resolve().parents[1]; P=R/'public/data'; A=P/'ai'; D='2026-12-05'
def read(p): return json.loads(p.read_text())
def write(p,v): p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
assert not (P/f'refresh-{D}.json').exists() and not (A/f'refresh-{D}.json').exists()
frozen={str(p.relative_to(R)):sha(p) for p in (P/'scenarios-v1.json',A/'frozen-metrics-v1.json')}
# Published table figures; source files could not be downloaded in this environment.
new={'food':[{'date':'2026-10','value':133.7},{'date':'2026-11','value':132.0}], 'rice':[{'date':'2026-11','value':512.0}], 'maize':[{'date':'2026-10','value':220.3},{'date':'2026-11','value':211.8}], 'sugar':[{'date':'2026-11','value':0.39}], 'palm':[{'date':'2026-10','value':1125.0},{'date':'2026-11','value':1086.0}], 'coffee':[{'date':'2026-11','value':3.32}], 'enso':[{'date':'2026-10','value':2.2}]}
sources=[{'name':'World Bank December 2026 Pink Sheet','url':'https://thedocs.worldbank.org/en/doc/74e8be41ceb20fa0da750cda2f6b9e4e-0050012026/related/CMO-Pink-Sheet-December-2026.pdf','retrievedOn':D,'note':'Published September–November table values transcribed; October maize and palm revised.'},{'name':'FAO Food Price Index','url':'https://www.fao.org/worldfoodsituation/foodpricesindex','retrievedOn':D,'note':'November 132.0; October 133.7 inferred from published 1.7-point decline in rounded headline values.'},{'name':'NOAA RONI','url':'https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/','retrievedOn':D,'note':'September–November season 2.2°C, dated to October.'}]
write(P/f'refresh-{D}.json',{'checkedAt':D,'newActuals':new,'sources':sources,'frozenFileSha256':frozen['public/data/scenarios-v1.json'],'policy':'Published table values transcribed; full source downloads unavailable; frozen scenarios unchanged.'})
subprocess.run([sys.executable,str(R/'scripts/build-data.py')],check=True,cwd=R)
snap=read(R/'data/ai/dashboard.json'); ms={m['id']:m for m in snap['metrics']}; updates={}
def series(name):
 with (R/'data/ai/raw/2026-10-16'/f'{name}.csv').open() as f:return {r['observation_date']:float(r[name]) for r in csv.DictReader(f) if r[name] and r[name]!='.'}
def update(name,vals):
 m=ms[name]; old={x['date']:x['value'] for x in m['data']}; vals={d:round(v,6) for d,v in vals.items() if d>='2015-01-01'}
 assert set(old)<=set(vals)
 changes=[{'date':d,'value':v,**({'previousValue':old[d]} if d in old else {})} for d,v in sorted(vals.items()) if d not in old or abs(old[d]-v)>0.0000005]
 m['data']=[{'date':d,'value':v} for d,v in sorted(vals.items())];m['actualsUpdatedAt']=D;updates[name]=changes
 with (A/f'{name}.csv').open('w',newline='') as f:
  w=csv.writer(f);w.writerow(['observation_date','metric_value','unit']);w.writerows((d,f'{v:.6f}'.rstrip('0').rstrip('.'),'Index · 2019 average = 100') for d,v in sorted(vals.items()))
pro=series('JTS540099HIR');priv=series('JTS1000HIR');pro.update({'2026-08-01':4.3,'2026-09-01':4.4,'2026-10-01':4.4});priv.update({'2026-09-01':3.8,'2026-10-01':3.7})
dates=sorted(pro.keys()&priv.keys()); ratios={}
for i in range(2,len(dates)):
 ds=dates[i-2:i+1]
 if all(int(ds[j][:4])*12+int(ds[j][5:7])-int(ds[j-1][:4])*12-int(ds[j-1][5:7])==1 for j in (1,2)):ratios[dates[i]]=statistics.mean(pro[x] for x in ds)/statistics.mean(priv[x] for x in ds)
base=statistics.mean(v for d,v in ratios.items() if d.startswith('2019-'));update('hiring',{d:v/base*100 for d,v in ratios.items()})
ms['hiring']['components']=[{'label':'Professional & business','value':f"{statistics.mean(pro[x] for x in dates[-3:]):.2f}%",'detail':'Hires per employee · 3-month mean'},{'label':'Total private sector','value':f"{statistics.mean(priv[x] for x in dates[-3:]):.2f}%",'detail':'Hires per employee · 3-month mean'}]
s=series('CES6054000001');p=series('USPRIV');s.update({'2026-08-01':10843.8,'2026-09-01':10847.5,'2026-10-01':10879.7,'2026-11-01':10894.4});p.update({'2026-08-01':135724,'2026-09-01':135745,'2026-10-01':135886,'2026-11-01':135892});ratios={d:s[d]/p[d] for d in s.keys()&p.keys()};base=statistics.mean(v for d,v in ratios.items() if d.startswith('2019-'));update('employment',{d:v/base*100 for d,v in ratios.items()})
ms['employment']['components'][0]['value']='10.89m'
e=series('CES6000000003');e.update({'2026-08-01':45.83,'2026-09-01':46.09,'2026-10-01':46.16});c=series('CPIAUCSL');c.update({'2026-06-01':332.568,'2026-07-01':332.813,'2026-08-01':334.131,'2026-09-01':336.298,'2026-10-01':337.476});ratios={d:e[d]/c[d] for d in e.keys()&c.keys()};base=statistics.mean(v for d,v in ratios.items() if d.startswith('2019-'));update('real-pay',{d:v/base*100 for d,v in ratios.items()})
snap['actualsUpdatedAt']=D;write(R/'data/ai/dashboard.json',snap);write(A/'dashboard-snapshot.json',snap)
write(A/f'refresh-{D}.json',{'checkedAt':D,'metricsUpdated':updates,'sources':[{'url':'https://www.bls.gov/news.release/jolts.t02.htm','note':'Seasonally adjusted hires rates, including revised September.'},{'url':'https://www.bls.gov/news.release/empsit.t17.htm','note':'Professional, scientific and technical and total private payrolls, including revisions.'},{'url':'https://fred.stlouisfed.org/data/CES6000000003','note':'Revised earnings; November $46.23 awaits November CPI.'}],'checks':{'recruitment':'Both Indeed files match the 22 November captures; latest observation remains 13 November.','graduates':'Source downloads inaccessible; not verified.','canada':'Q3 release scheduled 15 December.','realPay':'September and October earnings revised; November CPI due 10 December.','method':'Published recent values transcribed over retained full historical captures; not a full source revision audit.'},'frozenFileSha256':frozen})
cal=read(R/'data/release-calendar.json'); done={'US job openings and labour turnover':['hiring: 2026-10-01'], 'World Bank commodity prices':['rice, maize, sugar, palm, coffee: 2026-11'], 'FAO Food Price Index':['food: 2026-11 = 132.0'], 'US employment situation':['employment: 2026-11-01'], 'NOAA Relative Oceanic Niño Index':['enso: 2026-10 = 2.2°C']}
for ev in list(cal['entries']):
 if ev['title'] in done and (ev.get('date') or ev.get('month',''))[:7]=='2026-12' and (not ev.get('date') or ev['date']<='2026-12-05'):
  cal['entries'].remove(ev);ev.update(checkedAt=D,importedAt=D,actualsAdded=done[ev['title']]);
  if ev.get('date'):ev['publishedAt']=ev['date']
  if ev['title']=='NOAA Relative Oceanic Niño Index':ev['note']='September–November observation available by 5 December; exact publication day not confirmed.'
  cal['completedReleases'].append(ev)
for title,date,ref,metrics,url,time in [('US job openings and labour turnover','2027-01-05','November 2026',['Actual hiring'],'https://www.bls.gov/schedule/news_release/jolts.htm','10:00 US Eastern'),('US employment situation','2027-01-08','December 2026',['Employment','Real pay · earnings input'],'https://www.bls.gov/schedule/news_release/empsit.htm','08:30 US Eastern'),('US consumer prices','2027-01-13','December 2026',['Real pay'],'https://www.bls.gov/schedule/news_release/cpi.htm','08:30 US Eastern'),('FAO Food Price Index','2027-01-08','December 2026',['Food basket'],'https://www.fao.org/worldfoodsituation/foodpricesindex',None)]:
 cal['entries'].append(dict(tracker='el-nino' if title.startswith('FAO') else 'ai',frequency='monthly',date=date,title=title,referencePeriod=ref,metrics=metrics,sourceUrl=url,time=time,status='Confirmed',checkedAt=D))
cal['entries'].sort(key=lambda e:(e.get('date') or e['month']+'-01',e['title']));cal['completedReleases'].sort(key=lambda e:(e.get('date') or e.get('month') or '',e['title']));cal['checkedAt']=cal['lastReleaseReviewAt']=D;cal['through']='2027-01-31'
write(R/'data/release-calendar.json',cal);write(P/'release-calendar.json',cal)
a=read(R/'data/ai/release-calendar.json');a.update(checkedAt=D,lastReleaseReviewAt=D,through='2027-01-31',entries=[e for e in cal['entries'] if e['tracker']=='ai' and e.get('date')],provisional=[e for e in cal['entries'] if e['tracker']=='ai' and not e.get('date')],completedReleases=[e for e in cal['completedReleases'] if e['tracker']=='ai']);write(R/'data/ai/release-calendar.json',a);write(A/'release-calendar.json',a)
assert all(sha(R/p)==v for p,v in frozen.items())
print(json.dumps(updates,indent=2))
