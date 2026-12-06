'use client';
import { useEffect, useMemo, useRef } from 'react';
import { dashboardMarkup } from './markup.js';
import './dashboard.css';
export default function AirQualityDashboard(){
 const root=useRef<HTMLElement>(null);
 const content=useMemo(()=> <main ref={root} className="wrap air-quality" dangerouslySetInnerHTML={{__html:dashboardMarkup}}/>,[]);
 useEffect(()=>{const controller=new AbortController();const element=root.current!;element.innerHTML=dashboardMarkup;void import('./runtime.js').then(runtime=>{if(!controller.signal.aborted)runtime.mountAirQuality(element,controller.signal)});return()=>controller.abort()},[]);
 return content;
}
