/** Full-resolution painted textures; the extra sampler contains only slow
 * world-space colour masks, not replacement terrain artwork. */
// Older road and river paintings include opaque orange soil around their edges.
// Let the painted ground beneath show through the warm earth between stones.
export const EARTH_SHOULDER_SKSL = `
half4 blendEarthShoulder(half4 paint) {
 float3 rgb = float3(paint.rgb) / max(float(paint.a), 0.001);
 float warmth = min(rgb.r - rgb.g, rgb.g - rgb.b);
 float soil = smoothstep(0.055, 0.17, warmth) * smoothstep(0.20, 0.40, rgb.r - rgb.b);
 half3 colour = paint.rgb * half3(mix(float3(1.0), float3(0.66, 0.83, 0.96), soil));
 return half4(colour, paint.a) * (1.0 - 0.74 * soil);
}
`;

const groundSamples=`
uniform shader terrain;
uniform shader clearEarth;
uniform shader colourField;
half4 main(float2 xy){
 half4 ground=terrain.eval(xy);
 float4 masks=float4(colourField.eval(xy));
 float3 field=masks.rgb/max(.5,masks.a);
 float ash=clamp((1.0-masks.a)*(255.0/127.0),0.0,1.0);
 float3 bare=float3(clearEarth.eval(xy).rgb);
 bare*=mix(float3(1.0),float3(0.82,0.86,0.94),field.b);`;
const lowland=`
 float3 original=mix(float3(ground.rgb),bare,field.r);
 // Shade distant woodland while retaining the colours of the painted materials.
 float3 colour=original*mix(float3(1.0),float3(0.84,0.88,0.92),field.g);
 // Keep the leaf litter and soil grain, with a little rust left in the shadows.
 float stone=dot(colour,float3(.29,.59,.12));
 float3 slate=stone*float3(.81,.95,1.08)+float3(.008,.023,.048);
 // Leave a trace of the original leaf litter in the wooded pockets.
 // The clear soil mask is already world-aligned across tile boundaries.
 colour=mix(colour,slate,ash*(.92-.12*ash*(1.0-field.r)));
 // The route wears through the litter. Keep the painted grain underneath.
 float worn=ash*(1.0-smoothstep(.02,.75,field.b));
 colour=mix(colour,colour*1.23+float3(.039,.036,.031),worn);`;
const finishGround=`
 return half4(clamp(colour,0.0,1.0),ground.a);
}
`;
export const WORLD_GROUND_COLOUR_SHADER=groundSamples+lowland+finishGround;

// On the pass alone, expose blue slate through the needles. Snow collects
// in the lee of each shelf, broken at walking scale by the painted grain.
// Keep the third sampler and all three painted textures shared with camp.
const mountainRock=(ridge:boolean)=>groundSamples+`
 float wear=clamp(ash/.36,0.0,1.0);
 float3 paint=mix(float3(ground.rgb),bare,field.r);
 float grain=dot(paint,float3(.34,.53,.13))-.28;
 float grit=dot(ground.rgb,half3(.35,.53,.12))-.28;
 float light=field.b-.5;
 float frost=${ridge?'smoothstep(7820.0,11120.0,-xy.y)':'0.0'};
 float3 rock=float3(.248,.299,.357)+grain*.99;
 // Pine needles and greenish lichen give way to blue granite.
 float moss=(1.0-frost)*(.64-.58*field.r);
 rock=mix(rock,paint*float3(.98,1.04,.68)+float3(.05,.064,.033),moss);
 float3 track=float3(.377,.338,.289)+float3(.037,.082,.138)*frost+grain*1.31+grit*.45;
 rock=mix(rock,track,smoothstep(.08,.83,wear+grit*.55));
 rock+=light*float3(.267,.198,.108);
`;

// The lower row blends out of the woods, the higher rows collect snow.
// Both give bare rock in the shared strip (-7578..-7390). Specialising
// here also skips frost entirely in the approach row, below its onset at -7820.
export const WIND_APPROACH_GROUND_COLOUR_SHADER=mountainRock(false)+lowland+`
 float shelter=550.0*smoothstep(-2020.0,-1100.0,xy.x);
 float rise=smoothstep(6440.0+shelter,7375.0,-xy.y);
 colour=mix(colour,rock,rise);
`+finishGround;

export const WIND_GROUND_COLOUR_SHADER=mountainRock(true)+`
 float depth=field.g+grain*.59+grit*.4;
 float3 ice=float3(.456,.546,.676)+(grain*.83+light*.187);
 float3 snow=float3(.734,.786,.862)+grain*.73+light*float3(.493,.364,.183);
 float3 drift=mix(ice,snow,smoothstep(.37,.68,depth));
 float bank=smoothstep(.24,.60,depth)*smoothstep(8050.0,8880.0,-xy.y);
 float3 colour=mix(rock,drift,bank);
`+finishGround;
