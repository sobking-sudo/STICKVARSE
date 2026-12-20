import { DesktopPhysics } from "./DesktopPhysics.js";
import { DesktopBuildWorld } from "../world/DesktopBuildWorld.js";
import { DesktopCreativeMind } from "../ai/DesktopCreativeMind.js";

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export class DesktopCharacters {
  constructor(root) {
    this.root=root;
    this.canvas=document.createElement("canvas");
    this.canvas.id="desktopActors";
    Object.assign(this.canvas.style,{
      position:"absolute",
      inset:"0",
      width:"100%",
      height:"100%",
      pointerEvents:"none",
      zIndex:"31"
    });
    root.appendChild(this.canvas);
    this.ctx=this.canvas.getContext("2d");
    this.physics=new DesktopPhysics(root);
    this.buildWorld=new DesktopBuildWorld(root);
    this.states=new Map();
    this.clock=0;
    this.spawnIndex=0;
    this.nextSpawnAt=0.65;
    this.width=1;
    this.height=1;
    this.dpr=1;
    this.layout=null;
    this.blockTypes=["grass","wood","planks","stone","brick","leaves","glass","gold"];
    this.selectedBlockType="grass";
    this.mouseTool="select";
    this.pointer={
      x:0,y:0,visible:false,down:false,button:0,pressed:false,released:false,
      clickSerial:0,actionSerial:0,action:"",actionX:0,actionY:0,
      lastX:0,lastY:0,lastAt:0,speed:0,idleTime:999,clickPulse:0,grabbedId:null,
      grabOffsetX:0,grabOffsetY:0,velocityX:0,velocityY:0
    };
    this.lastStoryWorld=null;

    this.observer=new ResizeObserver(()=>this.resize());
    this.observer.observe(root);
    this.resize();
    root.addEventListener("pointermove",event=>this.handlePointerMove(event));
    root.addEventListener("pointerdown",event=>this.handlePointer(event));
    root.addEventListener("pointerup",event=>this.handlePointerUp(event));
    root.addEventListener("pointerleave",()=>{if(!this.pointer.grabbedId)this.pointer.visible=false;});
    root.addEventListener("contextmenu",event=>event.preventDefault());
  }

  resize() {
    const rect=this.root.getBoundingClientRect();
    this.width=Math.max(1,rect.width);
    this.height=Math.max(1,rect.height);
    this.dpr=Math.min(window.devicePixelRatio||1,2);
    this.canvas.width=Math.round(this.width*this.dpr);
    this.canvas.height=Math.round(this.height*this.dpr);
    this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
  }

  localRect(element) {
    const rootRect=this.root.getBoundingClientRect();
    const rect=element.getBoundingClientRect();
    return {
      left:rect.left-rootRect.left,
      right:rect.right-rootRect.left,
      top:rect.top-rootRect.top,
      bottom:rect.bottom-rootRect.top,
      width:rect.width,
      height:rect.height,
      centerX:(rect.left+rect.right)*0.5-rootRect.left
    };
  }

  collectLayout() {
    const stageElement=document.querySelector("#stage");
    const stage=stageElement?this.localRect(stageElement):null;
    const appWindowElement=document.querySelector('[data-window="stickverse"]');
    const appWindow=appWindowElement?this.localRect(appWindowElement):null;
    const platforms=[];

    if(stage&&stage.width>30&&stage.height>30) {
      platforms.push({
        id:"stage-floor",
        left:stage.left+4,
        right:stage.right-4,
        y:stage.top+stage.height*0.83
      });
    }

    document.querySelectorAll(".dashboard .panel").forEach((panel,index)=>{
      const rect=this.localRect(panel);
      if(rect.width>65&&rect.height>20&&rect.top<this.height-38&&rect.bottom>0) {
        platforms.push({
          id:"panel-"+index,
          left:rect.left+3,
          right:rect.right-3,
          y:rect.top
        });
      }
    });

    document.querySelectorAll(".window:not([hidden]) .window-titlebar").forEach((bar,index)=>{
      const rect=this.localRect(bar);
      if(rect.width>90&&rect.height>10&&rect.top<this.height-40&&rect.bottom>0) {
        platforms.push({
          id:"titlebar-"+index,
          left:rect.left+4,
          right:rect.right-4,
          y:rect.bottom
        });
      }
    });

    document.querySelectorAll(".desktop-icon").forEach((icon,index)=>{
      // Minecraft is a pickup object, not a platform characters can stand on.
      if(icon.id==="minecraftArtifact") return;
      const rect=this.localRect(icon);
      if(rect.width>30&&rect.bottom>0&&rect.top<this.height-46) {
        platforms.push({
          id:"icon-"+index,
          left:rect.left+3,
          right:rect.right-3,
          y:rect.bottom-2
        });
      }
    });

    const taskbar=document.querySelector(".taskbar");
    const taskbarRect=taskbar?this.localRect(taskbar):null;
    const floorY=taskbarRect?taskbarRect.top:this.height-46;
    platforms.push({id:"desktop-floor",left:0,right:this.width,y:floorY});

    return {stage,appWindow,platforms,floorY};
  }

  spawn(agents) {
    if(!this.layout?.stage) return;
    const choices=agents.filter(agent=>!agent.desktopRoaming);
    if(!choices.length) return;

    const agent=choices[0];
    const side=this.spawnIndex%2===0?-1:1;
    const x=side<0?this.layout.stage.left+18:this.layout.stage.right-18;
    const y=this.layout.stage.top+this.layout.stage.height*0.83;

    agent.desktopRoaming=true;
    if(!agent.desktopMind) new DesktopCreativeMind(agent);

    this.states.set(agent.id,{
      id:agent.id,
      name:agent.definition.name,
      x,y,vx:side*18,vy:0,
      width:17,height:57,
      grounded:true,
      platformId:"stage-floor",
      moveDir:side,
      maxSpeed:138+(agent.definition.traits.independence||0.5)*40,
      jumpPower:525+(agent.definition.traits.assertiveness||0.5)*35,
      jumpRequested:false,
      jumpCooldown:0,
      targetX:x,
      age:0,
      animationTime:Math.random()*4,
      facing:side,
      gesture:"walk",
      gestureTime:0,
      landPulse:0,
      dust:0,
      label:"ESCAPING",
      reactionTimer:0,
      reactionGesture:"dodge",
      combatFlash:0,
      sparLockedUntil:0,
      carryingCube:this.buildWorld.creativeUnlocked&&this.buildWorld.carrierId===agent.id,
      hasCreativePower:this.buildWorld.creativeUnlocked,
      buildTarget:null,
      buildPulse:null,
      emotionGestureCooldown:1.2
    });

    this.spawnIndex++;
    this.nextSpawnAt=this.clock+(this.spawnIndex<agents.length?1.9:999999);
  }

  update(dt,agents,storyWorld) {
    if(!agents||!agents.length) return;
    this.clock+=dt;
    this.layout=this.collectLayout();
    this.buildWorld.configure(this.width,this.height,this.layout.floorY);
    this.buildWorld.mouse=this.pointer;
    this.lastStoryWorld=storyWorld;
    this.pointer.clickPulse=Math.max(0,this.pointer.clickPulse-dt*2.4);
    this.pointer.idleTime+=dt;
    this.pointer.speed*=Math.exp(-5*dt);

    for(const agent of agents) {
      if(!agent.desktopMind) new DesktopCreativeMind(agent);
    }

    if(this.clock>=this.nextSpawnAt&&this.states.size<agents.length) this.spawn(agents);

    const actorStates=Array.from(this.states.values());
    for(const state of actorStates) {
      const agent=agents.find(item=>item.id===state.id);
      if(!agent) {
        this.states.delete(state.id);
        continue;
      }

      state.age+=dt;
      state.animationTime+=dt;
      state.gestureTime=Math.max(0,(state.gestureTime||0)-dt);
      state.landPulse=Math.max(0,(state.landPulse||0)-dt*3.8);
      state.dust=Math.max(0,(state.dust||0)-dt*2.7);
      state.combatFlash=Math.max(0,(state.combatFlash||0)-dt);

      if(state.buildPulse) {
        state.buildPulse.time=Math.max(0,state.buildPulse.time-dt);
        if(state.buildPulse.time<=0) state.buildPulse=null;
      }

      agent.desktopMind.update(
        agent,state,actorStates,this.buildWorld,this.layout,dt,storyWorld
      );

      state.emotionGestureCooldown=Math.max(0,(state.emotionGestureCooldown||0)-dt);
      const emotion=agent.brain?.emotions;
      const protectedGestures=["build","break","lift","celebrate","wave","inspect","mouse","surprised","guard","windup","strike","dodge","stagger","recover","think"];
      if(state.gestureTime<=0&&state.emotionGestureCooldown<=0&&state.grounded&&
        !protectedGestures.includes(state.gesture)&&emotion) {
        if(emotion.surprise>.78) {
          state.gesture="surprised";state.gestureTime=.52;state.label="WHAT WAS THAT?";
          state.emotionGestureCooldown=3.2;
        } else if(emotion.fear>.68) {
          state.gesture="guard";state.gestureTime=.72;state.label="STAY ALERT";
          state.emotionGestureCooldown=3.6;
        } else if(emotion.joy>.82&&Math.random()<.3) {
          state.gesture="celebrate";state.gestureTime=.62;state.label="I LOVE THIS!";
          state.emotionGestureCooldown=4.2;
        } else if(emotion.curiosity>.84&&Math.random()<.24) {
          state.gesture="think";state.gestureTime=.8;state.label="LET ME THINK...";
          state.emotionGestureCooldown=3.4;
        }
      }

      if(state.moveDir) state.facing=Math.sign(state.moveDir);

      // Keep the body pose alive when it is not controlled by a named action.
      if(state.gestureTime<=0&&state.grounded&&
        !["build","break","lift","celebrate","wave","inspect","mouse","surprised","guard","windup","strike","dodge","stagger","recover"].includes(state.gesture)) {
        state.gesture=Math.abs(state.vx)>18?"walk":"idle";
      }
    }

    const platforms=[...this.layout.platforms,...this.buildWorld.getPlatforms()];
    this.physics.update(actorStates,platforms,dt,this.buildWorld.getSolids());

    for(const state of actorStates) {
      if(state.grounded&&state.gesture==="fall") state.gesture="land";
      if(state.gesture==="land"&&state.gestureTime<=0) {
        state.gesture=Math.abs(state.vx)>18?"walk":"idle";
      }
    }

    this.pointer.pressed=false;
    this.pointer.released=false;
  }

  pointerPosition(event) {
    const rect=this.root.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  }

  updatePointer(event) {
    const point=this.pointerPosition(event);
    const pointer=this.pointer;
    const at=Number.isFinite(event.timeStamp)?event.timeStamp:0;
    const elapsed=pointer.lastAt?Math.max(0.001,(at-pointer.lastAt)/1000):1/60;
    pointer.velocityX=(point.x-pointer.lastX)/elapsed;
    pointer.velocityY=(point.y-pointer.lastY)/elapsed;
    pointer.speed=Math.hypot(pointer.velocityX,pointer.velocityY);
    pointer.lastX=point.x;
    pointer.lastY=point.y;
    pointer.lastAt=at;
    pointer.x=point.x;
    pointer.y=point.y;
    pointer.visible=true;
    pointer.idleTime=0;

    if(pointer.grabbedId) {
      const state=this.states.get(pointer.grabbedId);
      if(state) {
        state.x=clamp(point.x+pointer.grabOffsetX,9,this.width-9);
        state.y=clamp(point.y+pointer.grabOffsetY,90,this.layout?.floorY||this.height-46);
        state.vx=clamp(pointer.velocityX,-540,540);
        state.vy=clamp(pointer.velocityY,-420,420);
        state.grounded=false;
        state.platformId=null;
        state.gesture="surprised";
        state.label="THE MOUSE IS MOVING ME!";
      }
    }
    return point;
  }

  blockPaletteLayout() {
    const width=426;
    return {x:Math.max(10,this.width-width-12),y:10,width,height:112,slotSize:36,gap:5};
  }

  paletteHit(x,y) {
    const rect=this.blockPaletteLayout();
    if(!this.buildWorld.creativeUnlocked||y<rect.y+68||y>rect.y+108||x<rect.x+8) return -1;
    const step=rect.slotSize+rect.gap;
    const index=Math.floor((x-rect.x-8)/step);
    return index>=0&&index<this.blockTypes.length&&
      x<=rect.x+8+index*step+rect.slotSize?index:-1;
  }

  toolHit(x,y) {
    const rect=this.blockPaletteLayout();
    if(!this.buildWorld.creativeUnlocked||y<rect.y+33||y>rect.y+61) return null;
    const buttons=[
      {mode:"select",left:rect.x+8,width:88},
      {mode:"break",left:rect.x+102,width:88},
      {mode:"place",left:rect.x+196,width:88},
      {mode:"clear",left:rect.x+290,width:126}
    ];
    return buttons.find(button=>x>=button.left&&x<=button.left+button.width)?.mode||null;
  }

  setMouseAction(action,x,y) {
    this.pointer.action=action;
    this.pointer.actionSerial++;
    this.pointer.actionX=x;
    this.pointer.actionY=y;
    this.pointer.idleTime=0;
    this.pointer.clickPulse=1;
  }

  handlePointerMove(event) {
    this.updatePointer(event);
  }

  handlePointer(event) {
    // Minecraft has its own explicit tools; desktop clicks must not leak into this window.
    if(event.target?.closest?.('[data-window="minecraft"]')) return;
    const point=this.updatePointer(event);
    const pointer=this.pointer;
    pointer.down=true;
    pointer.pressed=true;
    pointer.button=event.button;
    pointer.clickSerial++;
    pointer.clickPulse=1;

    const artifact=event.target?.closest?.("#minecraftArtifact");
    if(artifact) {
      if(this.buildWorld.activateCreative("second-coming",this.clock)) {
        const state=this.states.get("second-coming");
        const agent=this.lastStoryWorld?.agents?.find(item=>item.id==="second-coming");
        if(state) {
          state.carryingCube=true;
          state.hasCreativePower=true;
          state.gesture="lift";
          state.gestureTime=1;
          state.label="CREATIVE MODE!";
        }
        if(agent?.desktopMind) {
          agent.desktopMind.remember("discovery","The mouse picked up the Minecraft icon and showed me Creative Mode.",this.clock);
          agent.desktopMind.goal={type:"pickup",elapsed:0,duration:0.8};
        }
        this.lastStoryWorld?.emit("creative","The mouse picked up Minecraft. Creative Mode is unlocked!","second-coming");
      }
      this.setMouseAction("picked up Minecraft",point.x,point.y);
      return;
    }

    const selectedTool=this.toolHit(point.x,point.y);
    if(selectedTool==="clear") {
      const count=this.buildWorld.blocks.size;
      if(count&&window.confirm("Clear all "+count+" blocks from the desktop?")) {
        const removed=this.buildWorld.clearAll();
        this.lastStoryWorld?.emit("mouse","The human cleared all "+removed+" desktop blocks.","mouse");
        for(const state of this.states.values()) {
          state.buildTarget=null;
          state.breakTarget=null;
          if(state.gesture==="build"||state.gesture==="break") {
            state.gesture="idle";
            state.gestureTime=0;
          }
        }
        this.setMouseAction("cleared "+removed+" blocks",point.x,point.y);
      }
      return;
    }
    if(selectedTool) {
      this.mouseTool=selectedTool;
      this.setMouseAction("selected "+selectedTool+" tool",point.x,point.y);
      return;
    }

    const paletteIndex=this.paletteHit(point.x,point.y);
    if(paletteIndex>=0) {
      this.selectedBlockType=this.blockTypes[paletteIndex];
      this.setMouseAction("selected "+this.selectedBlockType,point.x,point.y);
      return;
    }

    if(event.target?.closest?.("button,input,textarea,select,.window-titlebar,.window-controls,.start-menu,.taskbar")) return;

    for(const state of this.states.values()) {
      if(Math.abs(state.x-point.x)<19&&point.y>state.y-62&&point.y<state.y+5) {
        pointer.grabbedId=state.id;
        pointer.grabOffsetX=state.x-point.x;
        pointer.grabOffsetY=state.y-point.y;
        state.draggedByMouse=true;
        state.vx=0;state.vy=0;
        state.grounded=false;state.platformId=null;
        state.gesture="surprised";
        state.label="THE MOUSE PICKED ME UP!";
        this.setMouseAction("picked up "+state.name,point.x,point.y);
        try { this.root.setPointerCapture(event.pointerId); } catch(error) {}
        return;
      }
    }

    // Destructive or creative block actions are only enabled by an explicit tool choice.
    if(this.buildWorld.creativeUnlocked&&event.button===0) {
      const block=this.buildWorld.blockAtScreen(point.x,point.y);
      if(this.mouseTool==="break") {
        if(block) {
          const removed=this.buildWorld.remove(block.x,block.y);
          if(removed) {
            this.buildWorld.recordBreak("mouse",removed,"selected break tool",this.clock);
            this.setMouseAction("broke a "+removed.type+" block",point.x,point.y);
            this.lastStoryWorld?.emit("mouse","The mouse deliberately broke a "+removed.type+" block.","mouse");
          }
        }
        return;
      }

      if(this.mouseTool==="place") {
        if(this.buildWorld.placeAtScreen(point.x,point.y,this.selectedBlockType,"mouse")) {
          this.setMouseAction("placed a "+this.selectedBlockType+" block",point.x,point.y);
          this.lastStoryWorld?.emit("mouse","The mouse deliberately placed a "+this.selectedBlockType+" block.","mouse");
        }
        return;
      }
    }

    // Right-click never places or breaks blocks; selection mode remains safe.
    if(event.button!==0) return;

    for(const state of this.states.values()) {
      if(Math.abs(state.x-point.x)<26&&Math.abs((state.y-28)-point.y)<42) {
        state.vy=-260;
        state.grounded=false;
        state.platformId=null;
        state.gesture="surprised";
        state.gestureTime=0.4;
        state.label="HEY!";
        return;
      }
    }
  }

  handlePointerUp(event) {
    const point=this.updatePointer(event);
    const pointer=this.pointer;
    pointer.down=false;
    pointer.released=true;
    if(pointer.grabbedId) {
      const state=this.states.get(pointer.grabbedId);
      if(state) {
        state.draggedByMouse=false;
        state.grounded=false;
        state.platformId=null;
        state.vx=clamp(pointer.velocityX*0.48,-360,360);
        state.vy=clamp(pointer.velocityY*0.3,-260,260);
        state.gesture="fall";
        state.label="DROPPED BY THE MOUSE";
        this.setMouseAction("dropped "+state.name,point.x,point.y);
      }
      pointer.grabbedId=null;
    }
  }

  drawSegment(ctx,a,b,width) {
    ctx.lineWidth=width;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.stroke();
  }

  drawCharacter(ctx,agent,state) {
    const speed=Math.abs(state.vx);
    const moving=state.grounded&&speed>16;
    const gaitRate=7+Math.min(5,speed*0.035);
    const phase=state.animationTime*gaitRate;
    const gait= moving ? Math.sin(phase) : 0;
    const stride=moving?gait*Math.min(13,4+speed*0.052):0;
    const breath=Math.sin(state.animationTime*2.35)*0.7;
    const idle=Math.sin(state.animationTime*2.1)*1.1+breath;
    const airborne=!state.grounded;
    const jumping=airborne&&state.vy<-30;
    const falling=airborne&&state.vy>=-30;
    const king=agent.id==="king-orange";
    const color=agent.definition.color;
    const lineWidth=king?4.8:3.8;
    const gesture=state.gesture||"idle";
    const firstPoseFrame=state._poseTime==null;
    const poseDelta=firstPoseFrame?0:clamp(state.animationTime-state._poseTime,0,0.08);
    state._poseTime=state.animationTime;
    const poseBlend=firstPoseFrame?1:1-Math.exp(-poseDelta*18);
    state._posePoints||={};
    const blendPosePoint=(key,target)=>{
      const previous=state._posePoints[key];
      const point=!previous?{x:target.x,y:target.y}:{
        x:previous.x+(target.x-previous.x)*poseBlend,
        y:previous.y+(target.y-previous.y)*poseBlend
      };
      state._posePoints[key]=point;
      return point;
    };
    const emotions=agent.brain?.emotions;
    const anticipation=emotions?.anticipation||0;
    const impact=clamp(state.landPulse||0,0,1);
    const squash=impact*4.8+(jumping?clamp(-state.vy/900,0,0.9)*-2.2:0);
    const lean=clamp(state.vx/470,-0.28,0.28)+(jumping?-0.09:(falling?0.08:0));
    const crouch=impact*5.2+(gesture==="guard"?2.4:0)+(gesture==="windup"?2.8:0);
    const lookX=state.lookAt?clamp((state.lookAt.x-state.x)/150,-1,1)*3.4:0;
    const headY=-51+idle+crouch*0.3-squash*0.18;
    const headTilt=gesture==="think"?-0.13:gesture==="surprised"?0.11:gesture==="inspect"?-0.075:
      emotions?.fear>0.58?0.08:emotions?.joy>0.68?-0.05:emotions?.frustration>0.62?0.06:
      Math.sin(state.animationTime*1.25)*0.022;
    const emotionalSway=Math.sin(state.animationTime*(1.1+anticipation))*0.72;
    const secondaryHeadBob=Math.sin(state.animationTime*3.1+0.65)*0.65;

    ctx.save();
    ctx.translate(state.x,state.y);
    ctx.scale(state.facing||1,1);
    const actionLean=state.gesture==="dodge"?-0.3:
      state.gesture==="stagger"?0.32:
      state.gesture==="strike"?0.16:
      state.gesture==="windup"?-0.1:0;
    ctx.rotate(lean*(airborne?1.2:0.78)+actionLean+emotionalSway*0.002);
    ctx.scale(1+impact*0.045,1-impact*0.055);

    ctx.fillStyle="rgba(4,10,20,0.3)";
    ctx.beginPath();
    ctx.ellipse(0,2,10+Math.min(12,speed*0.035),3.1,0,0,Math.PI*2);
    ctx.fill();

    ctx.strokeStyle=color;
    ctx.lineWidth=lineWidth;
    ctx.lineCap="round";
    ctx.lineJoin="round";
    ctx.shadowColor=color;
    ctx.shadowBlur=6;
    const neck={x:0,y:-43+crouch+secondaryHeadBob*0.18};
    const chest={x:-lean*8+emotionalSway,y:-34+crouch+Math.abs(gait)*0.65-squash*0.22};
    const hip={x:-lean*10,y:-22+crouch+Math.abs(gait)*0.25};

    ctx.beginPath();
    ctx.save();
    ctx.translate(lookX,headY);
    ctx.rotate(headTilt);
    ctx.beginPath();
    ctx.arc(0,0,king?8.2:7.3,0,Math.PI*2);
    ctx.stroke();
    const blinkPhase=(state.animationTime+(agent.id.length*0.37))%4.6;
    const blinking=blinkPhase<0.13;
    const eyeY=-0.5;
    ctx.shadowBlur=0;
    ctx.fillStyle=color;
    if(blinking){
      ctx.lineWidth=1.35;
      ctx.beginPath();ctx.moveTo(-3.7,eyeY);ctx.lineTo(-1.5,eyeY);ctx.moveTo(1.5,eyeY);ctx.lineTo(3.7,eyeY);ctx.stroke();
    }else{
      const gaze=state.lookAt?clamp((state.lookAt.x-state.x)/260,-0.8,0.8):0;
      ctx.beginPath();ctx.arc(-2.6+gaze,eyeY,0.75,0,Math.PI*2);ctx.arc(2.6+gaze,eyeY,0.75,0,Math.PI*2);ctx.fill();
    }
    // Face: small, readable expressions driven by the character's internal emotional state.
    const joy=emotions?.joy||0;
    const fear=emotions?.fear||0;
    const frustration=emotions?.frustration||0;
    const surprise=emotions?.surprise||0;
    ctx.strokeStyle=color;
    ctx.lineWidth=1.05;
    ctx.lineCap="round";
    if(frustration>0.58) {
      ctx.beginPath();ctx.moveTo(-4.1,-2.8);ctx.lineTo(-1.2,-1.9);
      ctx.moveTo(1.2,-1.9);ctx.lineTo(4.1,-2.8);ctx.stroke();
    } else if(joy>0.62) {
      ctx.beginPath();ctx.moveTo(-4,-3.1);ctx.quadraticCurveTo(-2,-4.1,-0.8,-3);
      ctx.moveTo(0.8,-3);ctx.quadraticCurveTo(2,-4.1,4,-3.1);ctx.stroke();
    }
    ctx.beginPath();
    if(surprise>0.66||fear>0.66) {
      ctx.ellipse(0,3.1,1.35,1.8+surprise*1.1,0,0,Math.PI*2);
    } else if(joy>0.58) {
      ctx.moveTo(-2.8,2.5);ctx.quadraticCurveTo(0,5.8,2.8,2.5);
    } else if(frustration>0.55) {
      ctx.moveTo(-2.5,4);ctx.quadraticCurveTo(0,1.9,2.5,4);
    } else {
      ctx.moveTo(-1.8,3.2);ctx.lineTo(1.8,3.2);
    }
    ctx.stroke();
    ctx.restore();
    this.drawSegment(ctx,{x:lookX*0.35,y:neck.y},chest,lineWidth*0.92);
    this.drawSegment(ctx,chest,hip,lineWidth*1.04);

    if(king) {
      ctx.strokeStyle="#ffd28a";
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.moveTo(-5,headY-7);ctx.lineTo(-4,headY-15);
      ctx.lineTo(0,headY-10);ctx.lineTo(4,headY-15);
      ctx.lineTo(5,headY-7);ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=lineWidth;
    }

    const leftShoulder={x:-3,y:-40+crouch};
    const rightShoulder={x:3,y:-40+crouch};
    let leftElbow,rightElbow,leftHand,rightHand;

    if(state.gesture==="lift"||state.gesture==="celebrate") {
      const wave=Math.sin(state.animationTime*10)*2;
      leftElbow={x:-13,y:-52};leftHand={x:-19,y:-67+wave};
      rightElbow={x:13,y:-52};rightHand={x:19,y:-67-wave};
    } else if(state.gesture==="build") {
      leftElbow={x:-12,y:-29};leftHand={x:-17,y:-16};
      rightElbow={x:15,y:-47};rightHand={x:24,y:-60+Math.sin(state.animationTime*12)*2};
    } else if(state.gesture==="break") {
      const punch=Math.sin(state.animationTime*19)*4;
      leftElbow={x:-12,y:-33};leftHand={x:-17,y:-18};
      rightElbow={x:17,y:-42};rightHand={x:30+punch,y:-43-punch*0.25};
    } else if(state.gesture==="mouse") {
      leftElbow={x:-12,y:-29};leftHand={x:-18,y:-17};
      rightElbow={x:15,y:-52};rightHand={x:25+Math.sin(state.animationTime*5)*2,y:-66};
    } else if(state.gesture==="surprised") {
      leftElbow={x:-15,y:-52};leftHand={x:-21,y:-66};
      rightElbow={x:15,y:-52};rightHand={x:21,y:-66};
    } else if(state.gesture==="wave") {
      leftElbow={x:-12,y:-29};leftHand={x:-19,y:-17};
      rightElbow={x:12,y:-52};rightHand={x:17,y:-66+Math.sin(state.animationTime*13)*3};
    } else if(state.gesture==="think") {
      leftElbow={x:-13,y:-29};leftHand={x:-18,y:-17};
      rightElbow={x:13,y:-50};rightHand={x:19,y:-58+Math.sin(state.animationTime*2.2)*1.2};
    } else if(state.gesture==="inspect") {
      const inspectPulse=Math.sin(state.animationTime*3.2)*1.5;
      leftElbow={x:-12,y:-29};leftHand={x:-17,y:-24};
      rightElbow={x:12,y:-48};rightHand={x:19+inspectPulse,y:-56};
    } else if(state.gesture==="guard") {
      leftElbow={x:-14,y:-47};leftHand={x:-4,y:-38};
      rightElbow={x:14,y:-47};rightHand={x:5,y:-38};
    } else if(state.gesture==="windup") {
      leftElbow={x:-13,y:-28};leftHand={x:-19,y:-17};
      rightElbow={x:19,y:-31};rightHand={x:28,y:-48};
    } else if(state.gesture==="strike") {
      leftElbow={x:-13,y:-31};leftHand={x:-18,y:-17};
      rightElbow={x:19,y:-42};rightHand={x:35,y:-46};
    } else if(state.gesture==="dodge") {
      leftElbow={x:-20,y:-50};leftHand={x:-28,y:-63};
      rightElbow={x:15,y:-25};rightHand={x:23,y:-12};
    } else if(state.gesture==="stagger") {
      leftElbow={x:-20,y:-48};leftHand={x:-29,y:-55};
      rightElbow={x:20,y:-46};rightHand={x:29,y:-52};
    } else {
      const swing=moving?-stride*0.9:Math.sin(state.animationTime*1.6)*1.6;
      const armBounce=moving?Math.abs(gait)*1.2:Math.sin(state.animationTime*2.4)*0.45;
      leftElbow={x:-11+swing*0.42,y:-29-armBounce};
      rightElbow={x:11-swing*0.42,y:-29-armBounce};
      leftHand={x:-13+swing,y:-16+Math.abs(stride)*0.16-armBounce};
      rightHand={x:13-swing,y:-16+Math.abs(stride)*0.16-armBounce};
    }

    // Blend joint targets across gestures so actions do not snap between poses.
    leftElbow=blendPosePoint("leftElbow",leftElbow);
    rightElbow=blendPosePoint("rightElbow",rightElbow);
    leftHand=blendPosePoint("leftHand",leftHand);
    rightHand=blendPosePoint("rightHand",rightHand);
    this.drawSegment(ctx,leftShoulder,leftElbow,lineWidth*0.9);
    this.drawSegment(ctx,leftElbow,leftHand,lineWidth*0.82);
    this.drawSegment(ctx,rightShoulder,rightElbow,lineWidth*0.9);
    this.drawSegment(ctx,rightElbow,rightHand,lineWidth*0.82);

    // Fine hand animation: tiny wrist turns and independently moving fingertips.
    const fingerT=Math.sin(state.animationTime*8.5)*0.75;
    ctx.save();
    ctx.strokeStyle=color;
    ctx.lineWidth=Math.max(0.8,lineWidth*0.34);
    ctx.lineCap="round";
    for(const hand of [leftHand,rightHand]) {
      ctx.beginPath();
      ctx.arc(hand.x,hand.y,1.45,0,Math.PI*2);
      ctx.stroke();
      for(let finger=0;finger<3;finger++) {
        const spread=(finger-1)*1.15;
        ctx.beginPath();
        ctx.moveTo(hand.x+spread,hand.y+0.4);
        ctx.lineTo(hand.x+spread+(finger-1)*0.65,hand.y+2.2+fingerT*0.22);
        ctx.stroke();
      }
    }
    // Small shoulder and elbow pivots make the limbs feel articulated.
    for(const joint of [leftShoulder,rightShoulder,leftElbow,rightElbow]) {
      ctx.beginPath();
      ctx.arc(joint.x,joint.y,0.9,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.restore();

    const leftHip={x:hip.x-3,y:-22+crouch};
    const rightHip={x:hip.x+3,y:-22+crouch};
    let leftKnee,rightKnee,leftFoot,rightFoot;

    if(jumping||falling) {
      leftKnee={x:-10-stride*0.2,y:-10};
      rightKnee={x:10+stride*0.2,y:-13};
      leftFoot={x:-15-stride*0.2,y:-4};
      rightFoot={x:15+stride*0.2,y:-7};
    } else if(state.gesture==="dodge") {
      leftKnee={x:-13,y:-10};rightKnee={x:9,y:-15};
      leftFoot={x:-19,y:-2};rightFoot={x:15,y:-3};
    } else if(state.gesture==="strike") {
      leftKnee={x:-4,y:-12};rightKnee={x:12,y:-10};
      leftFoot={x:-4,y:-1};rightFoot={x:21,y:-1};
    } else {
      leftKnee={x:-5+stride*0.42,y:-11+crouch*0.2};
      rightKnee={x:5-stride*0.42,y:-11+crouch*0.2};
      const leftLift=moving?Math.max(0,Math.sin(phase))*5.2:0;
      const rightLift=moving?Math.max(0,-Math.sin(phase))*5.2:0;
      const kneeDrive=moving?Math.abs(gait)*2.1:0;
      leftKnee.y+=kneeDrive;
      rightKnee.y+=kneeDrive;
      leftFoot={x:-7+stride,y:-1-leftLift};
      rightFoot={x:7-stride,y:-1-rightLift};
    }

    leftKnee=blendPosePoint("leftKnee",leftKnee);
    rightKnee=blendPosePoint("rightKnee",rightKnee);
    leftFoot=blendPosePoint("leftFoot",leftFoot);
    rightFoot=blendPosePoint("rightFoot",rightFoot);
    this.drawSegment(ctx,leftHip,leftKnee,lineWidth);
    this.drawSegment(ctx,leftKnee,leftFoot,lineWidth*0.93);
    this.drawSegment(ctx,rightHip,rightKnee,lineWidth);
    this.drawSegment(ctx,rightKnee,rightFoot,lineWidth*0.93);

    // Subtle ankle/toe accents follow each step and compress on landing.
    ctx.save();
    ctx.strokeStyle=color;
    ctx.lineWidth=Math.max(0.9,lineWidth*0.38);
    ctx.lineCap="round";
    const toeFlex=moving?Math.sin(phase+0.55)*1.1:Math.sin(state.animationTime*1.7)*0.35;
    for(const foot of [leftFoot,rightFoot]) {
      ctx.beginPath();
      ctx.moveTo(foot.x-1.3,foot.y);
      ctx.quadraticCurveTo(foot.x+1.4,foot.y+0.7+toeFlex,foot.x+3.2,foot.y+0.1);
      ctx.stroke();
    }
    ctx.restore();

    ctx.shadowBlur=0;
    ctx.restore();

    if(state.buildTarget&&state.gesture==="build") {
      const target=state.buildTarget;
      const handX=state.x+(state.facing||1)*24;
      const handY=state.y-60;
      ctx.save();
      ctx.globalAlpha=0.22+Math.min(1,target.progress||0)*0.3;
      ctx.strokeStyle="#a6f4ff";
      ctx.lineWidth=1.7;
      ctx.beginPath();
      ctx.moveTo(handX,handY);
      ctx.quadraticCurveTo((handX+target.x)*0.5,handY-22,target.x,target.y);
      ctx.stroke();
      this.buildWorld.drawBlock(ctx,handX,handY,target.type,11);
      ctx.restore();
    }

    if(state.carryingCube) {
      this.buildWorld.drawBlock(ctx,state.x+(state.facing||1)*17,state.y-73,"grass",17);
      ctx.save();
      ctx.shadowColor="#9effa4";
      ctx.shadowBlur=14;
      ctx.strokeStyle="rgba(172,255,177,0.65)";
      ctx.lineWidth=1.3;
      ctx.beginPath();
      ctx.arc(state.x+(state.facing||1)*17,state.y-73,15+Math.sin(state.animationTime*4)*2,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }

    if(state.breakBurst) {
      const burst=state.breakBurst;
      const amount=burst.time/0.45;
      const colors={grass:"#8ac45a",wood:"#bd8953",planks:"#e2bc7d",stone:"#aeb7bf",brick:"#e39a87",leaves:"#86c976",glass:"#d8f6ff",gold:"#ffe48c",diamond:"#c5fff6",obsidian:"#696180"};
      ctx.save();
      ctx.globalAlpha=amount;
      ctx.fillStyle=colors[burst.type]||"#e6eef5";
      for(let i=0;i<6;i++) {
        const angle=(Math.PI*2*i)/6+state.animationTime*4;
        const travel=(1-amount)*14;
        ctx.fillRect(burst.x+Math.cos(angle)*travel-2,burst.y+Math.sin(angle)*travel-2,4,4);
      }
      ctx.restore();
    }

    if(state.gesture==="break"&&state.breakTarget) {
      ctx.save();
      ctx.globalAlpha=0.35+state.breakTarget.progress*0.55;
      ctx.strokeStyle="#f5e7c5";
      ctx.lineWidth=1.4;
      ctx.beginPath();
      ctx.moveTo(state.breakTarget.x-5,state.breakTarget.y-3);
      ctx.lineTo(state.breakTarget.x-1,state.breakTarget.y+1);
      ctx.lineTo(state.breakTarget.x-4,state.breakTarget.y+6);
      ctx.moveTo(state.breakTarget.x-1,state.breakTarget.y+1);
      ctx.lineTo(state.breakTarget.x+4,state.breakTarget.y-4);
      if(state.breakTarget.progress>0.45) {
        ctx.moveTo(state.breakTarget.x+1,state.breakTarget.y+1);
        ctx.lineTo(state.breakTarget.x+5,state.breakTarget.y+6);
      }
      ctx.stroke();
      ctx.restore();
    }

    if(state.gesture==="strike"||state.combatFlash>0.02) {
      ctx.save();
      ctx.globalAlpha=Math.max(state.combatFlash||0,state.gesture==="strike"?0.5:0);
      ctx.strokeStyle="#fff0b0";
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(state.x+(state.facing||1)*22,state.y-44,10,-0.8,0.8);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font="bold 10px Segoe UI,Arial";
    ctx.textAlign="center";
    ctx.lineWidth=3;
    ctx.strokeStyle="rgba(8,16,28,0.92)";
    ctx.strokeText(agent.definition.name,state.x,state.y-72);
    ctx.fillStyle="#fff";
    ctx.fillText(agent.definition.name,state.x,state.y-72);

    if(state.label) {
      ctx.font="bold 8px Segoe UI,Arial";
      ctx.fillStyle="rgba(230,241,255,0.94)";
      ctx.fillText(state.label,state.x,state.y-85);
    }
  }

  drawCreativeHud(ctx) {
    const active=this.buildWorld.creativeUnlocked;
    const rect=this.blockPaletteLayout();
    const modes=[{id:"select",label:"SELECT"},{id:"break",label:"BREAK"},{id:"place",label:"PLACE"},{id:"clear",label:"CLEAR ALL"}];

    ctx.save();
    ctx.fillStyle="rgba(7,14,25,0.93)";
    ctx.strokeStyle=active?"rgba(148,238,164,0.64)":"rgba(205,222,244,0.24)";
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.roundRect(rect.x,rect.y,rect.width,rect.height,8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign="left";
    ctx.font="bold 8px Segoe UI,Arial";
    ctx.fillStyle=active?"#a5f0b0":"#dbe7f6";
    ctx.fillText(active?"CREATIVE MODE · 2D BLOCKS":"MINECRAFT ICON · PICK IT UP",rect.x+9,rect.y+12);
    ctx.font="7px Segoe UI,Arial";
    ctx.fillStyle="#aebbd0";
    ctx.fillText(active?"SELECT: MOVE PEOPLE · BREAK/PLACE: CLICK · CLEAR ALL: CONFIRM":"SECOND COMING IS LOOKING FOR IT",rect.x+9,rect.y+25);

    modes.forEach((mode,index)=>{
      const x=rect.x+8+[0,94,188,282][index];
      const y=rect.y+33;
      const selected=active&&this.mouseTool===mode.id;
      ctx.fillStyle=selected?"rgba(148,238,164,0.26)":"rgba(255,255,255,0.065)";
      const buttonWidth=index===3?126:88;
      ctx.fillRect(x,y,buttonWidth,28);
      ctx.strokeStyle=selected?"#a5f0b0":(index===3?"rgba(255,150,150,0.42)":"rgba(220,235,255,0.22)");
      ctx.strokeRect(x+0.5,y+0.5,buttonWidth-1,27);
      ctx.textAlign="center";
      ctx.font="bold 8px Segoe UI,Arial";
      ctx.fillStyle=selected?"#caffd0":(index===3?"#ffb4b4":"#dce8f8");
      ctx.fillText(mode.label,x+buttonWidth/2,y+17);
    });

    this.blockTypes.forEach((type,index)=>{
      const sx=rect.x+8+index*(rect.slotSize+rect.gap);
      const sy=rect.y+68;
      const selected=type===this.selectedBlockType;
      ctx.fillStyle=selected?"rgba(148,238,164,0.22)":"rgba(255,255,255,0.055)";
      ctx.fillRect(sx,sy,rect.slotSize,rect.slotSize);
      ctx.strokeStyle=selected?"#a5f0b0":"rgba(220,235,255,0.2)";
      ctx.strokeRect(sx+0.5,sy+0.5,rect.slotSize-1,rect.slotSize-1);
      this.buildWorld.drawBlock(ctx,sx+rect.slotSize*0.5,sy+rect.slotSize*0.5,type,22,selected);
      ctx.textAlign="center";
      ctx.font="bold 5.5px Segoe UI,Arial";
      ctx.fillStyle="#dce8f8";
      ctx.fillText(String(index+1),sx+rect.slotSize-5,sy+8);
    });
    ctx.restore();
  }

  drawMouseCursor(ctx) {
    const pointer=this.pointer;
    if(!pointer.visible) return;
    ctx.save();
    ctx.translate(pointer.x,pointer.y);
    ctx.shadowColor="rgba(0,0,0,0.75)";
    ctx.shadowBlur=3;
    ctx.fillStyle=pointer.down?"#bde7ff":"#ffffff";
    ctx.strokeStyle="#13202d";
    ctx.lineWidth=1.5;
    ctx.lineJoin="round";
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(0,19);
    ctx.lineTo(5,14);
    ctx.lineTo(10,23);
    ctx.lineTo(14,21);
    ctx.lineTo(9,12);
    ctx.lineTo(17,12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur=0;
    if(pointer.clickPulse>0) {
      ctx.globalAlpha=pointer.clickPulse*0.55;
      ctx.strokeStyle="#b8efff";
      ctx.lineWidth=1.5;
      ctx.beginPath();
      ctx.arc(5,9,5+(1-pointer.clickPulse)*13,0,Math.PI*2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawHoveredBlock(ctx) {
    if(!this.pointer.visible||!this.buildWorld.creativeUnlocked) return;
    const block=this.buildWorld.blockAtScreen(this.pointer.x,this.pointer.y);
    if(!block) return;
    this.buildWorld.drawBlock(
      ctx,
      this.buildWorld.gridCenterX(block.x),
      this.buildWorld.gridCenterY(block.y),
      block.type,
      this.buildWorld.tile,
      true
    );
  }

  drawBuildEffects(ctx) {
    for(const state of this.states.values()) {
      if(!state.buildPulse) continue;
      const pulse=state.buildPulse.time/0.48;
      ctx.save();
      ctx.globalAlpha=pulse*0.7;
      ctx.strokeStyle="#fff0ad";
      ctx.lineWidth=1.8;
      ctx.beginPath();
      ctx.arc(state.buildPulse.x,state.buildPulse.y,5+(1-pulse)*14,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
  }

  render(agents,selected) {
    const ctx=this.ctx;
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
    ctx.clearRect(0,0,this.width,this.height);

    this.buildWorld.render(ctx);
    this.drawBuildEffects(ctx);

    for(const [id,state] of this.states) {
      const agent=agents.find(item=>item.id===id);
      if(agent) this.drawCharacter(ctx,agent,state);
    }

    this.drawCreativeHud(ctx);
    this.drawHoveredBlock(ctx);
    this.drawMouseCursor(ctx);
  }
}
