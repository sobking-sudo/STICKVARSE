const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const PALETTE={
 grass:["#6eaa45","#8dca59","#477b35"],dirt:["#96613e","#b77b4d","#65402c"],
 stone:["#7d8791","#aeb8c2","#535e68"],wood:["#98643b","#c18b55","#624127"],
 leaves:["#3d884b","#75bb63","#285b37"],sand:["#c7ad70","#ead28e","#8d7549"],
 water:["#287eb5","#61c3e8","#18547f"],brick:["#a75d50","#d58a75","#713e37"],
 planks:["#b98248","#e2b777","#80572f"],gold:["#c99b37","#f4d66d","#87601e"]
};
export class MinecraftWorldView{
  constructor(root,agents,storyWorld){
    this.root=root;this.agents=agents;this.storyWorld=storyWorld;
    this.canvas=root.querySelector("canvas");this.ctx=this.canvas.getContext("2d");
    this.mode="explore";this.selected="grass";this.tileW=42;this.tileH=22;
    this.cols=24;this.rows=18;this.camera={x:0,y:0};this.blocks=new Map();
    this.terrain=[];this.player={x:11,y:9,walk:0,face:1};this.lastTime=0;
    this.generate();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(root);
    this.canvas.addEventListener("click",e=>this.handleClick(e));
    this.keyHandler=e=>this.handleKey(e);window.addEventListener("keydown",this.keyHandler);
    root.querySelectorAll("[data-mc-mode]").forEach(b=>b.addEventListener("click",()=>{
      this.mode=b.dataset.mcMode;this.updateToolbar();
    }));
    root.querySelectorAll("[data-mc-block]").forEach(b=>b.addEventListener("click",()=>{
      this.selected=b.dataset.mcBlock;this.updateToolbar();
    }));
    this.updateToolbar();this.resize();this.frame=this.frame.bind(this);requestAnimationFrame(this.frame);
  }
  generate(){
    for(let y=0;y<this.rows;y++){this.terrain[y]=[];for(let x=0;x<this.cols;x++){
      const wave=Math.sin(x*.55)*1.15+Math.cos(y*.48)*.9+Math.sin((x+y)*.31)*.65;
      let type=(x<2||y<2||x>this.cols-3||y>this.rows-3)?"water":wave>1.05?"stone":wave<-.65?"sand":"grass";
      this.terrain[y][x]=type;
      if(type==="grass"&&((x*17+y*13)%37===0)&&x>3&&y>3)this.blocks.set(this.key(x,y),"tree");
    }}
    for(let x=0;x<this.cols;x++){this.terrain[0][x]="water";this.terrain[this.rows-1][x]="water";}
  }
  key(x,y){return x+","+y}
  resize(){const r=this.canvas.getBoundingClientRect();this.dpr=Math.min(devicePixelRatio||1,2);this.canvas.width=Math.max(1,Math.round(r.width*this.dpr));this.canvas.height=Math.max(1,Math.round(r.height*this.dpr));this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);this.viewW=r.width;this.viewH=r.height;}
  project(x,y,z=0){return{x:(x-y)*this.tileW*.5+this.viewW*.5,y:(x+y)*this.tileH*.5+65-z*this.tileH};}
  unproject(px,py){const dx=(px-this.viewW*.5)/(this.tileW*.5),dy=(py-65)/(this.tileH*.5);return{x:Math.floor((dx+dy)*.5),y:Math.floor((dy-dx)*.5)};}
  polygon(points,fill,stroke){const c=this.ctx;c.beginPath();c.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
  drawCube(x,y,type,height=1){
    const c=this.ctx,p=this.project(x,y),w=this.tileW*.5,h=this.tileH*.5,colors=PALETTE[type]||PALETTE.grass;
    const top=[{x:p.x,y:p.y-h},{x:p.x+w,y:p.y},{x:p.x,y:p.y+h},{x:p.x-w,y:p.y}];
    this.polygon([{x:p.x-w,y:p.y},{x:p.x,y:p.y+h},{x:p.x,y:p.y+h+height*this.tileH},{x:p.x-w,y:p.y+height*this.tileH}],colors[2],"rgba(0,0,0,.2)");
    this.polygon([{x:p.x+w,y:p.y},{x:p.x,y:p.y+h},{x:p.x,y:p.y+h+height*this.tileH},{x:p.x+w,y:p.y+height*this.tileH}],colors[0],"rgba(0,0,0,.2)");
    this.polygon(top,colors[1],"rgba(20,35,25,.35)");
    if(type==="grass"){c.fillStyle="#b8e77a";c.fillRect(p.x-5,p.y-2,3,2);c.fillRect(p.x+8,p.y+1,2,2);}
    if(type==="stone"){c.fillStyle="#d2d9df";c.fillRect(p.x-9,p.y-2,4,2);}
  }
  drawTree(x,y){const p=this.project(x,y);this.drawCube(x,y,"wood",2);const c=this.ctx;c.fillStyle="#28623a";c.beginPath();c.arc(p.x,p.y-54,19,0,Math.PI*2);c.fill();c.fillStyle="#4c9b4f";c.beginPath();c.arc(p.x-8,p.y-62,14,0,Math.PI*2);c.arc(p.x+10,p.y-60,13,0,Math.PI*2);c.fill();c.fillStyle="#8bce69";c.fillRect(p.x-6,p.y-69,5,3);}
  drawPlayer(){const p=this.project(this.player.x,this.player.y,.1),c=this.ctx,t=this.player.walk;const bob=Math.abs(Math.sin(t*9))*2;c.save();c.translate(p.x,p.y-13-bob);c.strokeStyle="#f2a44d";c.lineWidth=3;c.lineCap="round";c.beginPath();c.arc(0,-16,6,0,Math.PI*2);c.moveTo(0,-10);c.lineTo(0,5);c.moveTo(0,-5);c.lineTo(-6+Math.sin(t*9)*3,-1);c.moveTo(0,-5);c.lineTo(6-Math.sin(t*9)*3,-1);c.moveTo(0,5);c.lineTo(-4-Math.sin(t*9)*3,12);c.moveTo(0,5);c.lineTo(4+Math.sin(t*9)*3,12);c.stroke();c.restore();}
  render(){
    const c=this.ctx;c.clearRect(0,0,this.viewW,this.viewH);
    const sky=c.createLinearGradient(0,0,0,this.viewH);sky.addColorStop(0,"#83c9ef");sky.addColorStop(.68,"#c9e6ed");sky.addColorStop(1,"#d9e8d4");c.fillStyle=sky;c.fillRect(0,0,this.viewW,this.viewH);
    const sun=c.createRadialGradient(this.viewW*.78,45,3,this.viewW*.78,45,65);sun.addColorStop(0,"#fff6c5");sun.addColorStop(1,"rgba(255,246,197,0)");c.fillStyle=sun;c.fillRect(this.viewW*.78-65,-20,130,130);
    for(let sum=0;sum<this.cols+this.rows;sum++)for(let y=0;y<this.rows;y++){const x=sum-y;if(x<0||x>=this.cols)continue;const type=this.terrain[y][x];this.drawCube(x,y,type);if(this.blocks.get(this.key(x,y))==="tree")this.drawTree(x,y);}
    this.drawPlayer();
    const tile=this.unproject(this.pointerX||-999,this.pointerY||-999);
    if(tile.x>=0&&tile.x<this.cols&&tile.y>=0&&tile.y<this.rows){const p=this.project(tile.x,tile.y),w=this.tileW*.5,h=this.tileH*.5;c.beginPath();c.moveTo(p.x,p.y-h);c.lineTo(p.x+w,p.y);c.lineTo(p.x,p.y+h);c.lineTo(p.x-w,p.y);c.closePath();c.strokeStyle="#fff";c.lineWidth=2;c.stroke();}
  }
  handleClick(e){const r=this.canvas.getBoundingClientRect(),tile=this.unproject(e.clientX-r.left,e.clientY-r.top),{x,y}=tile;if(x<0||x>=this.cols||y<0||y>=this.rows)return;
    if(this.mode==="explore"){this.player.face=x>=this.player.x?1:-1;this.player.x=x;this.player.y=y;this.storyWorld.emit("minecraft","The Second Coming explored a new Minecraft tile.");}
    else if(this.mode==="place"){if(this.terrain[y][x]!=="water"&&!this.blocks.has(this.key(x,y)))this.blocks.set(this.key(x,y),this.selected);}
    else if(this.mode==="break"){if(this.blocks.has(this.key(x,y)))this.blocks.delete(this.key(x,y));else if(this.terrain[y][x]!=="water")this.terrain[y][x]="dirt";}
    this.render();
  }
  handleKey(e){if(!this.root.closest(".window")||this.root.closest(".window").hidden)return;const moves={w:[0,-1],ArrowUp:[0,-1],s:[0,1],ArrowDown:[0,1],a:[-1,0],ArrowLeft:[-1,0],d:[1,0],ArrowRight:[1,0]};const m=moves[e.key];if(!m)return;e.preventDefault();this.player.x=clamp(this.player.x+m[0],1,this.cols-2);this.player.y=clamp(this.player.y+m[1],1,this.rows-2);this.player.walk+=.4;this.player.face=m[0]||this.player.face;this.render();}
  updateToolbar(){this.root.querySelectorAll("[data-mc-mode]").forEach(b=>b.classList.toggle("active",b.dataset.mcMode===this.mode));this.root.querySelectorAll("[data-mc-block]").forEach(b=>b.classList.toggle("active",b.dataset.mcBlock===this.selected));}
  frame(t){if(!this.root.isConnected)return;this.render();requestAnimationFrame(this.frame);}
}
