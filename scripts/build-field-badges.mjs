// Pack the character portraits into the original parchment and brass interfaces.
// The compact and expanded HUD share a 200 × 210 inset over the same panel.
import sharp from 'sharp';
import {output,layer,mask,svg} from './field-art/pack.mjs';

const panel='public/survival/ui-field-kit-v1/vitals.png';
const marker='public/maps/survivor-map-portrait-v2.webp';
// Sample the untouched strip of parchment beside the lower rivet. Mirror its
// grain and restore the shadow around the inside of the metal surround.
const grain=await sharp(panel).extract({left:150,top:127,width:17,height:28})
 .removeAlpha().extend({top:91,bottom:91,left:92,right:91,extendWith:'mirror'}).png().toBuffer();
const paper=await layer(grain,svg(200,210,`<defs><radialGradient id="shade">
 <stop offset=".54" stop-color="#58240c" stop-opacity="0"/>
 <stop offset=".86" stop-color="#58240c" stop-opacity=".1"/>
 <stop offset="1" stop-color="#58240c" stop-opacity=".36"/>
 </radialGradient></defs><rect width="200" height="210" fill="url(#shade)"/>`));
// Leave the corner fasteners, stitching and seam under the original frame.
const border='M12 65 Q29 62 26 48 L42 41 L150 37 Q151 67 168 64 L168 173 L157 171 L150 179 L123 202 L109 201 L106 195 Q75 197 37 193 L34 181 L19 164 L14 166 Z';
for(const role of ['survivor','engineer','hunter','medic','engineer-alt','engineer-rust','engineer-alt-rust']){
 const face=output+'/'+role+'.webp';
 const head=await sharp(face).trim({threshold:3}).resize(152,164,{fit:'fill'}).png().toBuffer();
 const tile=await mask(await layer(paper,{input:head,left:14,top:39}),border);
 await sharp(tile).webp({quality:94,effort:6}).toFile(output+'/'+role+'-badge.webp');
 const field=await sharp(paper).extract({left:4,top:9,width:192,height:192}).png().toBuffer();
 const bust=await sharp(face).trim({threshold:3}).resize(153,160,{fit:'fill'}).png().toBuffer();
 const map=await mask(await layer(field,{input:bust,left:20,top:21}),'M16 96 a80 80 0 1 1 160 0 a80 80 0 1 1 -160 0');
 await sharp(marker).composite([{input:map}]).webp({quality:94,effort:6}).toFile(output+'/'+role+'-map.webp');
}
