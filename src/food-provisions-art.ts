import {PROVISION_IDS,PROVISIONS,type ProvisionId} from './food-provisions-data';

export const provisionImageKey=(id:ProvisionId)=>`provision_${id}`;
export const PROVISION_IMAGES:Record<string,string>=Object.fromEntries(
 PROVISION_IDS.map(id=>[provisionImageKey(id),PROVISIONS[id].image]),
);

/** The original item canvases include soft shadows and very wide margins.
 * Register the solid flesh at the same scale during harvest and carry. */
export function drawRootVegetable(ctx:CanvasRenderingContext2D,image:HTMLImageElement,kind:'potato'|'carrot',x:number,y:number){
 if(kind==='potato')ctx.drawImage(image,69,119,100,85,x-10,y-7,20,17);
 else ctx.drawImage(image,75,80,119,137,x-10,y-12,20,23);
}
