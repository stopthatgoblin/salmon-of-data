from copy import deepcopy
from datetime import datetime,timedelta,timezone
import json,tempfile,unittest
from unittest.mock import patch
from air_quality import collect as c

NOW=datetime(2026,12,6,20,tzinfo=timezone.utc)
def snapshot():
 return {'fetchedAt':c.iso(NOW),'stations':[{'code':'S'+str(i),'lat':54,'lon':-7,'region':'ni','series':{'pm25':{'hourly':[],'daily':[['2013-01-01',4.0]]}}} for i in range(20)]}
class CollectionTests(unittest.TestCase):
 def test_hourly_guard_includes_failed_attempt_and_next_hour_recovers(self):
  self.assertFalse(c.due({'lastAttempt':'2026-12-06T20:01:00Z'},NOW));self.assertTrue(c.due({'lastAttempt':'2026-12-06T19:59:00Z'},NOW))
 def test_daily_means_use_interval_end_and_preserve_old_history(self):
  d=snapshot();start=datetime(2026,12,5,tzinfo=timezone.utc)
  hours={int((start+timedelta(hours=i+1)).timestamp()*1000):float(i) for i in range(24)}
  hours[int((NOW+timedelta(hours=1)).timestamp()*1000)]=900
  out=c.merge_snapshot(d,{'S0':{'pm25':hours}},NOW)
  days=dict(out['stations'][0]['series']['pm25']['daily']);self.assertEqual(days['2026-12-05'],11.5);self.assertEqual(days['2013-01-01'],4)
  self.assertTrue(all(t<=NOW.timestamp()*1000 for t,v in out['stations'][0]['series']['pm25']['hourly']))
 def test_dst_days_need_75_percent_of_actual_local_hours(self):
  for day,count in [('2026-03-29',23),('2026-10-25',25)]:
   start=datetime.fromisoformat(day).replace(tzinfo=c.LOCAL)
   now=start+timedelta(days=2);minimum=__import__('math').ceil(count*.75)
   values={int(start.timestamp()*1000)+(i+1)*c.HOUR:10. for i in range(minimum)}
   out=c.merge_snapshot(snapshot(),{'S0':{'pm25':values}},now)
   self.assertEqual(dict(out['stations'][0]['series']['pm25']['daily'])[day],10)
   values.pop(max(values));out=c.merge_snapshot(snapshot(),{'S0':{'pm25':values}},now)
   self.assertNotIn(day,dict(out['stations'][0]['series']['pm25']['daily']))
 def test_eea_fixed_reporting_clock_validity_and_real_zero(self):
  import duckdb
  with tempfile.TemporaryDirectory() as root:
   path=c.Path(root)/'source.parquet'
   with duckdb.connect() as con:
    con.execute("CREATE TABLE source AS SELECT 6001 AS Pollutant, TIMESTAMP '2026-12-06 19:00:00' AS End, CAST(0.0 AS DOUBLE) AS Value, 1 AS Validity, 'hour' AS AggType, 'ug.m-3' AS Unit")
    con.execute("INSERT INTO source VALUES (6001,TIMESTAMP '2026-12-06 20:00:00',900,0,'hour','ug.m-3')")
    con.execute("COPY source TO ? (FORMAT PARQUET)",[str(path)])
   rows=c.eea_rows(path)['pm25'];self.assertEqual(rows,{int(datetime(2026,12,6,18,tzinfo=timezone.utc).timestamp()*1000):0.0})
 def test_publish_commit_order_two_writes_and_unchanged_one_write(self):
  with tempfile.TemporaryDirectory() as root:
   store=c.LocalStore(root);d=snapshot();p=c.publish(store,d,None,NOW);self.assertEqual(store.writes,2)
   self.assertIsNotNone(store.get(c.PREFIX+p['version']))
   store=c.LocalStore(root);d['fetchedAt']=c.iso(NOW+timedelta(hours=1));p2=c.publish(store,d,p,NOW+timedelta(hours=1));self.assertEqual(store.writes,1);self.assertEqual(p['version'],p2['version'])
 def test_failed_source_run_keeps_previous_accepted_version(self):
  with tempfile.TemporaryDirectory() as root:
   store=c.LocalStore(root);p=c.publish(store,snapshot(),None,NOW);store=c.LocalStore(root)
   with patch.object(c,'collect',side_effect=RuntimeError('source failed')):
    with self.assertRaises(RuntimeError):c.run(store,NOW+timedelta(hours=1))
   self.assertEqual(store.get_json(c.POINTER)['version'],p['version']);self.assertEqual(store.writes,1)
 def test_full_day_changed_publications_cost_at_most_48_writes(self):
  with tempfile.TemporaryDirectory() as root:
   p=None;total=0
   for hour in range(24):
    store=c.LocalStore(root);d=snapshot();d['stations'][0]['series']['pm25']['daily'].append(['2026-12-05',hour]);p=c.publish(store,d,p,NOW+timedelta(hours=hour));total+=store.writes
   self.assertEqual(total,48);self.assertEqual(len(list((c.Path(root)/c.PREFIX).iterdir())),3)

class EPACollectionTests(unittest.TestCase):
 def page(self,code='EPA-22'):
  return ('''var monitor = {"code":"'''+code+'''"};
  series: [{name: 'PM<sub>2.5</sub>',data: [
   [Date.UTC(2026,11,7,21,0,0),7.5], [Date.UTC(2026,11,7,20,0,0),0],
   [Date.UTC(2026,11,7,19,0,0),null], [Date.UTC(2026,11,7,18,0,0),-1],
   [Date.UTC(2026,11,7,21,15,0),999]
   //endforeach
  ]}, {name: 'O<sub>3</sub>',data: [[Date.UTC(2026,6,1,12,0,0),40.3] //endforeach
  ]}, {name: 'SO<sub>2</sub>',data: [[Date.UTC(2026,11,7,21,0,0),1.3] //endforeach
  ]}];''').encode()
 def test_public_hourly_means_keep_utc_zero_and_supported_pollutants(self):
  out=c.epa_rows(self.page(),'EPA-22')
  t=int(datetime(2026,12,7,21,tzinfo=c.UTC).timestamp()*1000)
  self.assertEqual(out['pm25'],{t:7.5,t-c.HOUR:0.0})
  self.assertEqual(out['o3'],{int(datetime(2026,7,1,12,tzinfo=c.UTC).timestamp()*1000):40.3})
  self.assertNotIn('so2',out)
 def test_changed_or_wrong_station_pages_fail_without_losing_accepted_data(self):
  for raw in [b'<html>Unavailable</html>',self.page('EPA-23'),b'var monitor = {"code":"EPA-22"};']:
   with self.assertRaises(ValueError):c.epa_rows(raw,'EPA-22')
 def test_epa_current_means_override_delayed_eea_values_and_backfill_survives(self):
  d=snapshot();d['stations'][0].update(code='EPA-22',region='roi',eeaCode='IE0028A')
  now=datetime(2026,12,7,22,tzinfo=c.UTC);t=int(datetime(2026,12,7,21,tzinfo=c.UTC).timestamp()*1000)
  def fetch(url,payload=None):return self.page() if 'airquality.ie/station/' in url else b'[]' if 'airqualityni.co.uk' in url else b'parquet'
  with patch.object(c,'eea_urls',return_value=['https://example.blob.core.windows.net/IE0028ASample.parquet']),patch.object(c,'download',side_effect=fetch),patch.object(c,'eea_rows',return_value={'pm25':{t:1,t-24*c.HOUR:2}}):
   out=c.collect(d,now)
  rows=dict(out['stations'][0]['series']['pm25']['hourly'])
  self.assertEqual(rows[t],7.5);self.assertEqual(rows[t-24*c.HOUR],2)
  self.assertEqual(dict(out['stations'][0]['series']['pm25']['daily'])['2013-01-01'],4.0)

class EPASourceFailureTests(unittest.TestCase):
 def test_delayed_or_failed_roi_does_not_discard_fresh_ni_or_accepted_roi(self):
  d=snapshot();d['stations'][0].update(code='EPA-22',region='roi',eeaCode='IE0028A')
  old=int((NOW-timedelta(hours=12)).timestamp()*1000);new=int(NOW.timestamp()*1000)
  d['stations'][0]['series']['pm25']['hourly']=[[old,8.0]]
  ni=json.dumps([{'json':json.dumps({'series':[{'name':'PM2.5','data':[[new,3.0]]}]})}]).encode()
  def fetch(url,payload=None):return b'<html>Unavailable</html>' if 'airquality.ie/station/' in url else ni
  with patch.object(c,'eea_urls',return_value=[]),patch.object(c,'download',side_effect=fetch):out=c.collect(d,NOW)
  self.assertEqual(out['stations'][0]['series']['pm25']['hourly'],[[old,8.0]])
  self.assertEqual(out['stations'][1]['series']['pm25']['hourly'],[[new,3.0]])
  self.assertTrue(any('EPA-22' in warning for warning in out['collectionWarnings']))

if __name__=='__main__':unittest.main()
