const clamp=(v,min=-.35,max=.45)=>Math.max(min,Math.min(max,v));
const storageAvailable=()=>typeof localStorage!=="undefined";

export class Learning{
constructor(agentId="unknown"){
this.agentId=agentId;
this.storageKey="stickverse.learning.v2."+agentId;
this.values=new Map();
this.samples=new Map();
this.learningRate=.22;
this.restore();
}
restore(){
if(!storageAvailable())return;
try{
const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");
if(saved?.version!==2)return;
this.values=new Map(saved.values||[]);
this.samples=new Map(saved.samples||[]);
}catch(error){console.warn("Could not restore learning for "+this.agentId,error);}
}
persist(){
if(!storageAvailable())return;
try{localStorage.setItem(this.storageKey,JSON.stringify({version:2,values:[...this.values],samples:[...this.samples]}));}
catch(error){console.warn("Could not save learning for "+this.agentId,error);}
}
bias(type){return this.values.get(type)||0;}
reinforce(type,reward){
const old=this.values.get(type)||0;
this.values.set(type,clamp(old+this.learningRate*(reward-old)));
this.samples.set(type,(this.samples.get(type)||0)+1);
this.persist();
}
summary(){return[...this.values.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4);}
}
