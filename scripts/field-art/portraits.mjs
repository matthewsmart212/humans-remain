import sharp from 'sharp';
import {output} from './pack.mjs';

// Uncut front paintings keep the shoulders and jacket together under the
// portrait rim. The face, costume and colours match the world cutouts.
export async function portrait(role,front){
 const trimmed=await sharp(front).trim({threshold:2}).png().toBuffer();
 const image=await sharp(trimmed).resize(254).png().toBuffer();
 const {height}=await sharp(image).metadata();
 const cut=await sharp(image).extract({left:0,top:0,width:254,height:Math.min(height,268)}).png().toBuffer();
 await sharp({create:{width:280,height:280,channels:4,background:'#0000'}})
  .composite([{input:cut,left:13,top:12}]).webp({lossless:true}).toFile(output+'/'+role+'.webp');
}
