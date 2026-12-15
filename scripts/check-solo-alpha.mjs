#!/usr/bin/env node
// One survival run with normal inventory and genuine saves between legs.
// Use --world to change the source and --snapshots to retain all checkpoints.
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {parseArgs} from 'node:util';

const {values:{world,snapshots}}=parseArgs({options:{
 world:{type:'string',default:process.env.HR_WORLD||'native/assets/world-snapshot.json'},
 snapshots:{type:'string'},
}});
const directory=snapshots?resolve(snapshots):mkdtempSync(join(tmpdir(),'solo-alpha-'));
if(snapshots)mkdirSync(directory); // Do not overwrite a previous rehearsal.
const legs=[
 ['camp','09-dawn'],
 ['patch','16-parcel-claimed'],
 ['relay','06-torch-lit'],
 ['return','06-home'],
];
try{
 let previous;
 for(const [name,last] of legs){
  const path=join(directory,name);
  execFileSync(process.execPath,['scripts/check-solo-'+name+'.mjs','--world',world,'--snapshots',path,
   ...(previous?['--resume',previous]:[])],{stdio:'inherit'});
  previous=join(path,last+'.json');
 }
 console.log('PASS from the first camp chest through Night 3 and Patch’s return');
 if(snapshots)console.log('Rehearsal checkpoints saved in',directory);
}finally{
 if(!snapshots)rmSync(directory,{recursive:true,force:true});
}
