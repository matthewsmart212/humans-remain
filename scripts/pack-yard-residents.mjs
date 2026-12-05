// Repack existing directional game frames into one streamable page per resident species.
import sharp from 'sharp';

const root='public/survival/';
const headings=['down','down-left','right','up-right','up'];
for(const [family,cell] of [['scrap-walker-v3',256],['skitter-v1',192]]){
 const {default:atlas}=await import('../public/survival/'+family+'/atlas.json',{with:{type:'json'}});
 const sourceCell=atlas.cell[0];
 const layers=[];
 for(const [row,heading] of headings.entries()){
  const image='public'+atlas.directions[heading].image;
  for(let strip=0;strip<2;strip++){
   const input=await sharp(image)
    .extract({left:0,top:strip*sourceCell,width:4*sourceCell,height:sourceCell})
    .resize(4*cell,cell).png().toBuffer();
   layers.push({input,left:strip*4*cell,top:row*cell});
  }
 }
 await sharp({create:{width:8*cell,height:headings.length*cell,channels:4,background:'#00000000'}})
  .composite(layers).webp({quality:90,alphaQuality:100,effort:6})
  .toFile(root+'reclamation-robot-yard/residents-'+family+'.webp');
}
