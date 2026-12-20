const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));

/**
 * Persistent, agent-centred model of what is happening in the world.
 * It turns raw event-log entries into noticed changes, causal beliefs and predictions.
 */
export class WorldModel {
  constructor(agentId) {
    this.agentId=agentId;
    this.storageKey="stickverse.world-model.v1."+agentId;
    this.lastEventTime=-1;
    this.lastEventSignature="";
    this.knownPeople=new Map();
    this.beliefs=new Map();
    this.predictions=[];
    this.recentEvents=[];
    this.surprise=0;
    this.threat=0;
    this.socialNeed=0.35;
    this.restore();
  }

  restore() {
    try {
      const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");
      if(!saved||saved.version!==1)return;
      this.knownPeople=new Map(saved.knownPeople||[]);
      this.beliefs=new Map(saved.beliefs||[]);
      this.recentEvents=(saved.recentEvents||[]).slice(0,24);
      this.lastEventTime=Number.isFinite(saved.lastEventTime)?saved.lastEventTime:-1;
    } catch(error) {}
  }

  persist() {
    try {
      localStorage.setItem(this.storageKey,JSON.stringify({
        version:1,
        knownPeople:[...this.knownPeople.entries()].slice(-30),
        beliefs:[...this.beliefs.entries()].slice(-50),
        recentEvents:this.recentEvents.slice(0,24),
        lastEventTime:this.lastEventTime
      }));
    } catch(error) {}
  }

  observe(agent,world,perception) {
    const events=(world.events||[]).slice().sort((a,b)=>(a.time||0)-(b.time||0));
    const noticed=[];
    for(const event of events) {
      const signature=[event.time,event.kind,event.actorId,event.message].join("|");
      if(signature===this.lastEventSignature||event.time<this.lastEventTime)continue;
      if(event.actorId===this.agentId) {
        this.lastEventSignature=signature;
        this.lastEventTime=Math.max(this.lastEventTime,event.time||0);
        continue;
      }
      const actor=world.agents.find(item=>item.id===event.actorId);
      const distance=actor?Math.hypot(actor.x-agent.x,actor.y-agent.y):Infinity;
      const sensed=perception.recentEvents?.find(item=>item.time===event.time&&item.message===event.message);
      const relevance=actor?(distance<520?1:distance<760&&sensed?.audible?0.58:0.28):0.72;
      if(relevance>0.4) {
        const understood=this.interpret(event,actor,agent,world);
        if(understood) {
          noticed.push(understood);
          this.recentEvents.unshift(understood);
          this.recentEvents=this.recentEvents.slice(0,24);
        }
      }
      this.lastEventSignature=signature;
      this.lastEventTime=Math.max(this.lastEventTime,event.time||0);
    }

    const nearest=perception.nearestNeighbor;
    this.socialNeed=clamp(nearest?0.18:0.62);
    this.surprise=Math.max(0,this.surprise-0.65*0.25);
    this.threat=Math.max(0,this.threat-0.22*0.25);
    for(const item of noticed) {
      if(item.emotion==="surprise")this.surprise=clamp(this.surprise+item.intensity*0.72);
      if(item.emotion==="fear")this.threat=clamp(this.threat+item.intensity*0.65);
    }
    this.updatePredictions(agent,world,perception);
    if(noticed.length)this.persist();
    return {noticed, surprise:this.surprise, threat:this.threat, socialNeed:this.socialNeed,
      predictions:this.predictions.slice(0,3), recentEvents:this.recentEvents.slice(0,5)};
  }

  interpret(event,actor,agent,world) {
    const message=String(event.message||"Something happened.");
    const lower=message.toLowerCase();
    let category="world-change",emotion="curiosity",intensity=0.38,meaning="I noticed a change, but I do not know its full meaning yet.";
    if(/break|destroy|demolish|attack|hit|fight|danger|lost|failed/.test(lower)) {
      category="conflict";emotion="fear";intensity=0.72;
      meaning="Something was damaged or a conflict happened. I should watch carefully before deciding what to do.";
    } else if(/build|create|place|made|finished|completed|house|tower|bridge/.test(lower)) {
      category="creation";emotion="surprise";intensity=0.62;
      meaning="Someone made something new. I can inspect the result and learn how it was done.";
    } else if(/help|friend|together|share|welcome|thank/.test(lower)) {
      category="cooperation";emotion="joy";intensity=0.56;
      meaning="I noticed cooperation. Working together may be useful and strengthen trust.";
    } else if(/mouse|human|cursor|click/.test(lower)) {
      category="human-action";emotion="surprise";intensity=0.78;
      meaning="A human changed something in our world. I should pay attention to the human's actions.";
    } else if(/discover|found|secret|unknown|mystery/.test(lower)) {
      category="discovery";emotion="curiosity";intensity=0.68;
      meaning="Something unfamiliar has been discovered. I want to understand it.";
    }
    const actorId=actor?.id||event.actorId||null;
    const actorName=actor?.definition?.name||actor?.name||"someone";
    const beliefKey=category+":"+actorId;
    const prior=this.beliefs.get(beliefKey)||{count:0,confidence:0.2};
    prior.count++;
    prior.confidence=clamp(prior.confidence+0.12);
    prior.lastSeen=world.time;
    this.beliefs.set(beliefKey,prior);
    if(actorId)this.knownPeople.set(actorId,{name:actorName,lastAction:category,confidence:prior.confidence});
    return {kind:category,actorId,actorName,message,meaning,emotion,intensity,time:world.time,confidence:prior.confidence};
  }

  updatePredictions(agent,world,perception) {
    const predictions=[];
    const curious=agent.definition.traits.curiosity||0.5;
    if(perception.nearestNeighbor) {
      predictions.push({kind:"social",confidence:0.45+curious*0.2,text:"The nearby character may notice me if I approach."});
    }
    const recentCreation=this.recentEvents.find(item=>item.kind==="creation"&&world.time-item.time<18);
    if(recentCreation) {
      predictions.push({kind:"learning",confidence:recentCreation.confidence,text:"Inspecting the new creation may reveal a useful technique."});
    }
    if(this.threat>0.35) {
      predictions.push({kind:"safety",confidence:this.threat,text:"It may be safer to observe before approaching the disturbance."});
    }
    this.predictions=predictions.slice(0,5);
  }

  recallAbout(actorId) { return this.knownPeople.get(actorId)||null; }
  get lastNoticed() { return this.recentEvents[0]||null; }
}
