export class Controls{
constructor(canvas,world,agents,renderer,onSelect){this.canvas=canvas;this.world=world;this.agents=agents;this.renderer=renderer;this.onSelect=onSelect;this.selected=agents[0]||null;canvas.addEventListener("pointerdown",event=>this.handlePointer(event));}
handlePointer(event){const point=this.renderer.toWorld(event.clientX,event.clientY);const clicked=this.agents.map(agent=>({agent,distance:Math.hypot(agent.x-point.x,agent.y-point.y)})).filter(item=>item.distance<42).sort((a,b)=>a.distance-b.distance)[0];if(clicked){this.selected=clicked.agent;this.onSelect(clicked.agent);return;}if(this.selected){this.selected.brain.issueUserCommand(point.x,this.world.time);this.world.emit("instruction","You gave "+this.selected.definition.name+" a temporary destination.",this.selected.id);}}
setSelected(agent){this.selected=agent;this.onSelect(agent);}
}
