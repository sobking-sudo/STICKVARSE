const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const smooth=(a,b,k)=>a+(b-a)*k;
export class Emotions{
constructor(){this.curiosity=.55;this.joy=.35;this.belonging=.45;this.confidence=.55;this.frustration=.08;this.calm=.7;}
update(agent,perception,dt){const t=agent.definition.traits;const social=perception.neighbors.length?.72:.24;const novelty=perception.landmarks.some(item=>!agent.brain.memory.hasSeen(item.id))?.85:.34;const low=1-agent.energy;const blocked=agent.stuckTime>1.5?.8:.08;const k=Math.min(1,dt*2.8);
this.curiosity=smooth(this.curiosity,clamp(t.curiosity*.62+novelty*.38),k);
this.belonging=smooth(this.belonging,clamp(social*.48+t.sociability*.34+.18),k*.65);
this.confidence=smooth(this.confidence,clamp(.35+t.assertiveness*.45+(agent.energy-.5)*.2-this.frustration*.2),k*.45);
this.frustration=smooth(this.frustration,clamp(blocked*.65+low*.32),k);
this.joy=smooth(this.joy,clamp(social*.32+(1-low)*.25+(1-this.frustration)*.25+.18),k*.55);
this.calm=smooth(this.calm,clamp(1-this.frustration*.7-t.assertiveness*.12),k*.4);}
get mood(){if(this.frustration>.62)return"Frustrated";if(this.curiosity>.76)return"Curious";if(this.joy>.68)return"Cheerful";if(this.belonging>.68)return"Connected";if(this.calm>.72)return"Calm";return"Thoughtful";}
}
