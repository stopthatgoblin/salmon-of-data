// Energy shares use matching complete days and a ratio of totals, never a mean
// of daily percentages. Annual official totals remain separate from SCADA days.
const valid = x => typeof x === 'number' && Number.isFinite(x);
const date = x => new Date(`${x}T00:00:00Z`);
const iso = x => x.toISOString().slice(0, 10);
export function mixShares(row) {
  if (!row || !valid(row.generationGwh) || row.generationGwh <= 0) return null;
  return ['windGwh', 'solarGwh', 'otherGwh'].map(key => row[key] / row.generationGwh * 100);
}
export function mixPeriods(history, annual, resolution, year = 'all') {
  if (resolution === 'annual') return annual.filter(r => year === 'all' || r.year === Number(year))
    .map(r => ({...r, key: String(r.year), days: null, expectedDays: null, eligible: true, partial: false}));
  if (!['daily', 'monthly'].includes(resolution)) throw new Error('Unknown mix resolution');
  if (!history?.days?.length) return [];
  const indexes = ['generation', 'wind', 'solar'].map(key => history.series.findIndex(s => s.key === key));
  const groups = new Map();
  for (const row of history.days) {
    if (year !== 'all' && row.date.slice(0, 4) !== String(year)) continue;
    const key = resolution === 'daily' ? row.date : row.date.slice(0, 7);
    if (!groups.has(key)) {
      const start = resolution === 'daily' ? key : `${key}-01`;
      const end = date(start);
      if (resolution === 'monthly') end.setUTCMonth(end.getUTCMonth() + 1, 0);
      const last = [iso(end), history.last].sort()[0];
      const expectedDays = Math.max(0, Math.round((date(last) - date(start)) / 86400000) + 1);
      groups.set(key, {key, days: 0, expectedDays, partial: last < iso(end),
        generationGwh: 0, windGwh: 0, solarGwh: 0, otherGwh: 0});
    }
    const group = groups.get(key);
    const values = indexes.map(i => i < 0 ? null : row.v[i]);
    if (!values.every(valid) || !indexes.every(i => row.n[i] === 96)) continue;
    const [generation, wind, solar] = values;
    if (generation <= 0 || Math.min(wind, solar) < 0 || generation - wind - solar < -0.01) continue;
    group.days++;
    group.generationGwh += generation * 24 / 1000;
    group.windGwh += wind * 24 / 1000;
    group.solarGwh += solar * 24 / 1000;
    group.otherGwh += (generation - wind - solar) * 24 / 1000;
  }
  return [...groups.values()].map(r => ({...r, eligible: r.days > 0 && r.days / r.expectedDays >= .95}));
}
export function mixAverage(rows) {
  const accepted = rows.filter(r => r.eligible);
  if (!accepted.length) return null;
  return accepted.reduce((sum, row) => {
    for (const key of ['generationGwh', 'windGwh', 'solarGwh', 'otherGwh']) sum[key] += row[key];
    return sum;
  }, {generationGwh: 0, windGwh: 0, solarGwh: 0, otherGwh: 0});
}
export function carbonPeriods(annual, year = 'all') {
  return annual.filter(r => year === 'all' || r.year === Number(year)).map(row => {
    const previous = annual.find(r => r.year === row.year - 1);
    return {...row, change: previous && previous.intensity > 0 ? (row.intensity / previous.intensity - 1) * 100 : null};
  });
}

const MIX_SERIES = [
  {key:'mixWindSolar',label:'Wind + solar',colour:'#136b72'},
  {key:'mixWind',label:'Wind',colour:'#136b72'},
  {key:'mixSolar',label:'Solar',colour:'#b78a3b'},
  {key:'mixOther',label:'Other generation',colour:'#738577'},
];
const mixValues = row => {
  const shares = row.eligible ? mixShares(row) : null;
  return shares ? [shares[0]+shares[1],...shares] : [null,null,null,null];
};

// Adapt the published data to the existing Trends chart. The chart retains its
// controls, hover/keyboard inspection and image exports; only units and the
// aggregation basis change.
export function supplementalHistory(raw, data, section, resolution) {
  const carbon = section === 'carbon';
  const rows = carbon ? data.annualCarbon.map(r => ({key:String(r.year),values:[r.intensity]}))
    : mixPeriods(raw,data.annualMix,resolution).filter(r=>r.eligible).map(r=>({key:r.key,values:mixValues(r)}));
  if (!rows.length) return null;
  const series = carbon ? [{key:'carbon',label:'Carbon intensity',colour:'#136b72'}] : MIX_SERIES;
  const stamp = key => key.length === 4 ? key+'-01-01' : key.length === 7 ? key+'-01' : key;
  const first = stamp(rows[0].key);
  let last = stamp(rows.at(-1).key);
  if(resolution==='monthly') {
    const end=date(last);end.setUTCMonth(end.getUTCMonth()+1,0);
    last=[iso(end),raw.last].sort()[0];
  } else if(resolution==='annual') last=rows.at(-1).key+'-12-31';
  return {
    kind:section, raw, data, resolution, first, last,
    unit:carbon ? data.carbonUnit : '%',
    sourceName:carbon ? data.region === 'ni' ? 'DAERA' : 'SEAI' : resolution === 'annual' && data.region === 'roi' ? 'EirGrid / SEAI' : 'EirGrid / SONI',
    sourceUrl:carbon ? data.carbonSource : resolution === 'annual' ? data.mixSource : `https://www.smartgriddashboard.com/${data.region === 'ni' ? 'ni' : 'ie'}/`,
    series:series.map(s=>({...s,first,last,days:rows.length,method:'reported'})),
    days:rows.map(r=>({date:stamp(r.key),v:r.values,n:r.values.map(()=>1)})),
  };
}

export function supplementalAggregate(history, resolution, firstYear, lastYear) {
  if (history.kind === 'carbon' && resolution !== 'annual') throw new Error('Carbon history is annual');
  const annual = resolution === 'annual';
  const rows = history.kind === 'carbon'
    ? history.data.annualCarbon.map(r=>({key:String(r.year),values:[r.intensity],eligible:true,days:1,expectedDays:1}))
    : mixPeriods(history.raw,history.data.annualMix,resolution);
  return rows.filter(r=>Number(r.key.slice(0,4))>=firstYear&&Number(r.key.slice(0,4))<=lastYear).map(r=>{
    const start = r.key.length === 4 ? r.key+'-01-01' : r.key.length === 7 ? r.key+'-01' : r.key;
    const end = date(start);
    if (annual) end.setUTCMonth(11,31);
    else if (resolution === 'monthly') end.setUTCMonth(end.getUTCMonth()+1,0);
    const values = r.values || mixValues(r);
    const days = annual ? 1 : r.days;
    return {
      key:r.key,start,end:iso(end),expectedDays:annual ? 1 : r.expectedDays,
      partialPeriod:r.partial || false, values, chartValues:values,
      days:values.map(v=>v===null?0:days),samples:values.map(v=>v===null?0:annual?1:days*96),
      energy:r,
    };
  });
}

export function supplementalAverage(history, groups, sourceIndex) {
  if (history.kind === 'carbon') {
    const values=groups.map(g=>g.values[sourceIndex]).filter(valid);
    return values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
  }
  const rows=groups.map(g=>g.energy);
  const average=mixAverage(rows);
  return average ? mixValues({...average,eligible:true})[sourceIndex] : null;
}

export function supplementalCsv(history, groups, resolution) {
  const header=['period_start','period_end','grouping','unit',...history.series.map(s=>s.key),
    'complete_days','expected_days','partial_period','source'];
  const quote=x=>'"'+String(x??'').replaceAll('"','""')+'"';
  const rows=groups.filter(g=>g.chartValues.some(valid)).map(g=>[g.start,g.end,resolution,history.unit,
    ...g.values.map(v=>v===null?'':v.toFixed(4)),resolution==='annual'?'':g.days[0],
    resolution==='annual'?'':g.expectedDays,g.partialPeriod,history.sourceName]);
  return '\uFEFF'+[header,...rows].map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}
