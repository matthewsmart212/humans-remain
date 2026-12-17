import type {WindPage} from './wind-story-data';
import {fieldNoteArt} from './patch-field-notes';
// Web requests just the open illustration. Metro resolves wind-plates.native.
export const windPlate=(name:WindPage)=>({uri:'/survival/eighteenth-cup/'+name+'.webp'});
export const patchPlate=(id:string)=>({uri:fieldNoteArt(id)});
const material=(name:string)=>({uri:'/survival/patch-ui-v1/'+name});
export const boundBook={
 harness:{uri:'/survival/equipment/rescue-harness-v1.webp'},
 cup:{uri:'/survival/wind-pass-v1/spring.webp'},
 cloth:material('panel-texture.webp'),corner:material('copper-corner.png'),icon:material('journal-book.png'),
 amber:material('reply-amber.webp'),pine:material('reply-pine.webp'),speech:material('speech-plate.webp'),
 paper:{uri:'/survival/patch-v3/letter.webp'},
};
