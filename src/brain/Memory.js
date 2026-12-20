export class Memory{
constructor(){this.episodes=[];this.seenAgents=new Set();this.seenLandmarks=new Set();this.visitedLandmarks=new Set();this.facts=new Map();this.limit=120;}
remember(type,detail,time=0){this.episodes.unshift({type,detail,time});if(this.episodes.length>this.limit)this.episodes.length=this.limit;}
markAgentSeen(id,name,time){if(this.seenAgents.has(id))return false;this.seenAgents.add(id);this.remember("discovery","Met "+name+" for the first time",time);return true;}
markLandmarkSeen(item,time){if(this.seenLandmarks.has(item.id))return false;this.seenLandmarks.add(item.id);this.remember("discovery","Discovered "+item.name,time);this.facts.set("landmark:"+item.id,item.kind);return true;}
markVisited(id,time){this.visitedLandmarks.add(id);this.facts.set("visited:"+id,time);}
hasVisited(id){return this.visitedLandmarks.has(id);}
hasSeen(id){return this.seenLandmarks.has(id);}
recentlyRepeated(type,now,windowSeconds=14){return this.episodes.some(entry=>entry.type===type&&now-entry.time<windowSeconds);}
count(type){return this.episodes.filter(entry=>entry.type===type).length;}
recall(limit=6){return this.episodes.slice(0,limit);}
}
