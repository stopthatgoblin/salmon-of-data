import assert from 'node:assert/strict';
import fs from 'node:fs';
import {test} from 'node:test';
import {replaySnapshot,validateReplayManifest,mountReplay} from '../components/electricity/replay.js';
import {applicableOutages,assetStatusMarkup} from '../components/electricity/asset-status.js';
const read=path=>JSON.parse(fs.readFileSync(path));
const live=region=>read(`public/data/${region}-electricity/snapshot.json`);
const day=(region,date)=>read(`public/data/electricity-replay/${region}/${date}.json`);

test('historical NI clears current availability, forecasts and dispatch provenance',()=>{
  const source=day('ni','2026-09-01'),data=replaySnapshot(source,source.rows[0],live('ni'),'ni');
  assert.equal(data.moyleAvailable,null);
  assert.equal(data.stations[0].available,null);
  assert.equal(data.stations[0].maximum,null);
  assert.equal(data.expectedPeaks,null);
  assert.equal(data.dispatchPublished,null);
  assert.equal(data.technicalSource,null);
  assert.equal(data.stations[0].units[0].availabilitySource,null);
  assert.equal(data.demand,data.generation+data.moyle+data.northSouth);
  assert.equal(data.stations[0].units[0].status,'Metered half-hour average');
});

test('historical ROI retains pumping and reconciles domestic components without changing reported generation',()=>{
  const source=day('roi','2026-09-09'),data=replaySnapshot(source,source.rows[0],live('roi'),'roi');
  assert.ok(data.stations.find(s=>s.id==='turlough-hill').output<0);
  assert.equal(data.generation,source.rows[0].grid[source.gridKeys.indexOf('generation')]);
  const domestic=data.stations.reduce((n,s)=>n+s.output,0)+data.wind+data.solar+data.other;
  assert.ok(Math.abs(domestic-data.generation-data.reconciliation)<1e-6);
  assert.ok(Math.abs(domestic+data.imports-data.demand)<1e-6);
  assert.equal(data.stations.length,17);
  const partial=structuredClone(source.rows[0]);partial.outputs.pop();
  assert.throws(()=>replaySnapshot(source,partial,live('roi'),'roi'),/Incomplete/);
});

test('archive supports a different station display order and rejects external file URLs',()=>{
  const manifest=read('public/data/electricity-replay/ni/manifest.json');
  validateReplayManifest({...manifest,stationIds:[...manifest.stationIds].reverse()},'ni',live('ni'));
  const changed=structuredClone(manifest);changed.days[0].url='https://other.example/history.json';
  assert.throws(()=>validateReplayManifest(changed,'ni',live('ni')),/Invalid archive/);
});

test('clock-change readings remain distinct and captured proxies are labelled separately from meters',()=>{
  const source=day('ni','2026-10-25');
  assert.equal(source.rows.length,100);
  const repeat=source.rows.filter(r=>r.time.slice(11,16)==='01:00');
  assert.equal(repeat.length,2);assert.notEqual(Date.parse(repeat[0].time),Date.parse(repeat[1].time));
  const data=replaySnapshot(source,{...source.rows[0],stationBasis:'captured-dispatch-proxy'},live('ni'),'ni');
  assert.equal(data.replayStationBasis,'dispatch');assert.equal(data.replayMeter,null);
  assert.equal(data.stations[0].units[0].status,'Archived dispatch estimate');
});

test('return expectations apply only to their published event window and unit scope',()=>{
  assert.equal(applicableOutages('moyle',{time:'2026-10-25T12:00:00Z'}).length,0);
  assert.match(applicableOutages('moyle',{time:'2026-11-08T12:00:00Z'})[0].display,/13 Dec/);
  assert.equal(applicableOutages('moyle',{time:'2026-12-14T12:00:00Z'}).length,0);
  const pumping=applicableOutages('turlough-hill',{time:'2026-11-08T12:00:00Z'});
  assert.equal(pumping[0].scope,'TH4 pumping only');
  assert.equal(applicableOutages('moneypoint',{time:'2026-11-08T12:00:00Z'}).some(n=>n.unitIds.length===3),false);
});

test('live polling cannot overwrite the selected historical reading, and Return to live uses the newest data',async t=>{
  class Node extends EventTarget {dataset={};disabled=false;value='';textContent='';open=false;setAttribute(){}replaceChildren(...children){this.children=children;}}
  const nodes=new Map();const get=selector=>{if(!nodes.has(selector))nodes.set(selector,new Node());return nodes.get(selector);};
  const controls=get('.replay-controls');controls.querySelector=get;
  const root={dataset:{},querySelector:get};
  const source=day('ni','2026-09-01'),manifest=read('public/data/electricity-replay/ni/manifest.json');
  const index={...manifest,days:[{...manifest.days[0]}],last:manifest.days[0].last};
  t.mock.method(globalThis,'fetch',async url=>Response.json(url.endsWith('manifest.json')?index:source));
  const saved=globalThis.document;globalThis.document={createElement:()=>new Node()};
  const events=new EventTarget(),updates=[],controller=new AbortController();
  events.addEventListener('dashboard:snapshot',e=>updates.push(e.detail));
  try {
    const initial=live('ni'),bridge=mountReplay(root,'ni',initial,events,controller.signal);
    controls.open=true;controls.dispatchEvent(new Event('toggle'));
    for(let i=0;i<10;i++)await new Promise(resolve=>setImmediate(resolve));
    assert.equal(root.dataset.replayMode,'historical');assert.equal(updates.length,1);
    const newer={...initial,time:'2026-11-08T15:00:00Z'};
    bridge.dispatchEvent(new CustomEvent('dashboard:snapshot',{detail:newer}));
    assert.equal(updates.length,1);
    get('[data-replay-live]').dispatchEvent(new Event('click'));
    assert.equal(root.dataset.replayMode,'live');assert.equal(updates.at(-1),newer);
    assert.equal(controls.getAttribute?.('aria-busy')??null,null);
    controller.abort();
  } finally {controller.abort();globalThis.document=saved;}
});

test('EirGrid outage updates preserve notice timing, unit scope and estimated end',()=>{
  assert.equal(applicableOutages('edenderry',{time:'2026-11-12T23:00:00Z'}).length,0);
  assert.equal(applicableOutages('edenderry',{time:'2026-11-16T12:00:00Z'})[0].scope,'ED1 partial restriction');
  assert.deepEqual(applicableOutages('ardnacrusha',{time:'2026-11-16T12:00:00Z'})[0].unitIds,['GU_400202']);
  assert.equal(applicableOutages('dublin-bay',{time:'2026-11-16T20:00:00Z'})[0].end,'2026-11-16T22:30:00Z');
  assert.equal(applicableOutages('dublin-bay',{time:'2026-11-17T00:00:00Z'}).length,0);
  assert.equal(applicableOutages('turlough-hill',{time:'2026-11-24T12:00:00Z'})[0].scope,'TH4');
});

test('cancelled C30 outage is suppressed while the separate CGT8 restriction remains',()=>{
  const notes=applicableOutages('coolkeeragh',{time:'2026-12-06T12:00:00Z'});
  assert.equal(notes.length,1);
  assert.deepEqual(notes[0].unitIds,['GU_500041']);
  assert.equal(notes[0].availableMW,26);
  assert.match(notes[0].display,/11 Dec 2026/);
  assert.equal(applicableOutages('coolkeeragh',{time:'2026-12-11T18:00:00Z'}).length,0);
});

test('new plan versions replace old notes without rewriting the historical view',()=>{
  const before=applicableOutages('moyle',{time:'2026-12-04T12:00:00Z'});
  const after=applicableOutages('moyle',{time:'2026-12-06T12:00:00Z'});
  assert.equal(before.length,1);
  assert.equal(after.length,1);
  assert.notEqual(before[0].source,after[0].source);
  assert.match(after[0].source,/Week-50/);
  assert.equal(after[0].availableMW,250);
  // Newer declared availability and dispatch contradict the plan-only B32 entry.
  assert.equal(applicableOutages('ballylumford',{time:'2026-12-06T12:00:00Z'}).length,0);
});

test('latest ROI restrictions retain unit, direction and exact interval boundaries',()=>{
  const at=time=>({time});
  const mp=applicableOutages('moneypoint',at('2026-12-06T12:00:00Z'));
  assert.equal(mp.length,1);
  assert.deepEqual(mp[0].unitIds,['GU_400272']);
  assert.equal(mp[0].availableMW,125);
  assert.equal(applicableOutages('dublin-bay',at('2026-12-07T16:00:00Z')).length,0);
  assert.equal(applicableOutages('turlough-hill',at('2026-12-06T12:00:00Z')).length,0);
  const exports=applicableOutages('greenlink',at('2026-12-06T12:00:00Z'));
  assert.equal(exports.length,1);
  assert.equal(exports[0].direction,'ROI to GB');
  assert.equal(exports[0].availableMW,196);
  assert.equal(applicableOutages('greenlink',at('2026-12-06T23:00:00Z'))[0].availableMW,346);
  assert.equal(applicableOutages('greenlink',at('2026-12-07T00:00:00Z')).length,0);
});

test('live notices use current knowledge even when the generation snapshot is delayed',()=>{
  const delayed={time:'2026-12-06T06:30:00Z'};
  const now=Date.parse('2026-12-06T12:00:00Z');
  assert.match(assetStatusMarkup('dublin-bay',delayed,{now}),/DB1 expected return 7 Dec/);
  assert.equal(assetStatusMarkup('dublin-bay',{...delayed,replay:true},{now}),'');
  assert.equal(assetStatusMarkup('dublin-bay',delayed,{now:Date.parse('2026-12-07T16:00:00Z')}),'');
  assert.doesNotMatch(assetStatusMarkup('coolkeeragh',delayed,{now}),/C30 planned outage/);
});
