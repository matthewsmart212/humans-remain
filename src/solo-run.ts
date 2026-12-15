// Keep the title's storage check independent of the renderer and simulation bundles.
export const RUN_SAVE_KEY='safety-last-expedition-v1';
export type SoloStart='fresh'|'continue'|'replace';

export function browserHasRun(){
 try{return localStorage.getItem(RUN_SAVE_KEY)!==null}
 catch{return false}
}

/** A tab may only replace the exact checkpoint it opened or last wrote.
 * Recheck at the write, including after the asynchronous first-frame load. */
export class BrowserRunSlot{
 private previous:string|null;
 constructor(private storage:Pick<Storage,'getItem'|'setItem'>,choice:SoloStart){
  this.previous=storage.getItem(RUN_SAVE_KEY);
  if(choice==='fresh'&&this.previous!==null)throw Error('A saved run was found. Press Play to choose it.');
  if(choice==='continue'&&this.previous===null)throw Error('Your save is no longer available. Press Play to try again.');
 }
 get text(){return this.previous}
 write(text:string){
  if(this.storage.getItem(RUN_SAVE_KEY)!==this.previous)throw Error('Another tab changed your run. Return to the starting screen to load it.');
  this.storage.setItem(RUN_SAVE_KEY,text);
  this.previous=text;
 }
}
