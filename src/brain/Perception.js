export class Perception {
  sample(agent,world) {
    const neighbors=world.agents.filter(other=>other.id!==agent.id)
      .map(other=>({agent:other,distance:Math.hypot(agent.x-other.x,agent.y-other.y)}))
      .filter(item=>item.distance<620).sort((a,b)=>a.distance-b.distance);
    const landmarks=world.landmarks.map(item=>({...item,distance:Math.abs(item.x-agent.x),
      visited:agent.brain.memory.hasVisited(item.id)}))
      .filter(item=>item.distance<650).sort((a,b)=>a.distance-b.distance);
    const recentEvents=(world.events||[]).filter(event=>world.time-(event.time||0)<12)
      .slice(0,8).map(event=>({...event,age:world.time-(event.time||0)}));
    return {
      neighbors,landmarks,recentEvents,
      nearestNeighbor:neighbors[0]||null,
      nearestUnknown:landmarks.find(item=>!agent.brain.memory.hasSeen(item.id))||null,
      worldTime:world.time,groupCenter:world.getGroupCenter(),energy:agent.energy,
      isolation:neighbors.length===0,
      novelty:landmarks.filter(item=>!item.visited).length
    };
  }
}
