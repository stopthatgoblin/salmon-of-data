import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {mixPeriods,mixAverage,mixShares,carbonPeriods,supplementalHistory,supplementalAggregate,supplementalAverage,supplementalCsv} from '../components/electricity/mix-carbon-model.js';

test('mix shares weight energy and use one matching cohort, preserving genuine zero solar', () => {
  const history={last:'2026-01-03',series:[{key:'generation'},{key:'wind'},{key:'solar'}],days:[
    {date:'2026-01-01',v:[100,90,0],n:[96,96,96]},
    {date:'2026-01-02',v:[900,90,0],n:[96,96,96]},
    {date:'2026-01-03',v:[100,50,null],n:[96,96,0]},
  ]};
  const days=mixPeriods(history,[],'daily');
  assert.deepEqual(days.map(r=>r.eligible),[true,true,false]);
  const average=mixAverage(days);
  assert.equal(average.generationGwh,24);
  assert.ok(Math.abs(mixShares(average)[0]-18)<1e-10); // Not the unweighted 50% mean.
  assert.equal(mixShares(average)[1],0);
  const month=mixPeriods(history,[],'monthly')[0];
  assert.equal(month.expectedDays,3);
  assert.equal(month.days,2);
  assert.equal(month.eligible,false);
  assert.equal(month.partial,true);
});

test('monthly coverage counts missing dates and rejects partial or inconsistent generation', () => {
  const history={last:'2026-01-31',series:[{key:'generation'},{key:'wind'},{key:'solar'}],days:[
    {date:'2026-01-01',v:[100,30,20],n:[96,96,95]},
    {date:'2026-01-31',v:[100,90,20],n:[96,96,96]},
  ]};
  const month=mixPeriods(history,[],'monthly')[0];
  assert.equal(month.expectedDays,31);
  assert.equal(month.days,0);
  assert.equal(month.eligible,false);
  assert.equal(mixAverage([month]),null);
});

test('official annual totals remain independent of sparse daily data', () => {
  const annual=[{year:1990,generationGwh:10,windGwh:1,solarGwh:0,otherGwh:9}];
  const rows=mixPeriods(null,annual,'annual','1990');
  assert.deepEqual(mixShares(rows[0]),[10,0,90]);
  assert.equal(rows[0].days,null);
  assert.equal(rows[0].eligible,true);
});

test('carbon changes compare consecutive years, including outside a selected year', () => {
  const annual=[{year:2021,intensity:400},{year:2022,intensity:300},{year:2024,intensity:200}];
  assert.equal(carbonPeriods(annual,'2022')[0].change,-25);
  assert.equal(carbonPeriods(annual,'2024')[0].change,null);
});

test('extracted publications retain complete annual ranges and balanced generation', () => {
  for(const [region,firstMix,firstCarbon,lastCarbon] of [['ni',2014,2004,2024],['roi',1990,1990,2025]]) {
    const data=JSON.parse(fs.readFileSync(new URL(`../public/data/${region}-electricity/mix-carbon.json`,import.meta.url)));
    assert.equal(data.annualMix[0].year,firstMix);
    assert.equal(data.annualMix.at(-1).year,2025);
    assert.equal(data.annualCarbon[0].year,firstCarbon);
    assert.equal(data.annualCarbon.at(-1).year,lastCarbon);
    assert.equal(data.annualCarbon.length,lastCarbon-firstCarbon+1);
    for(const row of data.annualMix) assert.ok(Math.abs(row.generationGwh-row.windGwh-row.solarGwh-row.otherGwh)<.001);
    for(const row of data.annualCarbon) assert.ok(Number.isFinite(row.intensity)&&row.intensity>0);
  }
});

test('mix line charts preserve gaps, energy weighting and percentage exports',()=>{
  const raw={last:'2026-01-03',series:[{key:'generation'},{key:'wind'},{key:'solar'}],days:[
    {date:'2026-01-01',v:[100,90,0],n:[96,96,96]},
    {date:'2026-01-02',v:[900,90,0],n:[96,96,96]},
    {date:'2026-01-03',v:[100,30,null],n:[96,96,0]},
  ]};
  const data={region:'ni',annualMix:[],mixSource:'https://example.test/mix'};
  const h=supplementalHistory(raw,data,'mix','daily');
  const groups=supplementalAggregate(h,'daily',2026,2026);
  assert.equal(h.unit,'%');
  assert.deepEqual(groups[2].chartValues,[null,null,null,null]);
  assert.ok(Math.abs(supplementalAverage(h,groups,0)-18)<1e-10);
  const csv=supplementalCsv(h,groups,'daily');
  assert.ok(csv.includes('"%"'));
  assert.ok(!csv.includes('mean_mw'));
  assert.ok(!csv.includes('2026-01-03'));
});

test('carbon chart exposes annual data with its actual unit and source',()=>{
  const data={region:'ni',annualCarbon:[{year:2023,intensity:250},{year:2024,intensity:200}],carbonUnit:'gCO₂e/kWh',carbonSource:'https://example.test/carbon'};
  const h=supplementalHistory(null,data,'carbon','annual');
  const groups=supplementalAggregate(h,'annual',2023,2024);
  assert.equal(h.unit,'gCO₂e/kWh');
  assert.equal(h.sourceName,'DAERA');
  assert.equal(h.first,'2023-01-01');
  assert.equal(h.last,'2024-12-31');
  assert.equal(supplementalAverage(h,groups,0),225);
  assert.throws(()=>supplementalAggregate(h,'monthly',2023,2024));
});
