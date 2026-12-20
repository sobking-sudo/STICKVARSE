const BLOCKS = {
  grass: { front:"#6f9846", top:"#a7cb68", side:"#476c35", detail:"#d5e89a" },
  dirt: { front:"#91613f", top:"#b98051", side:"#63412d", detail:"#c18a5d" },
  wood: { front:"#8a5b35", top:"#bd8953", side:"#583a26", detail:"#d2a16c" },
  planks: { front:"#ba874c", top:"#e2b978", side:"#80582f", detail:"#f0d39a" },
  leaves: { front:"#43834e", top:"#78b86b", side:"#2d5e3b", detail:"#a5d98a" },
  stone: { front:"#7b8793", top:"#aeb9c4", side:"#53606d", detail:"#d1d8df" },
  brick: { front:"#a65d54", top:"#cf8170", side:"#70413c", detail:"#e5a49a" },
  glass: { front:"#5d9fba", top:"#b2e4f4", side:"#3d718b", detail:"#ecfbff" },
  gold: { front:"#c79635", top:"#f4d66d", side:"#825b22", detail:"#fff0a6" },
  diamond: { front:"#35bdb8", top:"#a5fff2", side:"#227b83", detail:"#e2fffc" },
  red: { front:"#cf4e55", top:"#f08a8e", side:"#85323a", detail:"#ffc0b7" },
  blue: { front:"#477acb", top:"#80a9f1", side:"#2b4d84", detail:"#c3d7ff" },
  yellow: { front:"#d4ad36", top:"#ffe57a", side:"#856d25", detail:"#fff5ba" },
  purple: { front:"#8e69c5", top:"#c3a3f0", side:"#59417e", detail:"#e6d8ff" },
  white: { front:"#cbd5dc", top:"#ffffff", side:"#8796a2", detail:"#ffffff" },
  obsidian: { front:"#39334f", top:"#786b91", side:"#211d33", detail:"#b8a4e8" }
};

const keyOf = (x,y) => x + "," + y;
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

function addLine(list, x1, y1, x2, y2, type) {
  const dx = Math.sign(x2-x1), dy = Math.sign(y2-y1);
  let x=x1,y=y1;
  for (;;) {
    list.push({x,y,type});
    if (x===x2 && y===y2) break;
    x+=dx; y+=dy;
  }
}

export class DesktopBuildWorld {
  constructor(root) {
    this.root=root;
    this.tile=27;
    this.width=1;
    this.height=1;
    this.floorY=1;
    this.columns=1;
    this.blocks=new Map();
    this.buildHistory=[];
    this.buildReservations=new Map();
    this.revision=0;
    this.creativeUnlocked=false;
    this.carrierId=null;
    this.unlockedAt=0;
    this.storageKey="stickverse.desktop-builds.v4";
    this.load();
    if(this.creativeUnlocked) document.querySelector("#minecraftArtifact")?.classList.add("minecraft-picked-up");
  }

  load() {
    try {
      const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");
      if (!saved || saved.version!==4) return;
      if (Array.isArray(saved.blocks)) this.blocks=new Map(saved.blocks);
      if (Array.isArray(saved.buildHistory)) this.buildHistory=saved.buildHistory.slice(-30);
      this.creativeUnlocked=!!saved.creativeUnlocked;
      this.carrierId=saved.carrierId||null;
      this.revision=this.blocks.size;
    } catch(error) {
      this.blocks=new Map();
      this.buildHistory=[];
      this.creativeUnlocked=false;
      this.carrierId=null;
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey,JSON.stringify({
        version:4,
        blocks:Array.from(this.blocks.entries()),
        buildHistory:this.buildHistory.slice(-30),
        creativeUnlocked:this.creativeUnlocked,
        carrierId:this.carrierId
      }));
    } catch(error) {
      // The current session remains fully playable without persistent storage.
    }
  }

  configure(width,height,floorY) {
    this.width=Math.max(1,width);
    this.height=Math.max(1,height);
    this.floorY=floorY;
    // Fit more independent desktop creations on wide screens without making blocks tiny.
    this.tile=clamp(Math.round(this.width/68),18,27);
    this.columns=Math.max(1,Math.floor((this.width-20)/this.tile));
  }

  getMinecraftIconBounds() {
    const icon=document.querySelector("#minecraftArtifact");
    if(!icon || this.creativeUnlocked) return null;
    const rootRect=this.root.getBoundingClientRect();
    const rect=icon.getBoundingClientRect();
    return {
      left:rect.left-rootRect.left,
      right:rect.right-rootRect.left,
      top:rect.top-rootRect.top,
      bottom:rect.bottom-rootRect.top,
      centerX:(rect.left+rect.right)*0.5-rootRect.left,
      centerY:(rect.top+rect.bottom)*0.5-rootRect.top
    };
  }

  activateCreative(agentId,time=0) {
    if(this.creativeUnlocked) return false;
    this.creativeUnlocked=true;
    this.carrierId=agentId;
    this.unlockedAt=time;
    const icon=document.querySelector("#minecraftArtifact");
    if(icon) icon.classList.add("minecraft-picked-up");
    this.save();
    return true;
  }


  recordBuild(owner,structure,time=0) {
    const entry={owner,structure,time:Number(time.toFixed(1)),id:owner+"-"+this.buildHistory.length+"-"+Math.round(time*10)};
    this.buildHistory.push(entry);
    this.buildHistory=this.buildHistory.slice(-30);
    this.save();
    return entry;
  }

  gridCenterX(x) { return 12 + (x+0.5)*this.tile; }
  gridCenterY(y) { return this.floorY - (y+0.5)*this.tile; }
  screenToGridX(x) { return Math.floor((x-12)/this.tile); }
  hasBlock(x,y) { return this.blocks.has(keyOf(x,y)); }
  getBlock(x,y) { return this.blocks.get(keyOf(x,y))||null; }

  blueprintFor(agent,variation=0) {
    const id=agent.id;
    const cells=[];
    const put=(x,y,type)=>cells.push({x,y,type});

    if(variation>0) {
      if(id==="second-coming") {
        for(let x=0;x<9;x++) put(x,0,"planks");
        for(const x of [0,1,7,8]) { put(x,1,"wood"); put(x,2,"wood"); }
        for(let x=2;x<7;x++) put(x,1,"glass");
        for(let x=1;x<8;x++) put(x,3,"planks");
        put(4,4,"gold");
        return {name:"SKY BRIDGE",cells};
      }
      if(id==="blue") {
        for(let y=0;y<4;y++) put(3,y,"wood");
        for(let x=0;x<7;x++) put(x,4,"leaves");
        for(let x=1;x<6;x++) put(x,5,"leaves");
        put(2,3,"planks"); put(4,3,"planks");
        return {name:"TALL TREE",cells};
      }
      if(id==="green") {
        for(let x=0;x<7;x++) put(x,0,"planks");
        for(let y=1;y<5;y++) { put(0,y,"wood"); put(6,y,"wood"); }
        put(1,4,"glass"); put(5,4,"glass");
        put(3,1,"gold"); put(3,2,"diamond"); put(3,3,"gold");
        return {name:"LIGHTHOUSE",cells};
      }
      if(id==="yellow") {
        const colors=["red","yellow","green","blue","purple"];
        for(let x=0;x<5;x++) for(let y=0;y<3+(x%2);y++) put(x,y,colors[x]);
        for(let x=0;x<5;x++) put(x,4,"white");
        return {name:"COLOUR TOWER",cells};
      }
      if(id==="red") {
        for(let x=0;x<8;x++) put(x,0,x%2?"red":"brick");
        for(let x=0;x<8;x+=2) { put(x,1,"brick"); put(x,2,"red"); }
        put(3,1,"gold"); put(4,1,"gold");
        return {name:"RED ARCH",cells};
      }
      if(id==="purple") {
        for(let x=0;x<6;x++) put(x,0,"purple");
        for(let y=1;y<6;y++) put(5,y,y%2?"diamond":"purple");
        for(let x=1;x<5;x++) put(x,5,x%2?"purple":"gold");
        return {name:"CRYSTAL PATH",cells};
      }
      if(id==="king-orange") {
        for(let x=0;x<8;x++) { put(x,0,"obsidian"); if(x===0||x===7) for(let y=1;y<5;y++) put(x,y,"gold"); }
        for(let x=1;x<7;x++) put(x,4,"diamond");
        return {name:"ROYAL GATE",cells};
      }
    }
    if(id==="second-coming") {
      for(let x=0;x<7;x++) {
        put(x,0,"planks");
        if(x===0||x===6) { put(x,1,"wood"); put(x,2,"wood"); put(x,3,"wood"); }
      }
      put(1,1,"glass"); put(5,1,"glass");
      put(2,1,"wood"); put(3,1,"wood"); put(4,1,"wood");
      for(let x=0;x<7;x++) put(x,4,"planks");
      for(const [x,y] of [[0,5],[1,6],[2,7],[3,7],[4,7],[5,6],[6,5]]) put(x,y,"planks");
      put(5,7,"brick"); put(5,8,"brick");
      return {name:"FIRST HOUSE",cells};
    }

    if(id==="blue") {
      // Blue makes a treehouse: trunk, canopy, broad walkways.
      for(let y=0;y<5;y++) put(3,y,"wood");
      for(let x=0;x<=6;x++) put(x,3,"planks");
      for(const [x,y] of [[1,4],[2,4],[3,4],[4,4],[5,4],[2,5],[3,5],[4,5],[3,6]]) put(x,y,"leaves");
      put(2,2,"glass"); put(4,2,"glass");
      return {name:"TREEHOUSE",cells};
    }
    if(id==="green") {
      // Green creates a windmill with a tall stem and four broad sails.
      for(let y=0;y<5;y++) put(3,y,y<2?"planks":"wood");
      put(2,5,"wood"); put(3,5,"gold"); put(4,5,"wood");
      addLine(cells,3,5,0,8,"planks");
      addLine(cells,3,5,6,8,"planks");
      addLine(cells,3,5,0,2,"planks");
      addLine(cells,3,5,6,2,"planks");
      return {name:"WINDMILL",cells};
    }
    if(id==="yellow") {
      // Yellow builds a colourful arch and a small geometric light sculpture.
      const colours=["red","yellow","green","blue","purple","red","yellow"];
      for(let i=0;i<7;i++) {
        const h=[2,3,4,5,4,3,2][i];
        for(let y=0;y<h;y++) put(i,y,colours[i]);
      }
      put(2,1,"white"); put(3,1,"white"); put(4,1,"white");
      return {name:"RAINBOW GATE",cells};
    }
    if(id==="red") {
      // Red favours a bold, fortified structure.
      for(let x=0;x<7;x++) {
        for(let y=0;y<3;y++) {
          if((x===2||x===3||x===4)&&y===0) continue;
          put(x,y,y===2?"obsidian":"brick");
        }
      }
      for(const x of [0,2,4,6]) { put(x,3,"stone"); put(x,4,"obsidian"); }
      put(3,3,"gold"); put(3,4,"gold");
      return {name:"FORTRESS",cells};
    }
    if(id==="purple") {
      // Purple makes an abstract spiral sculpture.
      for(let i=0;i<7;i++) put(i,0,"purple");
      for(let y=1;y<5;y++) put(6,y,y%2?"diamond":"purple");
      for(let x=2;x<6;x++) put(x,4,x%2?"purple":"diamond");
      put(2,1,"gold"); put(3,2,"gold"); put(4,3,"gold");
      return {name:"SPIRAL SCULPTURE",cells};
    }
    if(id==="king-orange") {
      for(let x=0;x<7;x++) {
        put(x,0,x===0||x===6?"gold":"planks");
        if(x===0||x===6) for(let y=1;y<5;y++) put(x,y,"obsidian");
      }
      for(let x=1;x<6;x++) { put(x,4,"gold"); put(x,5,"gold"); }
      put(2,1,"glass"); put(4,1,"glass"); put(3,2,"diamond");
      return {name:"CITADEL",cells};
    }

    // A welcoming wooden house for the first explorer.
    for(let x=0;x<6;x++) {
      put(x,0,"planks");
      put(x,3,"brick");
      if(x===0||x===5) { put(x,1,"wood"); put(x,2,"wood"); }
    }
    put(1,1,"glass"); put(4,1,"glass");
    put(2,1,"wood"); put(3,1,"wood"); put(2,2,"wood"); put(3,2,"wood");
    return {name:"WOODEN HOUSE",cells};
  }

  isReserved(x,y,owner=null) {
    const key=keyOf(x,y);
    for(const [reservedOwner,cells] of this.buildReservations) {
      if(reservedOwner!==owner&&cells.has(key)) return true;
    }
    return false;
  }

  reserveBuild(owner,anchor,blueprint) {
    const cells=new Set(blueprint.map(cell=>keyOf(anchor+cell.x,cell.y)));
    this.buildReservations.set(owner,cells);
  }

  releaseBuild(owner) {
    this.buildReservations.delete(owner);
  }

  pathIsBlocked(actor,targetX) {
    if(!actor) return false;
    const minX=Math.min(actor.x,targetX)-actor.width*0.5;
    const maxX=Math.max(actor.x,targetX)+actor.width*0.5;
    const bodyTop=actor.y-actor.height;
    const bodyBottom=actor.y-3;
    return this.getSolids().some(solid=>
      solid.right>minX&&solid.left<maxX&&
      bodyBottom>solid.top+0.5&&bodyTop<solid.bottom-0.5
    );
  }

  findAnchor(centerX,blueprint,owner=null,actor=null) {
    const width=Math.max(...blueprint.map(c=>c.x))+1;
    const preferred=clamp(this.screenToGridX(centerX)-Math.floor(width/2),0,this.columns-width);
    const offsets=[0,-3,3,-6,6,-9,9,-12,12,-16,16,-20,20,-24,24,-28,28];
    const fitsAt=anchor=>{
      const clearBlocks=blueprint.every(cell=>
        !this.hasBlock(anchor+cell.x,cell.y)&&
        !this.isReserved(anchor+cell.x,cell.y,owner)
      );
      if(!clearBlocks||!actor) return clearBlocks;
      const leftX=12+anchor*this.tile-22;
      const rightX=12+(anchor+width)*this.tile+22;
      const leftAccessible=leftX>=25&&!this.pathIsBlocked(actor,leftX);
      const rightAccessible=rightX<=this.width-25&&!this.pathIsBlocked(actor,rightX);
      return leftAccessible||rightAccessible;
    };
    for(const offset of offsets) {
      const anchor=clamp(preferred+offset,0,Math.max(0,this.columns-width));
      if(fitsAt(anchor)) return anchor;
    }
    for(let anchor=0;anchor<=this.columns-width;anchor++) {
      if(fitsAt(anchor)) return anchor;
    }
    return null;
  }

  place(x,y,type,owner) {
    if(!BLOCKS[type]||x<0||x>=this.columns||y<0||y>22||this.hasBlock(x,y)) return false;
    this.blocks.set(keyOf(x,y),{x,y,type,owner});
    this.revision++;
    if(this.revision%3===0) this.save();
    return true;
  }

  remove(x,y) {
    const key=keyOf(x,y);
    if(!this.blocks.has(key)) return null;
    const block=this.blocks.get(key);
    this.blocks.delete(key);
    this.revision++;
    this.save();
    return block;
  }

  getPlatforms() {
    const byRow=new Map();
    for(const block of this.blocks.values()) {
      if(this.hasBlock(block.x,block.y+1)) continue;
      if(!byRow.has(block.y)) byRow.set(block.y,[]);
      byRow.get(block.y).push(block.x);
    }
    const result=[];
    for(const [y,columns] of byRow) {
      columns.sort((a,b)=>a-b);
      let start=columns[0],prev=start;
      for(let i=1;i<columns.length;i++) {
        const x=columns[i];
        if(x>prev+1) {
          result.push(this.platformFor(y,start,prev));
          start=x;
        }
        prev=x;
      }
      if(start!==undefined) result.push(this.platformFor(y,start,prev));
    }
    return result;
  }

  platformFor(y,start,end) {
    return {
      id:"desktop-build-"+y+"-"+start,
      left:12+start*this.tile,
      right:12+(end+1)*this.tile,
      y:this.floorY-(y+1)*this.tile
    };
  }

  getSolids() {
    return Array.from(this.blocks.values(),block=>({
      left:12+block.x*this.tile,
      right:12+(block.x+1)*this.tile,
      top:this.floorY-(block.y+1)*this.tile,
      bottom:this.floorY-block.y*this.tile
    }));
  }

  drawBlock(ctx,screenX,screenY,type,size=this.tile) {
    const palette=BLOCKS[type]||BLOCKS.planks;
    const half=size*0.5, depth=Math.max(4,size*0.24);
    const left=screenX-half, right=screenX+half;
    const top=screenY-half, bottom=screenY+half;

    ctx.save();
    ctx.shadowColor="rgba(0,0,0,0.27)";
    ctx.shadowBlur=4;
    ctx.shadowOffsetY=2;

    // Front, right side, then top: a crisp, dimensional Minecraft-style cube.
    ctx.fillStyle=palette.front;
    ctx.fillRect(left,top+depth,size,size-depth);
    ctx.shadowColor="transparent";
    ctx.fillStyle=palette.side;
    ctx.beginPath();
    ctx.moveTo(right,top+depth);
    ctx.lineTo(right+depth,top);
    ctx.lineTo(right+depth,bottom-depth);
    ctx.lineTo(right,bottom);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle=palette.top;
    ctx.beginPath();
    ctx.moveTo(left,top+depth);
    ctx.lineTo(left+depth,top);
    ctx.lineTo(right+depth,top);
    ctx.lineTo(right,top+depth);
    ctx.closePath();
    ctx.fill();

    // Per-block material details make the blocks read clearly at desktop scale.
    ctx.strokeStyle="rgba(18,26,33,0.35)";
    ctx.lineWidth=1;
    ctx.strokeRect(left+0.5,top+depth+0.5,size-1,size-depth-1);

    if(type==="planks"||type==="wood") {
      ctx.strokeStyle="rgba(45,28,16,0.35)";
      for(let y=1;y<4;y++) {
        const py=top+depth+y*(size-depth)/4;
        ctx.beginPath(); ctx.moveTo(left+2,py); ctx.lineTo(right-2,py); ctx.stroke();
      }
      if(type==="wood") {
        ctx.fillStyle="rgba(35,23,14,0.35)";
        ctx.beginPath(); ctx.ellipse(screenX,screenY,3,5,0,0,Math.PI*2); ctx.fill();
      }
    } else if(type==="brick") {
      ctx.strokeStyle="rgba(68,32,30,0.48)";
      ctx.beginPath(); ctx.moveTo(left,screenY); ctx.lineTo(right,screenY); ctx.moveTo(screenX,top+depth); ctx.lineTo(screenX,screenY); ctx.stroke();
    } else if(type==="glass") {
      ctx.strokeStyle="rgba(236,252,255,0.85)";
      ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(left+4,top+depth+4); ctx.lineTo(left+size*0.42,top+depth+4); ctx.stroke();
    } else if(type==="grass"||type==="leaves") {
      ctx.fillStyle=palette.detail;
      ctx.fillRect(left+4,top+depth+4,3,3);
      ctx.fillRect(left+size-8,top+depth+size*0.55,2,3);
      ctx.fillRect(left+size*0.55,top+depth+size*0.72,3,2);
    } else {
      ctx.fillStyle=palette.detail;
      ctx.globalAlpha=0.45;
      ctx.fillRect(left+4,top+depth+5,3,3);
      ctx.fillRect(left+size-8,top+depth+size*0.6,2,2);
      ctx.globalAlpha=1;
    }

    ctx.strokeStyle="rgba(255,255,255,0.35)";
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(left+1,top+depth+1);
    ctx.lineTo(left+depth+1,top+1);
    ctx.lineTo(right+depth-1,top+1);
    ctx.stroke();
    ctx.restore();
  }

  render(ctx) {
    const sorted=Array.from(this.blocks.values()).sort((a,b)=>b.y-a.y||a.x-b.x);
    for(const block of sorted) {
      this.drawBlock(ctx,12+(block.x+0.5)*this.tile,
        this.floorY-(block.y+0.5)*this.tile,block.type);
    }
  }
}
