import type {WindPage} from './wind-story-data';
const plates:Record<WindPage,number>={
 cart:require('../public/survival/eighteenth-cup/cart.webp'),
 tent:require('../public/survival/eighteenth-cup/tent.webp'),
 pump:require('../public/survival/eighteenth-cup/pump.webp'),
 bench:require('../public/survival/eighteenth-cup/bench.webp'),
};
export const windPlate=(name:WindPage)=>plates[name];
