import mapData from './map-data.js';
import {observationFor,latestObservationTime} from './live-data.js';
export function mountAirQuality(root,signal){
const $=s=>root.querySelector(s),$$=s=>[...root.querySelectorAll(s)];
const pollutants={pm25:['Fine particles','PM2.5'],pm10:['Particles','PM₁₀'],no2:['Nitrogen dioxide','NO₂'],o3:['Ozone','O₃']};
const pollutantMarkup=key=>key==='pm25'?'PM<sub>2.5</sub>':pollutants[key][1];
const HOUR=3600000,DAY=24*HOUR;
const whoGuidelines={pm25:{short:15,annual:5},pm10:{short:45,annual:15},no2:{short:25,annual:10},o3:{short:100}};
function stationAverage(lookup,t,pollutant){
 const windows=Array.from({length:24},(_,i)=>t-(23-i)*HOUR);
 const averageAt=(end,hours)=>{const values=Array.from({length:hours},(_,i)=>lookup.get(end-i*HOUR)).filter(Number.isFinite);return values.length>=Math.ceil(hours*.75)?mean(values):null};
 if(pollutant!=='o3')return averageAt(t,24);
 const averages=windows.map(end=>averageAt(end,8)).filter(Number.isFinite);
 return averages.length>=18?Math.max(...averages):null;
}
let data,stations=[],timeline=[],timer,historyRows=[],state={station:'BEL2',pollutant:'pm25',hour:23,group:'monthly',view:'live'};
const partsFormatter=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Dublin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
const parts=t=>Object.fromEntries(partsFormatter.formatToParts(t).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
const dayKey=t=>{const p=parts(t);return `${p.year}-${p.month}-${p.day}`};
const hourText=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Dublin',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t);
const dateText=t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Dublin',day:'numeric',month:'short',year:'numeric'}).format(t);
const weekdayType=t=>[0,6].includes(new Date(dayKey(t)+'T12:00:00Z').getUTCDay())?'weekend':'weekday';
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const format=v=>Number.isFinite(v)?v.toFixed(1):'—';
const selected=()=>stations.find(s=>s.code===state.station);
const series=s=>s.series[state.pollutant];
const isLatest=()=>state.hour===23&&!timer;
const readingFor=(s,t)=>observationFor(s,state.pollutant,t??timeline[state.hour],t===undefined&&isLatest());
const val=(s,t)=>readingFor(s,t)?.[1]??null;
const bands={pm25:[5,15,30],pm10:[10,30,50],no2:[10,25,50],o3:[40,60,100]};
const colour=n=>{const [a,b,c]=bands[state.pollutant];return n<=a?'#3e8883':n<=b?'#8eac6b':n<=c?'#cf9b4a':'#b76454'};
function reference(s,t){const source=series(s);if(!source)return {value:null,count:0};source.references??=new Map();if(source.references.has(t))return source.references.get(t);source.referenceRows??=source.hourly.map(([time,value])=>({time,value,date:dayKey(time),hour:parts(time).hour,type:weekdayType(time)}));const hour=parts(t).hour,date=dayKey(t),type=weekdayType(t),matched=source.referenceRows.filter(r=>r.time>=t-28*DAY&&r.time<t&&r.date!==date&&r.hour===hour&&r.type===type).map(r=>r.value),result={value:matched.length>=4?mean(matched):null,count:matched.length};source.references.set(t,result);return result;}
function switchView(view){state.view=view;['live','trends','sources'].forEach(v=>$('#'+v).hidden=v!==view);$$('[data-view]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.view===view)));history.replaceState(null,'','#'+view);if(view==='trends')renderHistory()}
function options(resetYears=true){const available=stations.filter(s=>series(s));if(!available.some(s=>s.code===state.station))state.station=available[0].code;for(const id of ['station','trend-station']){$('#'+id).innerHTML=available.map(s=>`<option value="${s.code}">${s.name.replaceAll('&','&amp;')}</option>`).join('');$('#'+id).value=state.station}if(resetYears)yearOptions()}
function yearOptions(){const days=series(selected()).daily,years=[...new Set(days.map(([d])=>d.slice(0,4)))].sort(),latest=years.at(-1);for(const id of ['from','to']){$('#'+id).innerHTML=years.map(y=>`<option>${y}</option>`).join('');$('#'+id).value=id==='from'?years[0]:latest}$('#calendar-year').innerHTML=years.map(y=>`<option>${y}</option>`).join('');$('#calendar-year').value=latest}
function renderMap(){const s=selected();$('#land').innerHTML=['Scotland','England','Wales','Isle of Man','Ireland','Northern Ireland'].map(name=>`<path class="map-land ${name==='Northern Ireland'?'ni':name==='Ireland'?'':'context-land'}" d="${mapData[name]}"/>`).join('')+`<path class="map-lakes" fill-rule="evenodd" d="${mapData.lakes}"><title>Lough Neagh</title></path>`;
 const reporting=stations.filter(t=>Number.isFinite(val(t)));$('#station-count').textContent=reporting.length;
 $('#markers').innerHTML=reporting.map(t=>{const at=readingFor(t)[0],x=(t.lon+8.2)*190+280,y=(55.55-t.lat)*328+30,chosen=t.code===s.code,label=chosen||['Derry~Londonderry','Belfast','Dublin','Cork','Galway','Limerick'].includes(t.mapLabel),centred=t.mapLabel==='Derry~Londonderry',right=t.lon>-6.5,labelX=centred?0:right?25:-25,labelY=centred?-30:t.mapLabel==='Cork'?35:7;return `<g class="station-dot ${chosen?'selected':''}" transform="translate(${x} ${y})" tabindex="0" role="button" aria-label="${t.name}. ${format(val(t))} micrograms per cubic metre at ${dateText(at)}, ${hourText(at)}" data-station="${t.code}" data-observation-time="${at}"><title>${t.name}. ${format(val(t))} µg/m³. ${dateText(at)}, ${hourText(at)}</title>${chosen?'<circle class="selection" r="25"/>':''}<circle class="halo" r="${chosen?18:16}"/><circle class="core" r="${chosen?15:13}" fill="${colour(val(t))}"/>${label?`<text x="${labelX}" y="${labelY}" text-anchor="${centred?'middle':right?'start':'end'}">${t.mapLabel}</text>`:''}</g>`}).join('');
 $$('[data-station]').forEach(dot=>{const choose=()=>{state.station=dot.dataset.station;options();render()};dot.onclick=choose;dot.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();choose()}}});$('.legend>span').innerHTML=pollutantMarkup(state.pollutant)+' (µg/m³)';const [a,b,c]=bands[state.pollutant];$('.legend>div').innerHTML=`<i style="--swatch:#3e8883"></i>0–${a} <i style="--swatch:#8eac6b"></i>${a}–${b} <i style="--swatch:#cf9b4a"></i>${b}–${c} <i style="--swatch:#b76454"></i>${c}+`;}
function plot(selector,values,{width=420,height=180,left=32,bottom=27,labels=[],details=[],reference=[],area=false}={}){const svg=$(selector),right=18,top=17,span=width-left-right,plotH=height-bottom-top,finite=[...values,...reference].filter(Number.isFinite),max=Math.max(5,Math.ceil(Math.max(0,...finite)*1.18/5)*5),x=i=>values.length===1?left+span/2:left+i/(values.length-1)*span,y=v=>top+plotH-v/max*plotH;
 const segments=arr=>{const chunks=[];let points=[];arr.forEach((v,i)=>{if(Number.isFinite(v))points.push([x(i),y(v)]);else if(points.length){chunks.push(points);points=[]}});if(points.length)chunks.push(points);return chunks};
 let html=[0,max/2,max].map(v=>`<line x1="${left}" x2="${width-right}" y1="${y(v)}" y2="${y(v)}" class="chart-grid"/><text x="${left-8}" y="${y(v)+3}" text-anchor="end" class="chart-label">${Number(v.toFixed(1))}</text>`).join('');
 if(area)html+=segments(values).map(ps=>`<path d="M${ps[0][0]} ${height-bottom}L${ps.map(p=>p.join(' ')).join('L')}L${ps.at(-1)[0]} ${height-bottom}Z" class="chart-area"/>`).join('');
 html+=segments(reference).map(ps=>`<path d="M${ps.map(p=>p.join(' ')).join('L')}" class="usual-line"/>`).join('');
 html+=segments(values).map(ps=>`<path d="M${ps.map(p=>p.join(' ')).join('L')}" class="measured-line"/>`).join('');
 if(values.length<80)html+=values.map((v,i)=>Number.isFinite(v)?`<circle cx="${x(i)}" cy="${y(v)}" r="${selector==='#history'?3:2}" class="chart-point"><title>${labels[i]||''}: ${format(v)} µg/m³</title></circle>`:'').join('');
 const step=Math.max(1,Math.ceil(labels.length/8));html+=labels.map((label,i)=>label&&(i%step===0||i===labels.length-1)?`<text x="${x(i)}" y="${height-7}" text-anchor="middle" class="chart-label">${label}</text>`:'').join('');svg.innerHTML=html;
 if(details.length){
  const ns='http://www.w3.org/2000/svg',element=(tag,attributes,parent=svg)=>{const node=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));parent.append(node);return node};
  const hit=element('rect',{x:left,y:top,width:span,height:plotH,fill:'transparent',tabindex:0,role:'button','aria-label':'Explore chart values. Use left and right arrow keys to move between observations.'});
  const tooltip=element('g',{class:'chart-tooltip',visibility:'hidden','pointer-events':'none'});
  const guide=element('line',{y1:top,y2:height-bottom,class:'chart-hover-guide'},tooltip);
  const point=element('circle',{r:5,class:'chart-hover-point'},tooltip);
  const box=element('g',{},tooltip);
  element('rect',{width:220,height:62,rx:4,class:'chart-tooltip-box'},box);
  const date=element('text',{x:12,y:23,class:'chart-tooltip-date'},box),value=element('text',{x:12,y:46,class:'chart-tooltip-value'},box);
  let active=-1;
  const hide=()=>tooltip.setAttribute('visibility','hidden');
  const show=i=>{
   active=i;if(!Number.isFinite(values[i])){hide();return}
   const px=x(i),py=y(values[i]);guide.setAttribute('x1',px);guide.setAttribute('x2',px);point.setAttribute('cx',px);point.setAttribute('cy',py);
   box.setAttribute('transform',`translate(${Math.max(left,Math.min(width-right-220,px+12))} ${Math.max(top,Math.min(height-bottom-62,py-74))})`);
   date.textContent=details[i];value.textContent=format(values[i])+' µg/m³';hit.setAttribute('aria-label',details[i]+': '+value.textContent+'. Use left and right arrow keys to move between observations.');tooltip.setAttribute('visibility','visible');
  };
  const move=event=>{const matrix=svg.getScreenCTM();if(!matrix)return;const position=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());show(Math.max(0,Math.min(values.length-1,Math.round((position.x-left)/span*(values.length-1)))))};
  hit.onpointermove=move;hit.onpointerdown=move;hit.onpointerleave=hide;hit.onblur=hide;hit.onfocus=()=>show(active>=0?active:values.findIndex(Number.isFinite));
  hit.onkeydown=event=>{if(event.key==='Escape'){hide();return}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const direction=event.key==='ArrowLeft'||event.key==='End'?-1:1;let i=event.key==='Home'?0:event.key==='End'?values.length-1:active+direction;while(i>=0&&i<values.length&&!Number.isFinite(values[i]))i+=direction;if(i>=0&&i<values.length)show(i)};
 }
}
function render(){renderMap();const s=selected(),p=pollutants[state.pollutant],t=readingFor(s)?.[0]??timeline[state.hour],value=val(s),chartTimeline=Array.from({length:24},(_,i)=>t-(23-i)*HOUR),all=chartTimeline.map(t=>val(s,t)),windowValues=Array.from({length:24},(_,i)=>val(s,t-(23-i)*HOUR)).filter(Number.isFinite),ref=reference(s,t);$('#station-kind').textContent=s.kind;$('#reading-label').innerHTML=p[0]+'. '+pollutantMarkup(state.pollutant);$('#reading').textContent=format(value);$('#reading-time').textContent=Number.isFinite(value)?dateText(t)+', '+hourText(t):'No recent reading';$('#replay-time').textContent=isLatest()?'Latest readings':dateText(timeline[state.hour])+', '+hourText(timeline[state.hour]);$('#spark-date').textContent=dateText(t);$('.station-note').textContent=isLatest()?'Latest available readings. Select a station to see its observation time.':'Dots show readings for the selected hour.';
 const average=stationAverage(series(s).lookup,t,state.pollutant);$('#day-average').parentElement.hidden=!Number.isFinite(average);$('#day-average').innerHTML=format(average)+' <small>µg/m³</small>';$('#day-average').dataset.aboveGuideline=String(Number.isFinite(average)&&average>whoGuidelines[state.pollutant].short);$('#average-label').textContent=state.pollutant==='o3'?'Highest 8-hour average':'24-hour average';$('#average-period').textContent=state.pollutant==='o3'?'Highest rolling 8-hour mean in the last 24 hours.':'Over the last 24 hours.';$('#who-label').textContent=state.pollutant==='o3'?'WHO 8-hour guideline':'WHO 24-hour guideline';$('#who-value').innerHTML=whoGuidelines[state.pollutant].short+' <small>µg/m³</small>';$('#day-peak').textContent=format(windowValues.length?Math.max(...windowValues):null);$('.reading-context').hidden=!windowValues.length;$('#usual-description').textContent='Compared with the average for '+weekdayType(t)+'s at this hour over the last 4 weeks.';$('.usual-comparison').hidden=!Number.isFinite(value)||!Number.isFinite(ref.value);$('#usual-reading').innerHTML=format(ref.value)+' <small>µg/m³</small>';$('#usual-time').textContent=hourText(t);
 if(Number.isFinite(value)&&ref.value>0){const percent=(value-ref.value)/ref.value*100;$('#usual-difference').textContent=Math.abs(percent)<1?'About usual':Math.round(Math.abs(percent))+'% '+(percent>0?'above':'below')+' usual';$('#usual-difference').dataset.direction=percent>0?'above':'below';$('.usual-comparison').title=ref.count+' matching observations. Same station, pollutant, local hour and weekday/weekend type.'}
 if(ref.value===0&&Number.isFinite(value)){$('#usual-difference').textContent=value===0?'About usual':format(value)+' µg/m³ above usual';$('#usual-difference').dataset.direction=value===0?'same':'above'}
 plot('#spark',all,{area:true,reference:chartTimeline.map(t=>reference(s,t).value),labels:chartTimeline.map(t=>hourText(t))});$('#station-story').textContent='The record for '+s.mapLabel+'.';const history=series(s).daily;$('#station-details').textContent=history.length?'Available daily means: '+dateText(Date.parse(history[0][0]+'T12:00:00Z'))+' to '+dateText(Date.parse(history.at(-1)[0]+'T12:00:00Z'))+'.':'';$('#station-source').href=s.source;$('#station-source').textContent='Official station information ↗';if(state.view==='trends')renderHistory()}
const isoDay=d=>d.toISOString().slice(0,10);
function aggregate(rows,group,from,to){const lookup=new Map(rows),buckets=new Map();for(const [day,v] of rows){if(day.slice(0,4)<String(from)||day.slice(0,4)>String(to))continue;const key=group==='daily'?day:group==='monthly'?day.slice(0,7):day.slice(0,4);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(v)}
 const latestDate=dayKey(Date.parse(data.fetchedAt)),result=[];if(group==='daily'){for(let d=new Date(Date.UTC(from,0,1));d<=new Date(Math.min(Date.UTC(to,11,31),Date.parse(latestDate+'T00:00:00Z')));d.setUTCDate(d.getUTCDate()+1)){const key=isoDay(d);result.push([key,lookup.get(key)??null,lookup.has(key)?1:0])}}
 else{const count=group==='monthly'?(to-from+1)*12:to-from+1;for(let i=0;i<count;i++){const year=from+(group==='monthly'?Math.floor(i/12):i),month=group==='monthly'?i%12:0,start=new Date(Date.UTC(year,month,1)),end=new Date(group==='monthly'?Date.UTC(year,month+1,0):Date.UTC(year+1,0,0)),key=group==='monthly'?`${year}-${String(month+1).padStart(2,'0')}`:String(year);if(isoDay(start)>latestDate)continue;const elapsedEnd=new Date(Math.min(end.getTime(),Date.parse(latestDate+'T00:00:00Z')-DAY)),expected=Math.max(1,Math.round((elapsedEnd-start)/DAY)+1),vals=buckets.get(key)||[];result.push([key,vals.length>=Math.ceil(expected*.75)?mean(vals):null,vals.length])}}
 return result;}
function renderHistory(){const s=selected(),from=Number($('#from').value),to=Number($('#to').value);if(to<from){$('#to').value=from;return renderHistory()}historyRows=aggregate(series(s).daily,state.group,from,to);const valid=historyRows.filter(r=>Number.isFinite(r[1])),daily=series(s).daily.filter(([d])=>Number(d.slice(0,4))>=from&&Number(d.slice(0,4))<=to);$('#trend-title').textContent=s.name+'. ';$('#trend-title').insertAdjacentHTML('beforeend',pollutantMarkup(state.pollutant));$('#trend-value').innerHTML=format(mean(daily.map(r=>r[1])))+' <small>µg/m³</small>';$('#trend-stat').textContent='Mean of '+daily.length.toLocaleString()+' available daily means';const guideline=whoGuidelines[state.pollutant];$('#trend-guideline').textContent=state.pollutant==='o3'?'WHO guideline: 100 µg/m³ for the daily maximum 8-hour average.':state.group==='annual'?'WHO annual guideline: '+guideline.annual+' µg/m³.':state.group==='daily'?'WHO 24-hour guideline: '+guideline.short+' µg/m³.':'WHO guidelines: 24-hour '+guideline.short+' µg/m³. Annual '+guideline.annual+' µg/m³.';$('#trend-range').textContent=from===to?from:from+'–'+to;$('#trend-period').textContent={daily:'Daily mean concentrations',monthly:'Monthly mean concentrations',annual:to>=Number(dayKey(Date.parse(data.fetchedAt)).slice(0,4))?'Annual means. Current year to date':'Annual mean concentrations'}[state.group];$('#history-empty').hidden=Boolean(valid.length);plot('#history',historyRows.map(r=>r[1]),{width:1150,height:315,left:45,bottom:30,details:historyRows.map(([period])=>state.group==='annual'?period:new Date(period+(state.group==='monthly'?'-01':'')+'T12:00:00Z').toLocaleDateString('en-GB',state.group==='monthly'?{month:'long',year:'numeric'}:{day:'numeric',month:'short',year:'numeric'})),labels:historyRows.map(r=>state.group==='annual'?r[0]:state.group==='monthly'?new Date(r[0]+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'short',year:'2-digit'}):new Date(r[0]+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short'}))});calendar()}
function calendar(){const year=Number($('#calendar-year').value),lookup=new Map(series(selected()).daily),months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];$('#calendar').innerHTML=months.map((name,mi)=>{const offset=(new Date(Date.UTC(year,mi,1)).getUTCDay()+6)%7;return `<div><div class="month-label">${name}</div><div class="month-grid">${'<span class="day spacer"></span>'.repeat(offset)}${Array.from({length:new Date(Date.UTC(year,mi+1,0)).getUTCDate()},(_,i)=>{const day=`${year}-${String(mi+1).padStart(2,'0')}-${String(i+1).padStart(2,'0')}`,v=lookup.get(day),available=Number.isFinite(v);return `<div class="day ${available?'':'missing'}" ${available?`style="background:${colour(v)}"`:''} title="${i+1} ${name} ${year}: ${available?format(v)+' µg/m³':'No qualifying daily mean'}"></div>`}).join('')}</div></div>`}).join('')}
$$('[data-view]').forEach(b=>b.onclick=()=>{if(data)switchView(b.dataset.view)});$$('[data-pollutant]').forEach(b=>b.onclick=()=>{if(!data)return;state.pollutant=b.dataset.pollutant;$$('[data-pollutant]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));options();render()});['station','trend-station'].forEach(id=>$('#'+id).onchange=e=>{state.station=e.target.value;options();render()});$('#hour').oninput=e=>{if(data){state.hour=Number(e.target.value);render()}};$('#play').onclick=()=>{if(timer){clearInterval(timer);timer=null;$('#play').textContent='▶';$('#play').setAttribute('aria-label','Play the last 24 hours')}else if(data){$('#play').textContent='Ⅱ';$('#play').setAttribute('aria-label','Pause replay');timer=setInterval(()=>{state.hour=(state.hour+1)%24;$('#hour').value=state.hour;render()},1000)}if(data)render()};$('#explore-trends').onclick=()=>{switchView('trends');$('.topbar').scrollIntoView({behavior:'smooth',block:'start'})};$$('[data-group]').forEach(b=>b.onclick=()=>{state.group=b.dataset.group;$$('[data-group]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderHistory()});['from','to','calendar-year'].forEach(id=>$('#'+id).onchange=renderHistory);$('#download').onclick=()=>{const blob=new Blob(['period,mean_ug_m3,valid_days\n'+historyRows.filter(r=>Number.isFinite(r[1])).map(([d,v,n])=>[d,v.toFixed(3),n].join(',')).join('\n')],{type:'text/csv'}),a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=state.station+'-'+state.pollutant+'-'+state.group+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

function applySnapshot(snapshot){
 const wasCurrent=!data||isLatest(),chosenTime=data?timeline[state.hour]:null,years=data?['from','to','calendar-year'].map(id=>$('#'+id).value):null;
 data=snapshot;stations=data.stations;for(const s of stations)for(const v of Object.values(s.series))v.lookup=new Map(v.hourly);
 const end=latestObservationTime(stations,Date.parse(data.fetchedAt));
 if(end===null)throw Error('No observation hour is available');
 timeline=Array.from({length:24},(_,i)=>end-(23-i)*HOUR);state.hour=wasCurrent?23:Math.max(0,timeline.indexOf(chosenTime));$('#hour').value=state.hour;
 $('#snapshot-status').textContent='Official observations. Collected '+dateText(Date.parse(data.fetchedAt))+' at '+hourText(Date.parse(data.fetchedAt));
 $('#snapshot-date').textContent='Latest readings to '+dateText(end)+', '+hourText(end);$('#range-start').textContent=dateText(timeline[0])+', '+hourText(timeline[0]);$('#range-middle').textContent=hourText(timeline[12]);$('#range-end').textContent=hourText(timeline.at(-1));
 options();['from','to','calendar-year'].forEach((id,i)=>{if(years&&[...$('#'+id).options].some(o=>o.value===years[i]))$('#'+id).value=years[i]});render();
}
let liveVersion='',refreshing=false;
async function refresh(){
 if(signal.aborted||refreshing)return;refreshing=true;
 try{
  const manifest=await fetch('/api/air-quality/manifest.json',{signal,cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Live update unavailable');return r.json()});
  if(manifest.lastError&&data){$('#snapshot-status').textContent='Latest collection did not complete. Showing observations collected '+dateText(Date.parse(data.fetchedAt))+' at '+hourText(Date.parse(data.fetchedAt))+'.';}
  if(manifest.version===liveVersion)return;
  const snapshot=await fetch('/api/air-quality/snapshot.json?v='+manifest.version,{signal}).then(r=>{if(!r.ok)throw Error('Live observations unavailable');return r.json()});
  if(signal.aborted)return;applySnapshot(snapshot);liveVersion=manifest.version;
 }catch(error){if(!signal.aborted&&data)$('#snapshot-status').textContent='Latest live update unavailable. Showing observations collected '+dateText(Date.parse(data.fetchedAt))+' at '+hourText(Date.parse(data.fetchedAt))+'.';}
 finally{refreshing=false;}
}
async function initialize(){
 await refresh();
 if(signal.aborted)return;
 if(!data){
  try{
   const snapshot=await fetch('/data/air-quality/baseline.json',{signal}).then(r=>{if(!r.ok)throw Error('Observations could not be loaded');return r.json()});
   if(signal.aborted)return;applySnapshot(snapshot);$('#snapshot-status').textContent='Live update unavailable. Showing observations collected '+dateText(Date.parse(data.fetchedAt))+' at '+hourText(Date.parse(data.fetchedAt))+'.';
  }catch(error){if(!signal.aborted){$('#snapshot-status').textContent=error.message;console.error(error)}return;}
 }
 const hash=location.hash.slice(1);if(['live','trends','sources'].includes(hash))switchView(hash);
}
void initialize();
const refreshTimer=setInterval(refresh,5*60*1000);
signal.addEventListener('abort',()=>{clearInterval(refreshTimer);clearInterval(timer)},{once:true});
}
