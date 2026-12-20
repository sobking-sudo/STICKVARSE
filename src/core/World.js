export class World{
constructor(){this.width=2200;this.height=620;this.groundY=515;this.time=0;this.agents=[];this.events=[];this.landmarks=[
{id:"old-tree",name:"The Old Tree",kind:"nature",x:360,y:455},
{id:"workbench",name:"Inventor's Bench",kind:"technology",x:820,y:455},
{id:"quiet-garden",name:"Quiet Garden",kind:"calm",x:1200,y:455},
{id:"blue-portal",name:"The Blue Portal",kind:"mystery",x:1580,y:455},
{id:"star-crystal",name:"Star Crystal",kind:"energy",x:1940,y:455}];this.emit("world","The world has awakened. Six independent minds are online.");}
update(dt){this.time+=dt;}
emit(kind,message,actorId=null){this.events.unshift({kind,message,actorId,time:this.time});this.events.length=Math.min(this.events.length,40);}
getLandmark(id){return this.landmarks.find(item=>item.id===id)||null;}
randomExplorePoint(agent){const direction=Math.random()<.5?-1:1;return Math.max(90,Math.min(this.width-90,agent.x+direction*(230+Math.random()*360)));}
getGroupCenter(){return this.agents.length?this.agents.reduce((sum,agent)=>sum+agent.x,0)/this.agents.length:this.width/2;}
}
