import type { Metadata } from 'next';
import AirQualityDashboard from '@/components/air-quality/dashboard';
export const metadata: Metadata = {title:'Air Quality',description:'Live air quality across Northern Ireland and the Republic of Ireland, with official station observations, WHO guidance and historical trends from 2013.'};
export default function Page(){return <AirQualityDashboard />;}
