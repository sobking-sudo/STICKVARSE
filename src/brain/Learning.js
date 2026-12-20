const clamp=(v,min=-.35,max=.45)=>Math.max(min,Math.min(max,v));
export class Learning{
constructor(){this.values=new Map();this.samples=new Map();this.learningRate=.22;}
bias(type){return this.values.get(type)||0;}
reinforce(type,reward){const old=this.values.get(type)||0;this.values.set(type,clamp(old+this.learningRate*(reward-old)));this.samples.set(type,(this.samples.get(type)||0)+1);}
summary(){return[...this.values.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4);}
}
