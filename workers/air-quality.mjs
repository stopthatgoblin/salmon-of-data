import { apiSecurityHeaders } from './security-headers.mjs';
const prefix='air-quality/public/';
const versionPattern=/^[a-f0-9]{24}$/;
const headers={'Content-Type':'application/json; charset=utf-8',...apiSecurityHeaders};
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  const fail=(status,error)=>new Response(JSON.stringify({error}),{status,headers:{...headers,'Cache-Control':'no-store'}});
  if(!['GET','HEAD'].includes(request.method))return fail(405,'Method not allowed');
  if(!['/api/air-quality/manifest.json','/api/air-quality/snapshot.json'].includes(url.pathname))return fail(404,'Unknown air quality resource');
  if([...url.searchParams.keys()].some(key=>key!=='v')||url.searchParams.getAll('v').length>1)return fail(400,'Invalid parameters');
  const manifest=url.pathname.endsWith('/manifest.json');
  if(manifest&&url.search)return fail(400,'Manifest has no parameters');
  if(!env.ELECTRICITY_DATA)return fail(503,'Air quality collection is not available');
  let version=url.searchParams.get('v');
  if(url.searchParams.has('v')&&!versionPattern.test(version||''))return fail(400,'Invalid version');
  const cache=globalThis.caches?.default;
  const cacheKey=new Request(url.toString(),{method:'GET'});
  if(cache){const hit=await cache.match(cacheKey);if(hit){if(request.headers.get('If-None-Match')===hit.headers.get('ETag'))return new Response(null,{status:304,headers:hit.headers});return request.method==='HEAD'?new Response(null,hit):hit;}}
  try{
   let response;
   if(manifest||!version){
    const pointer=await env.ELECTRICITY_DATA.get('air-quality/current',{type:'json',cacheTtl:60});
    if(!pointer?.version||!versionPattern.test(pointer.version))return fail(503,'Air quality observations are not yet available');
    version=pointer.version;
    if(manifest)response=new Response(JSON.stringify({schema:1,version,lastChecked:pointer.lastChecked,lastSuccess:pointer.lastSuccess,lastError:pointer.lastError,collectionFrequency:'hourly'}),{headers:{...headers,'Cache-Control':'public, max-age=60','ETag':'W/"'+version+'-'+Date.parse(pointer.lastChecked)+'"'}});
   }
   if(!response){
    const body=await env.ELECTRICITY_DATA.get(prefix+version,{type:'stream',cacheTtl:300});
    if(!body)return fail(503,'This observation version is temporarily unavailable');
    response=new Response(body,{headers:{...headers,'Cache-Control':url.search?'public, max-age=86400, immutable':'public, max-age=60','ETag':'"'+version+'"','X-Air-Quality-Version':version}});
   }
   if(cache&&ctx?.waitUntil)ctx.waitUntil(cache.put(cacheKey,response.clone()));
   if(request.headers.get('If-None-Match')===response.headers.get('ETag'))return new Response(null,{status:304,headers:response.headers});
   return request.method==='HEAD'?new Response(null,response):response;
  }catch{return fail(503,'Air quality storage is temporarily unavailable');}
 }
};
