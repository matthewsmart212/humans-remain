import type {WindPage} from './wind-story-data';
// Web requests just the open illustration. Metro resolves wind-plates.native.
export const windPlate=(name:WindPage)=>({uri:'/survival/eighteenth-cup/'+name+'.webp'});
