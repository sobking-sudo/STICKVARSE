import{Brain}from"../brain/Brain.js";
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));const smooth=(a,b,k)=>a+(b-a)*k;
export class StickFigure{
constructor(definition,index,world){this.definition=definition;this.id=definition.id;this.x=180+index*330;this.y=world.groundY;this.vx=0;this.facing=index%2===0?1:-1;this.energy=.78+(index%3)*.07;this.animationTime=index*.8;this.motion=0;this.pose="idle";this.thought="I am waking up and observing.";this.stuckTime=0;this.thinkClock=Math.random()*.15;this.intent={mode:"think",targetX:this.x,text:this.thought};this.brain=new Brain(this);this.world=world;}
update(dt,world){this.animationTime+=dt;this.thinkClock-=dt;if(this.thinkClock<=0){this.intent=this.brain.update(world,.28);this.thinkClock=.28+Math.random()*.035;this.thought=this.intent.text||this.thought;}
const mode=this.intent.mode||"think";if(mode==="move"){const diff=this.intent.targetX-this.x;const dir=Math.abs(diff)<18?0:Math.sign(diff);const speed=95+this.definition.traits.independence*30;this.vx=smooth(this.vx,dir*speed,Math.min(1,dt*3.8));if(dir)this.facing=dir;if(Math.abs(this.vx)>16)this.energy=clamp(this.energy-dt*.006,.08,1);if(Math.abs(diff)<22)this.stuckTime=0;else if(Math.abs(this.vx)<12)this.stuckTime+=dt;else this.stuckTime=0;}else{this.vx=smooth(this.vx,0,Math.min(1,dt*5));this.stuckTime=0;}
if(mode==="rest")this.energy=clamp(this.energy+dt*.12,0,1);else if(mode==="socialize"||mode==="observe")this.energy=clamp(this.energy-dt*.002,0,1);else this.energy=clamp(this.energy-dt*.004,0,1);
this.x=clamp(this.x+this.vx*dt,65,world.width-65);this.motion=smooth(this.motion,Math.min(1,Math.abs(this.vx)/125),Math.min(1,dt*8));this.pose=mode;}
}
