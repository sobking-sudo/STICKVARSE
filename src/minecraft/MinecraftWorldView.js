const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const PALETTE={
 grass:["#527f37","#91bd58","#395b2c"],dirt:["#805033","#b47a4d","#593820"],stone:["#69747e","#aeb8bf","#48515a"],
 wood:["#80502d","#c28a4d","#54351f"],leaves:["#28613a","#65a64e","#1d482d"],sand:["#a88d55","#e2ca87","#79633d"],
 water:["#1d6e9c","#63c5e5","#174d78"],brick:["#88483f","#ce7965","#62342f"],planks:["#986238","#d7a66a","#704629"],
 gold:["#a87920","#f0ca55","#684b18"],glass:["#5599a5","#b9f1ef","#39727f"],obsidian:["#28243e","#665b87","#171525"],
 snow:["#9caebd","#eff8ff","#718493"],crystal:["#587ab5","#b8e4ff","#344d80"]
};
const COLORS=["#f04444","#3989ff","#43c77a","#f2c84b","#a875e8","#ff8c43","#f0a3c2"];
const NAMES=["Red","Blue","Green","Yellow","Purple","Orange","Pink"];
export class MinecraftWorldView{
 constructor(root,agents,storyWorld){
  this.root=root;this.agents=agents;this.storyWorld=storyWorld;this.canvas=root.querySelector("canvas");this.ctx=this.canvas.getContext("2d");
  this.mode="explore";this.selected="grass";this.tileW=42;this.tileH=22;this.cols=48;this.rows=34;
  this.camera={x:23.5,y:16.5,zoom:1};this.blocks=new Map();this.terrain=[];this.heights=[];this.decor=[];
  this.pointer={x:-1,y:-1,active:false};this.clock=0;this.lastFrame=0;this.cinematic=null;
  this.player={x:23,y:16,tx:23,ty:16,walk:0,face:1};this.actors=[];this.generate();this.spawnActors();
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(root);
  this.canvas.addEventListener("pointermove",e=>this.onPointerMove(e));this.canvas.addEventListener("pointerleave",()=>this.pointer.active=false);
  this.canvas.addEventListener("click",e=>this.handleClick(e));this.keyHandler=e=>this.handleKey(e);window.addEventListener("keydown",this.keyHandler);
  root.querySelectorAll("[data-mc-mode]").forEach(b=>b.addEventListener("click",()=>{this.mode=b.dataset.mcMode;if(this.mode==="cinematic")this.startCinematic();this.updateToolbar();}));
  root.querySelectorAll("[data-mc-block]").forEach(b=>b.addEventListener("click",()=>{this.selected=b.dataset.mcBlock;this.updateToolbar();}));
  this.updateToolbar();this.resize();this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
 }
 key(x,y){return x+","+y}
 inside(x,y){return x>=0&&y>=0&&x<this.cols&&y<this.rows}
 hash(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
 generate(){
  for(let y=0;y<this.rows;y++){this.terrain[y]=[];this.heights[y]=[];for(let x=0;x<this.cols;x++){
   const n=Math.sin(x*.31)*.8+Math.cos(y*.27)*.7+Math.sin((x+y)*.19)*.55+Math.cos((x-y)*.12)*.35,edge=Math.min(x,y,this.cols-1-x,this.rows-1-y);
   const type=edge<2?"water":n>1.15?"stone":n<-.65?"sand":"grass";this.terrain[y][x]=type;this.heights[y][x]=type==="water"?0:Math.max(1,Math.round(2+n*.65));
   if(type==="grass"&&this.hash(x,y)>.955&&x>3&&y>3)this.decor.push({x,y,kind:"tree",scale:.8+this.hash(y,x)*.5});
   if(type==="stone"&&this.hash(x+8,y+4)>.988)this.decor.push({x,y,kind:"crystal",scale:.7+this.hash(x,y+3)*.6});
  }}
  for(let x=0;x<this.cols;x++){this.terrain[0][x]="water";this.terrain[this.rows-1][x]="water";}
  for(let y=0;y<this.rows;y++){this.terrain[y][0]="water";this.terrain[y][this.cols-1]="water";}
  for(let y=12;y<22;y++)for(let x=18;x<30;x++){this.terrain[y][x]="grass";this.heights[y][x]=2;}
 }
 spawnActors(){
  this.actors=this.agents.map((agent,i)=>({agent,id:agent.id,name:agent.definition.name||NAMES[i],color:agent.definition.color||COLORS[i],
   x:20+(i%4)*2.1,y:15+Math.floor(i/4)*2.2,tx:20+(i%4)*2.1,ty:15+Math.floor(i/4)*2.2,
   face:1,walk:0,mode:"observe",goal:"scout",thought:"Looking around",think:1+i*.23,action:0,builds:0,seed:i+1,stuck:0}));
 }
 resize(){const r=this.canvas.getBoundingClientRect();this.dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.round(r.width*this.dpr));this.canvas.height=Math.max(1,Math.round(r.height*this.dpr));this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);this.viewW=r.width;this.viewH=r.height;}
 project(x,y,z=0){const w=this.tileW*this.camera.zoom,h=this.tileH*this.camera.zoom;return{x:(x-y)*w*.5+this.viewW*.5-(this.camera.x-this.camera.y)*w*.5,y:(x+y)*h*.5+this.viewH*.43-(this.camera.x+this.camera.y)*h*.5-z*h};}
 unproject(px,py){const w=this.tileW*this.camera.zoom,h=this.tileH*this.camera.zoom,dx=(px-this.viewW*.5)/(w*.5)+(this.camera.x-this.camera.y),dy=(py-this.viewH*.43)/(h*.5)+(this.camera.x+this.camera.y);return{x:Math.floor((dx+dy)*.5),y:Math.floor((dy-dx)*.5)};}
 polygon(points,fill,stroke){const c=this.ctx;c.beginPath();c.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}}
 drawCube(x,y,type,z=1){
  const c=this.ctx,p=this.project(x,y,z),w=this.tileW*this.camera.zoom*.5,h=this.tileH*this.camera.zoom*.5,co=PALETTE[type]||PALETTE.grass,d=z*this.tileH*this.camera.zoom;
  this.polygon([{x:p.x-w,y:p.y},{x:p.x,y:p.y+h},{x:p.x,y:p.y+h+d},{x:p.x-w,y:p.y+d}],co[2],"rgba(12,20,20,.18)");
  this.polygon([{x:p.x+w,y:p.y},{x:p.x,y:p.y+h},{x:p.x,y:p.y+h+d},{x:p.x+w,y:p.y+d}],co[0],"rgba(12,20,20,.18)");
  this.polygon([{x:p.x,y:p.y-h},{x:p.x+w,y:p.y},{x:p.x,y:p.y+h},{x:p.x-w,y:p.y}],co[1],"rgba(15,28,30,.28)");
  if(type==="grass"){c.fillStyle="#c7e58b";c.fillRect(p.x-8*this.camera.zoom,p.y-2,3*this.camera.zoom,2*this.camera.zoom);}
 }
 drawTree(x,y,scale=1){
  const p=this.project(x,y,(this.heights[y][x]||1)+.1),s=this.camera.zoom*scale,c=this.ctx;c.save();c.translate(p.x,p.y);
  c.fillStyle="#4a3224";c.fillRect(-4*s,-45*s,8*s,48*s);c.fillStyle="#245537";c.beginPath();c.arc(0,-54*s,20*s,0,Math.PI*2);c.fill();
  c.fillStyle="#397d43";c.beginPath();c.arc(-11*s,-61*s,14*s,0,Math.PI*2);c.arc(12*s,-63*s,15*s,0,Math.PI*2);c.arc(0,-76*s,12*s,0,Math.PI*2);c.fill();
  c.fillStyle="#85c96c";c.beginPath();c.arc(-5*s,-72*s,5*s,0,Math.PI*2);c.fill();c.restore();
 }
 drawCrystal(x,y,scale=1){
  const p=this.project(x,y,(this.heights[y][x]||1)+.2),c=this.ctx,s=this.camera.zoom*scale;c.save();c.translate(p.x,p.y);c.shadowColor="#8bdcff";c.shadowBlur=14*s;c.fillStyle="#8bdcff";
  c.beginPath();c.moveTo(0,-35*s);c.lineTo(9*s,-12*s);c.lineTo(3*s,0);c.lineTo(-8*s,-9*s);c.closePath();c.fill();c.fillStyle="#d9f7ff";c.beginPath();c.moveTo(0,-35*s);c.lineTo(0,-9*s);c.lineTo(-8*s,-9*s);c.closePath();c.fill();c.restore();
 }
 drawWater(x,y){const p=this.project(x,y),w=this.tileW*this.camera.zoom*.5,h=this.tileH*this.camera.zoom*.5,c=this.ctx,wave=Math.sin(this.clock*1.6+x*.7+y*.4)*1.5*this.camera.zoom;
  this.polygon([{x:p.x,y:p.y-h+wave},{x:p.x+w,y:p.y+wave},{x:p.x,y:p.y+h+wave},{x:p.x-w,y:p.y+wave}],"#287da5","rgba(175,235,255,.18)");
  c.strokeStyle="rgba(180,237,255,.23)";c.beginPath();c.moveTo(p.x-w*.45,p.y+wave);c.lineTo(p.x-w*.1,p.y+wave);c.stroke();}
 drawTerrain(){
  for(let sum=0;sum<this.cols+this.rows;sum++)for(let y=Math.max(0,sum-this.cols+1);y<=Math.min(this.rows-1,sum);y++){
   const x=sum-y;if(!this.inside(x,y))continue;const type=this.terrain[y][x],z=this.heights[y][x];if(type==="water")this.drawWater(x,y);else this.drawCube(x,y,type,z);
   const block=this.blocks.get(this.key(x,y));if(block)this.drawCube(x,y,block,1);
  }
  for(const d of this.decor){if(d.kind==="tree")this.drawTree(d.x,d.y,d.scale);else this.drawCrystal(d.x,d.y,d.scale);}
  for(const [key,type] of this.blocks)if(type==="tree"){const [x,y]=key.split(",").map(Number);this.drawTree(x,y,1.1);}
 }
 drawSky(){
  const c=this.ctx,g=c.createLinearGradient(0,0,0,this.viewH);g.addColorStop(0,"#6cb5df");g.addColorStop(.55,"#b5dce9");g.addColorStop(1,"#e3e5d1");c.fillStyle=g;c.fillRect(0,0,this.viewW,this.viewH);
  const sun=c.createRadialGradient(this.viewW*.78,this.viewH*.13,2,this.viewW*.78,this.viewH*.13,90);sun.addColorStop(0,"rgba(255,248,205,.9)");sun.addColorStop(1,"rgba(255,248,205,0)");c.fillStyle=sun;c.fillRect(this.viewW*.78-90,this.viewH*.13-90,180,180);
  for(let i=0;i<5;i++){const x=((i*239-this.clock*5)%(this.viewW+220)+this.viewW+220)%(this.viewW+220)-100,y=35+(i%3)*36;c.fillStyle="rgba(255,255,255,.35)";c.beginPath();c.ellipse(x,y,34,8,0,0,Math.PI*2);c.ellipse(x+20,y-4,22,10,0,0,Math.PI*2);c.ellipse(x-19,y-2,18,8,0,0,Math.PI*2);c.fill();}
 }
 drawActor(a,selected=false){
  const gx=clamp(Math.round(a.y),0,this.rows-1),gy=clamp(Math.round(a.x),0,this.cols-1),z=this.heights[gx]?.[gy]||1,p=this.project(a.x,a.y,z+.15),c=this.ctx,t=a.walk,step=Math.sin(t*8),bob=Math.abs(step)*2.4*this.camera.zoom,s=this.camera.zoom;
  c.save();c.translate(p.x,p.y-bob);c.scale(a.face||1,1);c.fillStyle="rgba(15,28,30,.25)";c.beginPath();c.ellipse(0,1*s,10*s,3*s,0,0,Math.PI*2);c.fill();
  if(selected){c.strokeStyle="rgba(255,255,255,.8)";c.setLineDash([3,3]);c.lineWidth=1.5;c.beginPath();c.ellipse(0,-21*s,15*s,29*s,0,0,Math.PI*2);c.stroke();c.setLineDash([]);}
  const line=(x1,y1,x2,y2,width=3)=>{c.lineWidth=width*s;c.lineCap="round";c.beginPath();c.moveTo(x1*s,y1*s);c.lineTo(x2*s,y2*s);c.stroke();};
  c.strokeStyle=a.color;c.lineJoin="round";const hy=-36,sy=-24,hip=-8,sw=step*5*(Math.abs(a.tx-a.x)+Math.abs(a.ty-a.y)>.2?1:0);
  c.lineWidth=3.1*s;c.beginPath();c.arc(0,hy*s,5.5*s,0,Math.PI*2);c.stroke();c.lineWidth=3.2*s;c.beginPath();c.moveTo(0,(hy+6)*s);c.quadraticCurveTo(-.5*s,-20*s,0,hip*s);c.stroke();
  line(0,sy,-7-sw*.5,-13,2.7);line(-7-sw*.5,-13,-9-sw,-7,2.2);line(0,sy,7+sw*.5,-13,2.7);line(7+sw*.5,-13,9+sw,-7,2.2);
  line(0,hip,-4-step*4,-1,2.8);line(-4-step*4,-1,-5-step*7,7,2.5);line(0,hip,4+step*4,-1,2.8);line(4+step*4,-1,5+step*7,7,2.5);
  if(a.mode==="build"){c.fillStyle="#e9c47b";c.fillRect(12*s,-18*s,5*s,5*s);}if(a.mode==="think"||a.mode==="observe"){c.fillStyle="#fff";c.beginPath();c.arc(10*s,-47*s,1.2*s,0,Math.PI*2);c.arc(14*s,-52*s,.8*s,0,Math.PI*2);c.fill();}
  if(a.mode==="celebrate"){line(0,sy,-7,-34,2.7);line(0,sy,7,-34,2.7);}c.restore();
  c.textAlign="center";c.font="bold "+Math.max(8,9*s)+"px Segoe UI";c.fillStyle="rgba(20,38,48,.75)";c.fillText(a.name,p.x+1,p.y-53*s+1);c.fillStyle="#fff";c.fillText(a.name,p.x,p.y-53*s);
 }
 drawPortal(){
  const p=this.project(43,17,1.5),c=this.ctx,pulse=1+Math.sin(this.clock*3)*.06;
  c.save();c.translate(p.x,p.y-23*this.camera.zoom);c.scale(pulse,1);
  c.shadowColor="#75d9ff";c.shadowBlur=28;c.strokeStyle="#b6f1ff";c.lineWidth=5*this.camera.zoom;
  c.beginPath();c.ellipse(0,0,17*this.camera.zoom,31*this.camera.zoom,0,0,Math.PI*2);c.stroke();
  c.shadowBlur=0;const g=c.createRadialGradient(0,0,2,0,0,28*this.camera.zoom);g.addColorStop(0,"rgba(125,215,255,.52)");g.addColorStop(1,"rgba(65,105,230,0)");
  c.fillStyle=g;c.beginPath();c.ellipse(0,0,15*this.camera.zoom,28*this.camera.zoom,0,0,Math.PI*2);c.fill();c.restore();
 }
 drawPlayer(){this.drawActor({x:this.player.x,y:this.player.y,face:this.player.face,walk:this.player.walk,color:"#ffcf69",mode:"idle",tx:this.player.tx,ty:this.player.ty,name:"YOU"},false);}
 startCinematic(){
  this.cinematic={time:0,bridgeBuilt:0,caption:"A strange light appears beyond the coast.",finished:false};
  this.camera.zoom=1.08;this.camera.x=34;this.camera.y=17;
  this.actors.forEach((a,i)=>{a.goal="story";a.mode="observe";a.think=999;a.tx=22+i*.3;a.ty=16+(i%3);});
  this.emit("A cinematic story sequence began: the explorers discovered a mysterious portal.");
 }
 updateCinematic(dt){
  const s=this.cinematic;if(!s)return;s.time+=dt;const t=s.time;
  if(t<3){s.caption="Something is glowing across the water...";this.camera.x=lerp(this.camera.x,35,.025);this.camera.y=lerp(this.camera.y,17,.025);}
  else if(t<7){
   s.caption="Red approaches first. Blue follows, carefully watching.";
   const red=this.actors[0],blue=this.actors[1];if(red){red.tx=40;red.ty=17;red.mode="walk";}if(blue){blue.tx=39;blue.ty=19;blue.mode="walk";}
  }else if(t<11){
   s.caption="The team builds a bridge so nobody is left behind.";
   this.actors.slice(2,5).forEach((a,i)=>{a.tx=34+i; a.ty=17+(i%2);a.mode="build";});
   if(s.bridgeBuilt<7){const x=36+s.bridgeBuilt;this.blocks.set(this.key(x,17),"planks");s.bridgeBuilt++;}
  }else if(t<15){
   s.caption="One by one, the others gather at the portal.";
   this.actors.forEach((a,i)=>{a.tx=40-(i%3);a.ty=17+(i%3)-1;a.mode="walk";});
   this.camera.x=lerp(this.camera.x,40,.035);this.camera.y=lerp(this.camera.y,17,.035);
  }else if(t<19){
   s.caption="The portal opens. Their next adventure begins.";
   this.actors.forEach(a=>{a.mode="celebrate";a.tx=a.x;a.ty=a.y;});
  }else{
   s.caption="SCENE COMPLETE";s.finished=true;this.mode="explore";this.updateToolbar();
   if(t>21){this.cinematic=null;return;}
  }
  for(const a of this.actors){const dx=a.tx-a.x,dy=a.ty-a.y,d=Math.hypot(dx,dy);if(d>.12){const step=Math.min(d,2.1*dt);a.x+=dx/d*step;a.y+=dy/d*step;a.face=dx>=0?1:-1;a.walk+=dt*9;}}
 }
 drawCinematicCaption(){
  if(!this.cinematic)return;const c=this.ctx,w=Math.min(this.viewW-36,560),x=(this.viewW-w)/2,y=this.viewH-58;
  c.fillStyle="rgba(5,14,25,.76)";c.fillRect(x,y,w,40);c.fillStyle="#d9efff";c.font="600 12px Segoe UI";c.textAlign="center";c.fillText(this.cinematic.caption,this.viewW/2,y+25);c.textAlign="left";
 }
 emit(message){try{this.storyWorld?.emit("minecraft",message);}catch{}}
 onPointerMove(e){const r=this.canvas.getBoundingClientRect();this.pointer.x=e.clientX-r.left;this.pointer.y=e.clientY-r.top;this.pointer.active=true;}
 handleClick(e){
  const r=this.canvas.getBoundingClientRect(),t=this.unproject(e.clientX-r.left,e.clientY-r.top),{x,y}=t;if(!this.inside(x,y)||this.terrain[y][x]==="water")return;
  if(this.mode==="explore"){this.player.tx=x;this.player.ty=y;this.emit("The player marked a destination in the block world.");}
  else if(this.mode==="place"){if(!this.blocks.has(this.key(x,y)))this.blocks.set(this.key(x,y),this.selected);}
  else if(this.mode==="break"){if(this.blocks.has(this.key(x,y)))this.blocks.delete(this.key(x,y));else this.terrain[y][x]="dirt";}
 }
 handleKey(e){
  if(!this.root.closest(".window")||this.root.closest(".window").hidden)return;const m={w:[0,-1],ArrowUp:[0,-1],s:[0,1],ArrowDown:[0,1],a:[-1,0],ArrowLeft:[-1,0],d:[1,0],ArrowRight:[1,0]}[e.key];if(!m)return;
  e.preventDefault();this.player.tx=clamp(Math.round(this.player.x)+m[0],1,this.cols-2);this.player.ty=clamp(Math.round(this.player.y)+m[1],1,this.rows-2);
 }
 chooseGoal(a){
  a.seed=(a.seed*9301+49297)%233280;const roll=a.seed/233280,trait=a.agent.definition.traits||{};
  if(roll<.25+(trait.curiosity||0)*.15){a.goal="scout";a.thought="I want to discover what is beyond that ridge.";a.tx=clamp(a.x+(roll>.12?7:-7),3,this.cols-4);a.ty=clamp(a.y+(a.seed%2?5:-5),3,this.rows-4);}
  else if(roll<.55){a.goal="gather";a.thought="We need materials before we build.";const d=this.decor.find(v=>v.kind==="tree"&&Math.abs(v.x-a.x)+Math.abs(v.y-a.y)>2);a.tx=d?d.x:clamp(a.x+4,3,this.cols-4);a.ty=d?d.y:clamp(a.y+2,3,this.rows-4);}
  else if(roll<.82){a.goal="build";a.thought="This place could use a shelter.";a.tx=clamp(Math.round(a.x+(a.seed%5)-2),4,this.cols-5);a.ty=clamp(Math.round(a.y+((a.seed*3)%5)-2),4,this.rows-5);}
  else{a.goal="meet";a.thought="I should check what the others are doing.";const other=this.actors.find(v=>v!==a);a.tx=other?other.x:24;a.ty=other?other.y:16;}
  a.mode="think";a.think=2.2+(a.seed%100)/40;
 }
 updateActors(dt){
  for(const a of this.actors){
   a.think-=dt;if(a.think<=0){if(a.goal==="build"&&a.builds<2){a.mode="build";a.think=1.2;}else this.chooseGoal(a);}
   const dx=a.tx-a.x,dy=a.ty-a.y,dist=Math.hypot(dx,dy);
   if(dist>.35){const speed=1.15+(a.agent.definition.traits?.independence||.5)*.8;a.x+=dx/dist*speed*dt;a.y+=dy/dist*speed*dt;a.face=dx>=0?1:-1;a.walk+=dt*8;a.mode=a.goal==="build"?"build":"walk";}
   else if(a.goal==="build"&&a.builds<2&&a.mode==="build"){
    const bx=clamp(Math.round(a.x),2,this.cols-3),by=clamp(Math.round(a.y),2,this.rows-3),type=a.builds===0?"wood":"planks";
    this.blocks.set(this.key(bx,by),type);a.builds++;a.mode="celebrate";a.think=2.5;this.emit(a.name+" placed a "+type+" block as part of a shelter.");
   }else if(a.goal!=="build"){a.mode="observe";a.think=1.5+this.hash(Math.round(a.x),Math.round(a.y))*2;}
   a.x=clamp(a.x,2,this.cols-3);a.y=clamp(a.y,2,this.rows-3);
  }
 }
 updatePlayer(dt){
  const p=this.player,dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy);if(d>.06){const step=Math.min(d,3.8*dt);p.x+=dx/d*step;p.y+=dy/d*step;p.face=dx>=0?1:-1;p.walk+=dt*10;}else{p.x=p.tx;p.y=p.ty;}
  if(!this.cinematic){this.camera.x=lerp(this.camera.x,p.x,.018);this.camera.y=lerp(this.camera.y,p.y,.018);}
 }
 render(){
  const c=this.ctx;c.clearRect(0,0,this.viewW,this.viewH);this.drawSky();this.drawTerrain();
  if(this.cinematic)this.drawPortal();for(const a of this.actors)this.drawActor(a,a.agent.id===this.agents[0]?.id);this.drawPlayer();this.drawCinematicCaption();
  if(this.pointer.active){const t=this.unproject(this.pointer.x,this.pointer.y);if(this.inside(t.x,t.y)){const p=this.project(t.x,t.y,(this.heights[t.y][t.x]||0)+.1),w=this.tileW*this.camera.zoom*.5,h=this.tileH*this.camera.zoom*.5;c.beginPath();c.moveTo(p.x,p.y-h);c.lineTo(p.x+w,p.y);c.lineTo(p.x,p.y+h);c.lineTo(p.x-w,p.y);c.closePath();c.strokeStyle="#fff";c.lineWidth=2;c.stroke();}}
  const g=c.createLinearGradient(0,0,0,this.viewH);g.addColorStop(0,"rgba(12,35,55,.10)");g.addColorStop(1,"rgba(12,35,55,.02)");c.fillStyle=g;c.fillRect(0,0,this.viewW,this.viewH);
  c.fillStyle="rgba(17,35,47,.65)";c.fillRect(12,12,160,25);c.fillStyle="#eaf7ff";c.font="bold 10px Segoe UI";c.fillText("STICKVERSE · OVERWORLD",22,28);
  c.fillStyle="rgba(17,35,47,.58)";c.fillRect(this.viewW-142,12,130,25);c.fillStyle="#eaf7ff";c.textAlign="right";c.fillText("LIVE MINDS  "+this.actors.length,this.viewW-22,28);c.textAlign="left";
 }
 updateToolbar(){this.root.querySelectorAll("[data-mc-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mcMode===this.mode));this.root.querySelectorAll("[data-mc-block]").forEach(b=>b.classList.toggle("active",b.dataset.mcBlock===this.selected));}
 frame(t){if(!this.root.isConnected)return;const dt=this.lastFrame?Math.min((t-this.lastFrame)/1000,.05):0;this.lastFrame=t;this.clock+=dt;if(this.cinematic)this.updateCinematic(dt);else this.updateActors(dt);this.updatePlayer(dt);this.render();requestAnimationFrame(this.frame);}
}