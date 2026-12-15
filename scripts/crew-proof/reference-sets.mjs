// node scripts/crew-proof/reference-sets.mjs
// Prepare three local Vite playtests. These copies live outside the client build.
// The archived upper sheets already include the current Hunter, palms and grips.
// Each blink is a complete painted head. There is no character editor here.
import {cpSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const media='/docs/qa/character-motion/media/redesign';
const sets={a:'ba264e8',b:'9ea6171',c:'da22642'};
const read=file=>readFileSync(file,'utf8');

for(const [id,commit] of Object.entries(sets)){
 const root='.qa/looks/'+id,base='/'+root+'/',archive='.'+media+'/'+id;
 const put=(file,text)=>writeFileSync(root+'/'+file,text);
 const replace=(file,from,to)=>{
  const text=read(root+'/'+file);
  assert(text.includes(from),'Check the preview against the latest '+file);
  put(file,text.replaceAll(from,to));
 };
 // Keep the active checkout, its public files and its save slots untouched.
 // The app uses relative module imports and absolute public asset URLs.
 mkdirSync(root+'/art',{recursive:true});
 cpSync('src',root+'/src',{recursive:true});
 for(const name of readdirSync('src').filter(file=>/\.tsx?$/.test(file))){
  const text=read('src/'+name);
  if(text.includes('../public/'))put('src/'+name,text.replaceAll('../public/','../../../../public/'));
 }
 for(const file of readdirSync(archive)){
  if(file.endsWith('.webp'))cpSync(archive+'/'+file,root+'/art/'+file);
 }
 for(const file of ['hunter.webp','hunter-map.webp','hunter-badge.webp']){
  cpSync('public/survival/field-motion/'+file,root+'/art/'+file);
 }
 cpSync(archive+'/field-upper.json',root+'/src/field-upper.json');
 replace('src/field-art.ts','/survival/field-motion/upper.webp',base+'art/upper.webp');
 replace('src/field-portraits.ts','/survival/field-motion/',base+'art/');
 for(const [file,key] of [['start-profile','humans-remain-survivor-profile-v1'],['solo-run','safety-last-expedition-v1']]){
  replace('src/'+file+'.ts',key,'reference-'+id+'-'+key);
 }
 if(id==='a'){
  // The original Scrap Runner has one rolled cream sleeve and one orange
  // sleeve. Use the original far-arm painting at the existing shoulder.
  const file='src/field-renderer.ts';
  replace(file,' const key=coat+view',` const other=role==='survivor'?prefix+'other-':coat;
 const key=coat+view`);
  replace(file,'sleeve(ctx,art,coat,far,off)','sleeve(ctx,art,other,far,off)');
  replace(file,'sleeve(ctx,art,coat,[x,y-47],off)','sleeve(ctx,art,other,[x,y-47],off)');
 }
 put('index.html',read('index.html').replace('/src/main.tsx',base+'src/main.tsx'));
 const drill='scripts/crew-proof/';
 for(const file of ['stage.js','drill.js'])cpSync(drill+file,root+'/'+drill+file);
 replace(drill+'stage.js',"location.href='/?proof='","location.href='./?proof='");
 replace(drill+'stage.js','team=roles.map(practice);sync();resize();',`team=roles.map(practice);
 for(const actor of team){actor.item='fists';for(let i=0;i<22;i++)actor.step()}
 sync();resize();`);

 const tabs=Object.keys(sets).map(key=>
  `<a href="../${key}/crew.html" ${key===id?'aria-current="page"':''}>${key.toUpperCase()}</a>`).join('');
 const clip=`<section id="films">
  <div class="heading"><h2>Compare the sets</h2><div id="reels"></div>
   <a href="${media}/references.png">View portraits</a></div>
  <video controls playsinline preload="none" muted poster="${media}/walking.png" src="${media}/references.mp4"></video>
 </section>`;
 const style=`<style>
 nav{gap:4px}nav a{font:22px Display;display:grid;place-items:center;min-width:44px;min-height:44px;border-radius:5px}
 nav a[aria-current]{background:var(--gold);color:#19251f}video{width:min(100%,616px)}
 @media(max-width:610px){#brand{font-size:17px}#brand svg{display:none}nav a{min-width:36px}}
 @media(orientation:landscape) and (max-height:500px){header{display:flex;padding-bottom:3px}}
 </style>`;
 put('crew.html',read('crew.html')
  .replace('href="/"','href="./"')
  .replace(/<nav.*<\/nav>/,`<nav aria-label="Archive">${tabs}<a href="/crew.html">Now</a></nav>`)
  .replace('Field crew</h1>','Set '+id.toUpperCase()+'</h1>')
  .replace('Survival &nbsp; / &nbsp; Private playtest','Art archive &nbsp; / &nbsp; '+commit)
  .replace('/scripts/crew-proof/stage.js',base+drill+'stage.js')
  .replace('Choose a character above. Play opens the title screen. Existing saves keep their character.',
   'Play uses a separate save for this set. Hunter is unchanged.')
  .replace(/<section id="films"[\s\S]*?<\/section>/,clip)
  .replace('</head>',style+'</head>'));
 console.log(base+'crew.html');
}
