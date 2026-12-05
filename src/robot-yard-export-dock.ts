import {yardPoint,yardUnit as U} from './depot-space';
import type {YardBox} from './yard-shell-art';

// West (landward) side of the fixed outer siding, cut from the same survey
// that sets the stopped flatbed. No fixture extends into the world-edge void.
export const yardExportDock={
 head:yardPoint(1490,1152),
 mouth:yardPoint(1469,1171),
 bin:yardPoint(1464,1175),
 lipY:yardPoint(0,1181).y,
 edgeU:1519,
};
export const yardExportDockBounds:YardBox={...yardPoint(1439,1144),width:76*U,height:57*U};

// Freight drops below the actual near lip; the painted front stays depth
// sorted instead of making parts fade out on the open rails.
export function clipExportReceiver(ctx:CanvasRenderingContext2D){
 const d=yardExportDock;
 ctx.beginPath();
 ctx.moveTo(d.bin.x-38*U,d.bin.y-75*U);
 ctx.lineTo(d.bin.x+95*U,d.bin.y-75*U);
 ctx.lineTo(d.bin.x+95*U,d.lipY+31*U);
 ctx.lineTo(d.bin.x+22*U,d.lipY+31*U);
 ctx.lineTo(d.bin.x+13*U,d.lipY-2*U);
 ctx.lineTo(d.bin.x-38*U,d.lipY+3*U);
 ctx.closePath();ctx.clip();
}
