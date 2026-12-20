export class Planner{
step(agent,goal,world,dt){goal.elapsed+=dt;let targetX=agent.x,targetAgent=null,landmark=null,mode="think",text=goal.reason,done=false;
if(goal.targetId)targetAgent=world.agents.find(item=>item.id===goal.targetId)||null;
if(goal.landmarkId)landmark=world.getLandmark(goal.landmarkId);
if(goal.type==="rest"){mode="rest";text="I am taking a quiet break and restoring my energy.";done=agent.energy>.88||goal.elapsed>8;}
else if(goal.type==="socialize"&&targetAgent){targetX=targetAgent.x+(agent.x<targetAgent.x?-48:48);if(Math.abs(agent.x-targetAgent.x)>82){mode="move";text="I am going over to "+targetAgent.definition.name+".";}else{mode="socialize";goal.phaseTime+=dt;text="I am spending time with "+targetAgent.definition.name+".";done=goal.phaseTime>2.8;}}
else if((goal.type==="investigate"||goal.type==="create")&&landmark){targetX=landmark.x;if(Math.abs(agent.x-landmark.x)>62){mode="move";text="I am heading toward "+landmark.name+".";}else{mode=goal.type==="create"?"create":"inspect";goal.phaseTime+=dt;text=goal.type==="create"?"I am testing an idea and learning from the result.":"I am studying "+landmark.name+" and adding it to my memory.";done=goal.phaseTime>(goal.type==="create"?3.2:2.4);}}
else if(goal.type==="guard"){targetX=world.getGroupCenter()-90;if(Math.abs(agent.x-targetX)>70){mode="move";text="I am moving to a place where I can observe the group.";}else{mode="observe";goal.phaseTime+=dt;text="I am watching the group and noticing what everyone needs.";done=goal.phaseTime>3.3;}}
else if(goal.type==="challenge"&&targetAgent){targetX=targetAgent.x+(agent.x<targetAgent.x?-58:58);if(Math.abs(agent.x-targetAgent.x)>95){mode="move";text="I am approaching "+targetAgent.definition.name+" for a friendly challenge.";}else{mode="challenge";goal.phaseTime+=dt;text="I am testing my confidence with "+targetAgent.definition.name+".";done=goal.phaseTime>2.1;}}
else if(goal.type==="respond"){
const event=agent.brain.worldModel?.lastNoticed;
if(goal.targetId&&targetAgent){targetX=targetAgent.x+(agent.x<targetAgent.x?-54:54);}
else targetX=goal.targetX??agent.x;
if(Math.abs(agent.x-targetX)>58){mode="move";text="I am moving closer to understand what happened.";}
else{mode="observe";goal.phaseTime+=dt;text=event?.meaning||goal.reason;done=goal.phaseTime>2.6;}
}
else if(goal.type==="explore"){targetX=goal.targetX;if(Math.abs(agent.x-targetX)>45){mode="move";text="I am exploring a new part of the world.";}else{mode="inspect";goal.phaseTime+=dt;text="I have reached somewhere new. I am taking a closer look.";done=goal.phaseTime>2.2;}}
else done=goal.elapsed>4;
if((goal.type==="socialize"||goal.type==="challenge")&&!targetAgent)done=true;
if((goal.type==="investigate"||goal.type==="create")&&!landmark)done=true;
return{mode,targetX,text,done,success:done&&goal.elapsed>.8,targetAgent,landmark};}
}
