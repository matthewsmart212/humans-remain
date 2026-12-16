import type {Direction} from './survival-engine';

export const residentWalker={key:'yardResidentWalker',url:'/survival/reclamation-robot-yard/residents-scrap-walker-v3.webp',cell:256};
export const residentSkitter={key:'yardResidentSkitter',url:'/survival/reclamation-robot-yard/residents-skitter-v1.webp',cell:192};
export const headingRow:Record<Direction,number>={down:0,'down-left':1,'down-right':1,left:2,right:2,'up-left':3,'up-right':3,up:4};

// A responder may turn before its combat page arrives. The work atlas has
// frames 0–7 for every heading. Use the neutral pose for absent stagger frames
// and preserve the full-size combat transform, foot position and mirroring.
export function drawResidentFrame(ctx:CanvasRenderingContext2D,image:HTMLImageElement,cell:number,direction:Direction,frame:number,size:number){
 ctx.drawImage(image,(frame<8?frame:0)*cell,headingRow[direction]*cell,cell,cell,0,0,size,size);
}
