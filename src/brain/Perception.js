export class Perception{
sample(agent,world){const neighbors=world.agents.filter(other=>other.id!==agent.id).map(other=>({agent:other,distance:Math.hypot(agent.x-other.x,agent.y-other.y)})).filter(item=>item.distance<620).sort((a,b)=>a.distance-b.distance);
const landmarks=world.landmarks.map(item=>({...item,distance:Math.abs(item.x-agent.x),visited:agent.brain.memory.hasVisited(item.id)})).filter(item=>item.distance<650).sort((a,b)=>a.distance-b.distance);
return{neighbors,landmarks,nearestNeighbor:neighbors[0]||null,nearestUnknown:landmarks.find(item=>!agent.brain.memory.hasSeen(item.id))||null,worldTime:world.time,groupCenter:world.getGroupCenter(),energy:agent.energy};}
}
