export class GoalSystem{
choose(agent,p,emotions,memory,learning,world){const t=agent.definition.traits;const options=[];
const add=(type,title,reason,score,extra={})=>{let value=score+learning.bias(type);if(memory.recentlyRepeated(type,world.time,11))value-=.22;options.push({type,title,reason,score:value,elapsed:0,phase:"travel",phaseTime:0,...extra});};
if(agent.energy<.78)add("rest","Recover energy","My energy is getting low; a quiet moment will help.",(1-agent.energy)*1.45+t.caution*.16);
if(p.nearestNeighbor&&t.sociability>.35){const other=p.nearestNeighbor.agent;const link=agent.brain.relationships.get(other.id);add("socialize","Connect with "+other.definition.name,"I want to understand what "+other.definition.name+" is doing.",t.sociability*.42+(1-emotions.belonging)*.38+(1-link.familiarity)*.18,{targetId:other.id});}
const unknown=p.landmarks.find(item=>!memory.hasVisited(item.id));
if(unknown)add("investigate","Investigate "+unknown.name,"I have not fully explored this place yet.",t.curiosity*.48+emotions.curiosity*.32+.2,{landmarkId:unknown.id});
const bench=world.getLandmark("workbench");
if(bench&&t.creativity+t.inventiveness>1.12)add("create","Experiment at the workbench","I have an idea worth testing.",t.creativity*.34+t.inventiveness*.42+.12,{landmarkId:bench.id});
if(t.protectiveness>.68)add("guard","Check on the group","I should keep an eye on how everyone is doing.",t.protectiveness*.58+emotions.belonging*.12);
if(p.nearestNeighbor&&t.competitiveness>.68&&p.nearestNeighbor.distance<420)add("challenge","Challenge "+p.nearestNeighbor.agent.definition.name,"A friendly challenge could test what I can do.",t.competitiveness*.53+emotions.confidence*.18,{targetId:p.nearestNeighbor.agent.id});
add("explore","Explore somewhere new","There may be something interesting beyond what I know.",.28+t.curiosity*.28+(1-emotions.joy)*.08,{targetX:world.randomExplorePoint(agent)});
options.sort((a,b)=>b.score-a.score);return options[0];}
}
