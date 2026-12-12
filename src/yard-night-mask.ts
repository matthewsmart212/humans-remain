import {BlendMode,TileMode,FilterMode,MipmapMode} from '@shopify/react-native-skia/lib/module/skia/types';
import type {Skia as SkiaApi} from '@shopify/react-native-skia';
import type {CampLight} from './lighting-model';
import type {YardLights} from './robot-yard-works-lighting';

// This image is built once on arrival. Painting the pools into a small mask
// keeps the fragment shader independent of the number of windows and lamps.
export function bakeYardNight(Skia:Pick<typeof SkiaApi,'Paint'|'Shader'|'Surface'|'Matrix'|'XYWHRect'>,
 pools:YardLights['pools'],extra:CampLight[]){
 const sources:(CampLight&{ry?:number})[]=[...pools,...extra];
 const left=Math.min(...sources.map(p=>p.x-p.radius))-20,top=Math.min(...sources.map(p=>p.y-(p.ry??p.radius)))-20;
 const right=Math.max(...sources.map(p=>p.x+p.radius))+20,bottom=Math.max(...sources.map(p=>p.y+(p.ry??p.radius)))+20;
 const width=512,height=Math.ceil((bottom-top)*width/(right-left));
 const surface=Skia.Surface.Make(width,height);
 if(!surface)return;
 const canvas=surface.getCanvas(),paint=Skia.Paint();
 const blue=Skia.Shader.MakeColor(new Float32Array([.018,.032,.062,.88]));
 paint.setShader(blue);
 canvas.drawRect(Skia.XYWHRect(0,0,width,height),paint);
 const stops=[0,.15,.37,.62,.84,1],colours=[1,.93,.67,.31,.065,0].map(a=>new Float32Array([1,1,1,a]));
 const gradient=Skia.Shader.MakeRadialGradient({x:0,y:0},1,colours,stops,TileMode.Clamp);
 paint.setShader(gradient);paint.setBlendMode(BlendMode.DstOut);
 canvas.scale(width/(right-left),height/(bottom-top));canvas.translate(-left,-top);
 const square=Skia.XYWHRect(-1,-1,2,2);
 for(const p of sources){
  canvas.save();canvas.translate(p.x,p.y);canvas.scale(p.radius,p.ry??p.radius);
  paint.setAlphaf(p.strength);canvas.drawRect(square,paint);canvas.restore();
 }
 surface.flush();
 const image=surface.makeImageSnapshot();
 const matrix=Skia.Matrix().translate(left,top).scale((right-left)/width,(bottom-top)/height);
 const shader=image.makeShaderOptions(TileMode.Clamp,TileMode.Clamp,FilterMode.Linear,MipmapMode.None,matrix);
 matrix.dispose();surface.dispose();paint.dispose();gradient.dispose();blue.dispose();
 return {shader,image};
}
