/** A soft contact shadow drawn in world space, before the actor's sprite. */
export function drawActorGroundShadow(ctx:CanvasRenderingContext2D,x:number,y:number,radiusX:number,radiusY:number){
 ctx.save();
 ctx.fillStyle='#111c1326';ctx.beginPath();ctx.ellipse(x,y,radiusX,radiusY,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#111c1333';ctx.beginPath();ctx.ellipse(x,y,radiusX*.72,radiusY*.65,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
