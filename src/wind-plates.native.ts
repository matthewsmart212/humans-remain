import type {WindPage} from './wind-story-data';
import {FIELD_NOTE_ART,fieldNoteArt} from './patch-field-notes';
import {BUNDLED_ART} from '../native/bundled-art';
const plates:Record<WindPage,number>={
 cart:require('../public/survival/eighteenth-cup/cart.webp'),
 tent:require('../public/survival/eighteenth-cup/tent.webp'),
 pump:require('../public/survival/eighteenth-cup/pump.webp'),
 answer:require('../public/survival/eighteenth-cup/answer.webp'),
 bench:require('../public/survival/eighteenth-cup/bench.webp'),
};
export const windPlate=(name:WindPage)=>plates[name];
const drawings:Record<string,number>={
 [FIELD_NOTE_ART.note]:require('../public/survival/patch-v4/station-sketch.webp'),
 [FIELD_NOTE_ART.drive]:require('../public/survival/patch-v5/drive-rubbing.webp'),
 [FIELD_NOTE_ART.dispatch]:require('../public/survival/patch-v5/dispatch-slip.webp'),
};
export function patchPlate(id:string){
 const url=fieldNoteArt(id);
 return drawings[url]??BUNDLED_ART[url];
}
export const boundBook={
 harness:require('../public/survival/equipment/rescue-harness-v1.webp'),
 cup:require('../public/survival/wind-pass-v1/spring.webp'),
 cloth:require('../public/survival/patch-ui-v1/panel-texture.webp'),
 corner:require('../public/survival/patch-ui-v1/copper-corner.png'),
 icon:require('../public/survival/patch-ui-v1/journal-book.png'),
 amber:require('../public/survival/patch-ui-v1/reply-amber.webp'),
 pine:require('../public/survival/patch-ui-v1/reply-pine.webp'),
 speech:require('../public/survival/patch-ui-v1/speech-plate.webp'),
 paper:require('../public/survival/patch-v3/letter.webp'),
};
