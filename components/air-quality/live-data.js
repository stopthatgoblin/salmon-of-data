const HOUR=3600000;
// Each station can advance independently. Replay still uses an exact common hour.
export function observationFor(station,pollutant,time,latest=false){
 const series=station?.series[pollutant];if(!series)return null;
 if(!latest){const value=series.lookup?.get(time)??series.hourly.find(row=>row[0]===time)?.[1];return Number.isFinite(value)?[time,value]:null;}
 for(let i=series.hourly.length-1;i>=0;i--){const row=series.hourly[i];if(row[0]>time)continue;if(row[0]<time-23*HOUR)return null;if(Number.isFinite(row[1]))return row;}
 return null;
}
export function latestObservationTime(stations,now){
 let latest=null;
 for(const station of stations)for(const series of Object.values(station.series))for(let i=series.hourly.length-1;i>=0;i--){const [time,value]=series.hourly[i];if(time<=now&&Number.isFinite(value)){latest=Math.max(latest??time,time);break;}}
 return latest;
}
