const clamp=(value,min=0,max=1)=>Math.max(min,Math.min(max,value));

/**
 * Agent-centred sensory model: range, facing, motion, novelty and event audibility.
 * This is simulated perception from the world state, not pixel-level computer vision.
 */
export class Perception {
  constructor() {
    this.lastPositions=new Map();
    this.lastFocusId=null;
  }

  sample(agent,world) {
    const facing=agent.facing||1;
    const neighbors=world.agents.filter(other=>other.id!==agent.id)
      .map(other=>{
        const dx=other.x-agent.x;
        const dy=(other.y||0)-(agent.y||0);
        const distance=Math.hypot(dx,dy);
        const previous=this.lastPositions.get(other.id);
        const elapsed=previous?Math.max(0.05,world.time-previous.time):0.28;
        const velocityX=previous?(other.x-previous.x)/elapsed:other.vx||0;
        const inField=Math.abs(dx)<85||dx*facing>-24;
        const visible=distance<560&&inField;
        const approaching=dx*velocityX<0&&Math.abs(velocityX)>8;
        const movingAway=dx*velocityX>0&&Math.abs(velocityX)>8;
        return {agent:other,distance,dx,dy,velocityX,visible,approaching,movingAway,
          attention:clamp((1-distance/620)*0.58+(visible?0.28:0)+(approaching?0.14:0))};
      })
      .filter(item=>item.distance<680)
      .sort((a,b)=>b.attention-a.attention);

    for(const other of world.agents) {
      if(other.id!==agent.id)this.lastPositions.set(other.id,{x:other.x,time:world.time});
    }

    const visibleNeighbors=neighbors.filter(item=>item.visible);
    const landmarks=world.landmarks.map(item=>{
      const dx=item.x-agent.x;
      const distance=Math.abs(dx);
      const visible=distance<610&&(distance<90||dx*facing>-25);
      return {...item,distance,dx,visible,
        visited:agent.brain.memory.hasVisited(item.id),
        known:agent.brain.memory.hasSeen(item.id),
        attention:clamp((1-distance/680)*0.72+(visible?0.28:0))};
    }).filter(item=>item.distance<700).sort((a,b)=>b.attention-a.attention);

    const recentEvents=(world.events||[])
      .filter(event=>world.time-(event.time||0)<14)
      .map(event=>{
        const source=world.agents.find(other=>other.id===event.actorId);
        const distance=source?Math.hypot(source.x-agent.x,source.y-agent.y):Infinity;
        return {...event,distance,age:world.time-(event.time||0),
          audible:distance<760||!source,
          visible:!!source&&distance<560&&
            (Math.abs(source.x-agent.x)<85||(source.x-agent.x)*facing>-24)};
      })
      .filter(event=>event.audible)
      .sort((a,b)=>a.age-b.age)
      .slice(0,8);

    const nearestNeighbor=neighbors[0]||null;
    const nearestVisible=visibleNeighbors.slice().sort((a,b)=>a.distance-b.distance)[0]||null;
    const nearestUnknown=landmarks.find(item=>!item.known)||null;
    const focusCandidates=[
      ...visibleNeighbors.map(item=>({kind:"character",id:item.agent.id,x:item.agent.x,attention:item.attention,distance:item.distance})),
      ...landmarks.filter(item=>item.visible&&!item.visited).map(item=>({kind:"landmark",id:item.id,x:item.x,attention:item.attention,distance:item.distance}))
    ].sort((a,b)=>b.attention-a.attention);
    const focus=focusCandidates[0]||null;
    const approaching=neighbors.filter(item=>item.approaching);
    const worldEvents=recentEvents.filter(item=>item.age<5);
    const groupCenter=world.getGroupCenter();

    this.lastFocusId=focus?.id||this.lastFocusId;
    return {
      neighbors,visibleNeighbors,landmarks,recentEvents,nearestNeighbor,
      nearestVisible,nearestUnknown,focus,approaching,
      worldTime:world.time,groupCenter,energy:agent.energy,
      isolation:neighbors.length===0,
      novelty:landmarks.filter(item=>!item.visited).length,
      awareness:clamp(visibleNeighbors.length*0.17+worldEvents.length*0.13+
        (nearestUnknown?0.18:0.04)+(focus?0.22:0.05)),
      sensorySummary:{
        visibleCharacters:visibleNeighbors.length,
        nearbyCharacters:neighbors.length,
        visibleLandmarks:landmarks.filter(item=>item.visible).length,
        audibleEvents:recentEvents.length,
        approachingCharacters:approaching.length,
        focusKind:focus?.kind||"none",
        focusId:focus?.id||null
      }
    };
  }
}
