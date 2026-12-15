const fs=require('node:fs'),assert=require('node:assert/strict'),sharp=require('node:module').createRequire(process.cwd()+'/package.json')('sharp'),crypto=require('node:crypto');
const path=require('node:path');
const base=path.resolve(process.argv[2]||'.qa/pair');
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
const atlas=async(role)=>{
 const manifest=file=>JSON.parse(fs.readFileSync(file));
 const h=path.join(base,role),cache={};
 for(const [src,dir,name] of [[h,h,'ref'],['src','public/survival/field-motion','now']]){
  const parts=manifest(path.join(src,'field-upper.json'));
  const data=await sharp(path.join(dir,'upper.webp')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const record={};
  for(let i=3;i<data.data.length;i+=4)if(!data.data[i])data.data[i-1]=data.data[i-2]=data.data[i-3]=0;
  for(const [id,[x,y,w,h,...dest]] of Object.entries(parts)){
   if(role==='engineer'){
    if(!/^engineer(?:-alt|-rust)?\//.test(id))continue;
   }else if(!id.startsWith('hunter/'))continue;
   const pixels=[];
   for(let i=0;i<h;i++){
    const offset=((y+i)*data.info.width+x)*4;
    pixels.push(data.data.subarray(offset,offset+w*4));
   }
   record[id]=[w,h,...dest,digest(Buffer.concat(pixels))];
  }
  cache[name]=record;
 }
 assert.deepEqual(cache.ref,cache.now);
 return {role,matched:Object.keys(cache.ref).length,layerSha256:digest(JSON.stringify(cache.ref))};
}
function compare(){
 const sources=['hunter','engineer'].map(role=>fs.openSync(path.join(base,role,'harvest.rgba')));
 const w=704,h=646,frames=416;
 const pair=sources.map(()=>Buffer.alloc(w*h*4)),bounds={left:w,right:0,top:h,bottom:0};
 let min=w*h,max=0;
 const failures=[];
 for(let f=0;f<frames;f++){
   sources.forEach((fd,i)=>assert.equal(fs.readSync(fd,pair[i]),pair[i].length));
   const a=new Uint32Array(pair[0].buffer),b=new Uint32Array(pair[1].buffer);
   let n=0,outside=0;
   for(let i=0;i<a.length;i++){
    if(a[i]===b[i])continue;
    const x=i%w,y=Math.floor(i/w);n++;
    bounds.left=Math.min(x,bounds.left);bounds.right=Math.max(x,bounds.right);
    bounds.top=Math.min(y,bounds.top);bounds.bottom=Math.max(y,bounds.bottom);
    if(x<254||x>450||y<242||y>398)outside++;
   }
   if(outside||n<1000)failures.push({f,tick:815+2*f,n,outside});
   min=Math.min(min,n);max=Math.max(max,n);
 }
 sources.forEach(fd=>fs.closeSync(fd));
 return {frames,min,max,bounds,failures};
}
(async()=>{
 const result={matte:compare(),sources:await Promise.all(['hunter','engineer'].map(atlas))};
 fs.writeFileSync(path.join(base,'pixel-check.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify(result).slice(0,720));
 assert.equal(result.matte.failures.length,0,'Outside actor area');
})();
