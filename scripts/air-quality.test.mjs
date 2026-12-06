import assert from 'node:assert/strict';
import test from 'node:test';
import api from '../workers/air-quality.mjs';
import { airQualityDue, collectAirQualityOnSchedule } from '../workers/air-quality-scheduler.mjs';
import { readTheme,themeBootstrap } from '../components/site-theme-state.js';
import vm from 'node:vm';
const v='a'.repeat(24);
test('site theme migrates old preferences and applies before rendering',()=>{
 const storage=values=>({getItem:key=>values[key]??null});
 assert.equal(readTheme(storage({'electricity-theme':'dark'})),'dark');
 assert.equal(readTheme(storage({'salmon-site-theme':'light','electricity-theme':'dark'})),'light');
 assert.equal(readTheme(storage({'air-quality-theme':'dark'})),'dark');
 const document={documentElement:{dataset:{}}};vm.runInNewContext(themeBootstrap,{document,localStorage:storage({'electricity-theme':'dark'})});assert.equal(document.documentElement.dataset.siteTheme,'dark');
 vm.runInNewContext(themeBootstrap,{document});assert.equal(document.documentElement.dataset.siteTheme,'light');
});
test('air API only exposes public versions and safe manifest fields',async()=>{
 const seen=[];const env={ELECTRICITY_DATA:{async get(key,options){seen.push(key);if(key==='air-quality/current')return {version:v,records:[{stateKey:'private-secret'}],lastChecked:'2026-12-06T20:00:00Z'};if(key==='air-quality/public/'+v)return new Blob(['{"stations":[]}']).stream();throw Error('Unexpected key');}}};
 const read=(path,init)=>api.fetch(new Request('https://example.test'+path,init),env);
 const manifest=await read('/api/air-quality/manifest.json');assert.equal(manifest.status,200);assert.equal((await manifest.text()).includes('private-secret'),false);
 const snapshot=await read('/api/air-quality/snapshot.json?v='+v);assert.equal(snapshot.status,200);assert.equal(snapshot.headers.get('X-Air-Quality-Version'),v);assert.equal(await snapshot.text(),'{"stations":[]}');
 const count=seen.length;
 for(const path of ['/api/air-quality/private/state','/api/air-quality/snapshot.json?v=../../secret','/api/air-quality/snapshot.json?key=private','/api/air-quality/manifest.json?v='+v])assert.ok((await read(path)).status>=400);
 assert.equal(seen.length,count);
 const head=await read('/api/air-quality/snapshot.json?v='+v,{method:'HEAD'});assert.equal(await head.text(),'');assert.equal(head.headers.get('X-Content-Type-Options'),'nosniff');
 const cached=await read('/api/air-quality/snapshot.json?v='+v,{headers:{'If-None-Match':'"'+v+'"'}});assert.equal(cached.status,304);
});
test('hourly collection reuses only :02 ticks and respects completed attempts',async()=>{
 const controller={cron:'2,17,32,47 * * * *',scheduledTime:Date.parse('2026-12-06T20:02:00Z')};
 assert.equal(airQualityDue(controller,null),true);assert.equal(airQualityDue(controller,{lastAttempt:'2026-12-06T20:01:00Z'}),false);
 assert.equal(airQualityDue({...controller,scheduledTime:Date.parse('2026-12-06T20:32:00Z')},null),false);
 let requests=0,reads=0;const env={AIR_QUALITY_ENABLED:'true',GITHUB_ACTIONS_TOKEN:'test-only',ELECTRICITY_DATA:{async get(){reads++;return null}}};
 await collectAirQualityOnSchedule(controller,env,async(url,options)=>{assert.ok(url.endsWith('/air-quality.yml/dispatches'));assert.equal(options.redirect,'manual');assert.deepEqual(JSON.parse(options.body).inputs,{target:'production',automatic:'true'});requests++;return new Response(null,{status:204})});
 assert.equal(requests,1);assert.equal(reads,1);
 await collectAirQualityOnSchedule({...controller,scheduledTime:Date.parse('2026-12-06T20:32:00Z')},env);assert.equal(reads,1);
});
