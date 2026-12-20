const clamp=v=>Math.max(0,Math.min(1,v));
const storageAvailable=()=>typeof localStorage!=="undefined";
export class Relationships{
constructor(agentId="unknown"){
this.agentId=agentId;
this.storageKey="stickverse.relationships.v2."+agentId;
this.links=new Map();
this.restore();
}
restore(){
if(!storageAvailable())return;
try{const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");if(saved?.version===2)this.links=new Map(saved.links||[]);}
catch(error){console.warn("Could not restore relationships for "+this.agentId,error);}
}
persist(){
if(!storageAvailable())return;
try{localStorage.setItem(this.storageKey,JSON.stringify({version:2,links:[...this.links.entries()]}));}
catch(error){console.warn("Could not save relationships for "+this.agentId,error);}
}
get(id){if(!this.links.has(id))this.links.set(id,{affinity:.35,trust:.25,familiarity:.04,rivalry:.05,interactions:0});return this.links.get(id);}
meet(id){const link=this.get(id);link.familiarity=clamp(link.familiarity+.08);this.persist();}
interact(id,style="friendly",strength=.08){
const link=this.get(id);link.interactions++;link.familiarity=clamp(link.familiarity+strength*.8);
if(style==="challenge"){link.rivalry=clamp(link.rivalry+strength*.9);link.affinity=clamp(link.affinity+strength*.12);}
else{link.affinity=clamp(link.affinity+strength);link.trust=clamp(link.trust+strength*.65);link.rivalry=clamp(link.rivalry-strength*.2);}
this.persist();
}
describe(id){const l=this.get(id);if(l.rivalry>.55)return"Rival";if(l.trust>.58&&l.affinity>.55)return"Trusted friend";if(l.familiarity>.35)return"Familiar";return"New acquaintance";}
strongestLinks(limit=3){return[...this.links.entries()].sort((a,b)=>(b[1].affinity+b[1].trust+b[1].familiarity)-(a[1].affinity+a[1].trust+a[1].familiarity)).slice(0,limit);}
}
