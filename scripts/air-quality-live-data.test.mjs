import test from 'node:test';
import assert from 'node:assert/strict';
import {observationFor,latestObservationTime} from '../components/air-quality/live-data.js';
const hour=3600000,now=Date.parse('2026-12-07T22:00:00Z');
const station=rows=>({series:{pm25:{hourly:rows}}});
test('a delayed ROI majority cannot hold back fresh NI readings',()=>{
 const ni=station([[now,7.5]]),roi=station([[now-15*hour,2.8]]);
 const stations=[ni,...Array(13).fill(roi)];
 assert.equal(latestObservationTime(stations,now),now);
 assert.deepEqual(observationFor(ni,'pm25',now,true),[now,7.5]);
 assert.deepEqual(observationFor(roi,'pm25',now,true),[now-15*hour,2.8]);
 assert.equal(observationFor(roi,'pm25',now),null);
});
test('latest readings exclude future and old values while replay never carries values forward',()=>{
 const s=station([[now-24*hour,5],[now-hour,0],[now+hour,100]]);
 assert.equal(latestObservationTime([s],now),now-hour);
 assert.deepEqual(observationFor(s,'pm25',now,true),[now-hour,0]);
 assert.deepEqual(observationFor(s,'pm25',now-hour),[now-hour,0]);
 assert.equal(observationFor(s,'pm25',now),null);
 assert.equal(observationFor(station([[now-24*hour,5]]),'pm25',now,true),null);
 assert.equal(observationFor(s,'o3',now,true),null);
 assert.equal(latestObservationTime([station([])],now),null);
});
