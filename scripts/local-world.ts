import {readFileSync} from 'node:fs';
import lossless from '../server/lossless-artwork-redirects.json';
import type {Plugin} from 'vite';

/** Local Play uses the same read paths as the Worker. Never forward editor
 * writes, expose a draft, or import this data into the production bundle. */
export function localWorld():Plugin {
 return {
  name:'local-game-world',
  apply:'serve',
  configureServer(server){
   const file=process.env.HR_WORLD || 'native/assets/world-snapshot.json';
   const {layout,records,revision=0}=JSON.parse(readFileSync(file,'utf8'));
   if(!Array.isArray(layout?.items)||!Array.isArray(records))throw Error('HR_WORLD must be a game world snapshot with layout.items and records.');
   const customAssets=records.flatMap((record:{customAsset?:unknown})=>record.customAsset?[record.customAsset]:[]);
   // Old sprite URLs in saved worlds also pass through the Worker in production.
   const artwork=new Map(Object.entries(lossless));
   const responses=new Map([
    ['/api/asset-artwork',JSON.stringify({records,customAssets,canEdit:false})],
    ['/api/world-layout',JSON.stringify({applied:layout,draft:null,revision,updatedAt:layout.updatedAt,canEdit:false})],
   ]);
   server.config.logger.info(`Local Play · ${file} · ${layout.items.length} placements before upgrades · read only`);
   server.middlewares.use((request,response,next)=>{
    const path=request.url?.split('?')[0]??'';
    const image=artwork.get(path);
    if(image&&(request.method==='GET'||request.method==='HEAD')){
     request.url=image;
     return next();
    }
    const data=responses.get(path);
    if(!data)return next();
    response.setHeader('Content-Type','application/json; charset=utf-8');
    response.setHeader('Cache-Control','no-store');
    if(request.method!=='GET'&&request.method!=='HEAD'){
     response.statusCode=405;
     response.setHeader('Allow','GET, HEAD');
     response.end(JSON.stringify({error:'Local Play is read only. Export your draft to keep a copy.'}));
    }else response.end(data);
   });
  },
 };
}
