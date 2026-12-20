const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const smooth=(a,b,k)=>a+(b-a)*k;
export class Emotions {
  constructor() {
    this.curiosity=.55;this.joy=.35;this.belonging=.45;this.confidence=.55;
    this.frustration=.08;this.calm=.7;this.surprise=0;this.fear=0;this.affection=.3;
    this.anticipation=.25;this.sadness=0;this.anger=0;
  }
  update(agent,perception,dt,understanding=null) {
    const t=agent.definition.traits;
    const social=perception.neighbors.length?.72:.24;
    const novelty=perception.novelty>0?.85:.34;
    const low=1-agent.energy;
    const blocked=agent.stuckTime>1.5?.8:.08;
    const k=Math.min(1,dt*2.4);
    const surprise=understanding?.surprise||0;
    const fear=understanding?.threat||0;
    const eventJoy=(understanding?.noticed||[]).some(e=>e.emotion==="joy")?.78:.25;
    this.surprise=smooth(this.surprise,surprise,k*1.4);
    this.fear=smooth(this.fear,fear,k);
    this.curiosity=smooth(this.curiosity,clamp(t.curiosity*.48+novelty*.24+surprise*.28),k);
    this.belonging=smooth(this.belonging,clamp(social*.38+t.sociability*.28+this.affection*.2+.14),k*.6);
    this.confidence=smooth(this.confidence,clamp(.28+t.assertiveness*.32+(agent.energy-.5)*.18-this.frustration*.24+this.joy*.12),k*.45);
    this.frustration=smooth(this.frustration,clamp(blocked*.52+low*.22+this.anger*.26),k);
    this.joy=smooth(this.joy,clamp(social*.22+(1-low)*.2+(1-this.frustration)*.2+eventJoy*.2+.12),k*.55);
    this.calm=smooth(this.calm,clamp(1-this.frustration*.52-this.fear*.42-t.assertiveness*.08),k*.4);
    this.affection=smooth(this.affection,clamp(.18+t.sociability*.3+social*.28+this.belonging*.24),k*.22);
    this.anticipation=smooth(this.anticipation,clamp(this.curiosity*.42+surprise*.3+this.confidence*.18),k*.35);
    this.sadness=smooth(this.sadness,clamp(low*.24+this.frustration*.3+fear*.3-this.joy*.12),k*.28);
    this.anger=smooth(this.anger,clamp(blocked*.36+fear*.16+this.frustration*.24-t.caution*.08),k*.22);
  }
  get mood() {
    if(this.fear>.62)return"Alert";
    if(this.frustration>.62)return"Frustrated";
    if(this.surprise>.68)return"Surprised";
    if(this.curiosity>.76)return"Curious";
    if(this.joy>.68)return"Cheerful";
    if(this.belonging>.68)return"Connected";
    if(this.sadness>.58)return"Downcast";
    if(this.calm>.72)return"Calm";
    return"Thoughtful";
  }
}
