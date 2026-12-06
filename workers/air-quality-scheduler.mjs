// Reuse the existing quarter-hour timer; no additional Cloudflare Cron Trigger.
export function airQualityDue(controller,pointer){
 if(controller.cron!=='2,17,32,47 * * * *'||new Date(controller.scheduledTime).getUTCMinutes()!==2)return false;
 const last=Date.parse(pointer?.lastAttempt);
 return !Number.isFinite(last)||Math.floor(last/3600000)<Math.floor(controller.scheduledTime/3600000);
}
export async function collectAirQualityOnSchedule(controller,env,request=fetch){
 if(env.AIR_QUALITY_ENABLED!=='true'||controller.cron!=='2,17,32,47 * * * *'||new Date(controller.scheduledTime).getUTCMinutes()!==2)return {action:'skip',dataset:'air-quality'};
 const pointer=await env.ELECTRICITY_DATA.get('air-quality/current',{type:'json',cacheTtl:60});
 if(!airQualityDue(controller,pointer))return {action:'skip',dataset:'air-quality'};
 if(!env.GITHUB_ACTIONS_TOKEN)throw Error('Missing encrypted scheduler credential');
 const response=await request('https://api.github.com/repos/stopthatgoblin/salmon-of-data/actions/workflows/air-quality.yml/dispatches',{
  method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Authorization:`Bearer ${env.GITHUB_ACTIONS_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'SalmonOfDataAirQualityScheduler','X-GitHub-Api-Version':'2022-11-28'},
  body:JSON.stringify({ref:'main',inputs:{target:'production',automatic:'true'}})
 });
 if(!response.ok)throw Error('Air quality dispatch failed: HTTP '+response.status);
 return {action:'dispatch',dataset:'air-quality',status:response.status};
}
