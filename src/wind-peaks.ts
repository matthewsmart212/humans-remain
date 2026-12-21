import type {Placement} from './world-layout';

// These outcrops retain their original placement keys, feet and colliders.
// Wind-exposed horns alternate with grassy benches below the snow line.
// The names refer to original sockets, before widening the pass.
const shelves:Record<string,string>={
 '3160-5655':'fell','3190-6630':'fell','1915-7210':'fell','3300-8390':'fell',
 '3510-7050':'buttress','1395-7920':'buttress','1482-9480':'buttress',
 '3680-10730':'buttress','3440-11708':'buttress','3590-12570':'buttress',
 '3440-9640':'crown','1507-11140':'crown','3420-11880':'crown','2060-12928':'crown',
};
export function windFaceFor(p:Placement){
 const face=shelves[p.id.slice('wind-ridge-'.length)];
 return face?'wind-'+face:p.assetId;
}

export function windCrag(id:string){
 return id==='wind-fell'||id==='wind-buttress'||id==='wind-crown'||
        id==='wind-tooth'||id==='wind-rampart'||id==='wind-scarp';
}

// Top of opaque stone at tenths of each painting, measured in percent.
// The off-centre peaks need different sight lines on their two shoulders.
const skylines:Record<string,number[]>={
 'wind-tooth':[36,18,7,3,0,1,10,17,12,18,42],
 'wind-fell':[46,14,3,1,2,5,8,11,18,19,33],
 'wind-crown':[71,33,24,16,13,8,5,2,3,9,26],
 'wind-scarp':[88,36,18,5,0,11,10,11,11,24,64],
 'wind-buttress':[85,40,29,23,18,15,6,4,3,1,13],
 'wind-rampart':[61,50,39,28,24,11,9,3,2,0,5],
};
export function windSkyline(p:Placement,u:number){
 const heights=skylines[p.assetId];
 const x=Math.max(0,Math.min(10,(p.flipX?1-u:u)*10)),i=Math.min(9,Math.floor(x));
 return (heights[i]+(heights[i+1]-heights[i])*(x-i))*.01;
}
