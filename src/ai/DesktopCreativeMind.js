const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export class DesktopCreativeMind {
  constructor(agent) {
    this.agent=agent;
    this.storageKey="stickverse.desktop-mind.v3."+agent.id;
    this.memories=[];
    this.buildsCompleted=0;
    this.observedBuilds=new Set();
    this.blockExperimentDone=false;
    this.goal=null;
    this.thinkTimer=0.9+Math.random()*0.6;
    this.load();
    agent.desktopMind=this;
  }

  load() {
    try {
      const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");
      if(saved&&Array.isArray(saved.memories)) this.memories=saved.memories.slice(-50);
      if(saved&&Number.isFinite(saved.buildsCompleted)) this.buildsCompleted=saved.buildsCompleted;
      if(saved&&Array.isArray(saved.observedBuilds)) this.observedBuilds=new Set(saved.observedBuilds);
      this.blockExperimentDone=!!saved?.blockExperimentDone;
    } catch(error) {
      this.memories=[];
      this.buildsCompleted=0;
      this.observedBuilds=new Set();
      this.blockExperimentDone=false;
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey,JSON.stringify({
        memories:this.memories.slice(-50),
        buildsCompleted:this.buildsCompleted,
        observedBuilds:Array.from(this.observedBuilds).slice(-40),
        blockExperimentDone:this.blockExperimentDone
      }));
    } catch(error) {
      // The character still remembers actions for this session.
    }
  }

  remember(kind,detail,time=0) {
    this.memories.push({kind,detail,time:Number(time.toFixed(1))});
    this.memories=this.memories.slice(-50);
    this.save();
  }

  moveToward(state,targetX,label) {
    state.targetX=targetX;
    const dx=targetX-state.x;
    state.moveDir=Math.abs(dx)<11?0:Math.sign(dx);
    if(state.moveDir) state.facing=state.moveDir;
    state.gesture=state.moveDir?"walk":"idle";
    state.label=label;
  }

  observeOtherBuilds(agent,actors,world,time) {
    for(const build of world.buildHistory||[]) {
      if(build.owner===agent.id||this.observedBuilds.has(build.id)) continue;
      this.observedBuilds.add(build.id);
      const builder=actors.find(actor=>actor.id===build.owner);
      const name=builder?.name||builder?.definition?.name||"another character";
      this.remember(
        "inspiration",
        "I noticed "+name+"'s "+build.structure.toLowerCase()+" and saved the idea for a future design.",
        time
      );
    }
  }

  reachMinecraftIcon(agent,state,world,layout,storyWorld) {
    if(agent.id!=="second-coming") {
      state.moveDir=0;
      state.gesture="inspect";
      state.label="WATCHING THE DISCOVERY";
      return;
    }

    const icon=world.getMinecraftIconBounds();
    if(!icon||!layout.appWindow) {
      state.moveDir=0;
      state.gesture="think";
      state.label="LOOKING FOR MINECRAFT";
      return;
    }

    const windowRect=layout.appWindow;
    const outsideWindow=state.x<windowRect.left-20||state.x>windowRect.right+20;
    const onDesktopFloor=state.grounded&&state.platformId==="desktop-floor";

    if(onDesktopFloor) {
      this.moveToward(state,icon.centerX,"MINECRAFT ICON");
      const reachedIcon=Math.abs(state.x-icon.centerX)<27 &&
        Math.abs(state.y-icon.bottom)<13;
      if(reachedIcon&&world.activateCreative(agent.id,storyWorld?.time||0)) {
        state.carryingCube=true;
        state.hasCreativePower=true;
        state.gesture="lift";
        state.gestureTime=1.25;
        state.label="CREATIVE MODE!";
        this.goal={type:"pickup",elapsed:0,duration:0.9};
        this.remember("discovery","I picked up the Minecraft desktop icon and unlocked Creative Mode.",storyWorld?.time||0);
        storyWorld?.emit("creative",agent.definition.name+" picked up Minecraft. Creative Mode is now active!",agent.id);
      }
      return;
    }

    if(state.grounded) {
      const exitX=state.x<windowRect.left+windowRect.width*0.5
        ?windowRect.left-32
        :windowRect.right+32;
      this.moveToward(state,clamp(exitX,20,world.width-20),"LEAVING THE WINDOW");
      return;
    }

    if(outsideWindow) {
      this.moveToward(state,icon.centerX,"DROPPING TO MINECRAFT");
    } else {
      state.moveDir=0;
      state.gesture="fall";
      state.label="FINDING A WAY OUT";
    }
  }

  startBlockExperiment(agent,state,world,time) {
    const anchor=world.findAnchor(state.x,[{x:0,y:0,type:"grass"}],agent.id,state);
    if(anchor===null) {
      this.blockExperimentDone=true;
      this.save();
      return;
    }
    this.goal={
      type:"experiment",
      phase:"place",
      x:anchor,
      y:0,
      progress:0,
      elapsed:0
    };
    this.remember("idea","I want to test whether I can place and break a Minecraft block on the desktop.",time);
  }

  stepBlockExperiment(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    const x=world.gridCenterX(goal.x);
    const y=world.gridCenterY(goal.y);
    goal.elapsed+=dt;
    state.moveDir=0;
    state.targetX=state.x;

    if(goal.phase==="place") {
      state.gesture="build";
      state.label="TESTING BLOCK PLACEMENT";
      state.buildTarget={x,y,type:"grass",progress:Math.min(1,goal.progress/0.42)};
      goal.progress+=dt;
      if(goal.progress>=0.42) {
        if(world.place(goal.x,goal.y,"grass",agent.id)) {
          state.buildPulse={x,y,time:0.5,type:"grass"};
          goal.phase="inspect";
          goal.progress=0;
          this.remember("experiment","Placed my first block directly on the Windows desktop.",storyWorld?.time||0);
          storyWorld?.emit("creative",agent.definition.name+" tested placing a block on the desktop.",agent.id);
        } else {
          this.blockExperimentDone=true;
          this.goal=null;
          this.thinkTimer=0.6;
          this.save();
        }
      }
      return;
    }

    if(goal.phase==="inspect") {
      state.gesture="inspect";
      state.label="LOOKING AT THE BLOCK";
      goal.progress+=dt;
      if(goal.progress>0.55) {
        goal.phase="break";
        goal.progress=0;
      }
      return;
    }

    if(goal.phase==="break") {
      state.gesture="break";
      state.label="BREAKING THE BLOCK";
      state.breakTarget={x,y,type:"grass",progress:Math.min(1,goal.progress/0.62)};
      goal.progress+=dt;
      if(goal.progress>=0.62) {
        const removed=world.remove(goal.x,goal.y);
        if(removed) {
          state.buildPulse={x,y,time:0.5,type:"grass"};
          this.remember("experiment","Broke the test block and learned that desktop blocks can be placed and removed.",storyWorld?.time||0);
          storyWorld?.emit("creative",agent.definition.name+" tested breaking a desktop block.",agent.id);
        }
        state.breakTarget=null;
        this.blockExperimentDone=true;
        this.goal=null;
        this.thinkTimer=0.8;
        this.save();
      }
    }
  }

  chooseBuildGoal(agent,state,world,time) {
    const blueprint=world.blueprintFor(agent,this.buildsCompleted);
    const anchor=world.findAnchor(state.x,blueprint.cells,agent.id,state);
    if(anchor===null) {
      this.goal={type:"showcase",elapsed:0,duration:2.4};
      this.remember("reflection","I could not find enough empty desktop space, so I will inspect the other creations.",time);
      return;
    }

    const maxX=anchor+Math.max(...blueprint.cells.map(cell=>cell.x));
    const leftX=world.gridCenterX(anchor)-world.tile*0.5-22;
    const rightX=world.gridCenterX(maxX)+world.tile*0.5+22;
    const canStandLeft=leftX>=25&&!world.pathIsBlocked(state,leftX);
    const canStandRight=rightX<=world.width-25&&!world.pathIsBlocked(state,rightX);
    let standX;
    if(canStandLeft&&canStandRight) {
      standX=Math.abs(state.x-leftX)<Math.abs(state.x-rightX)?leftX:rightX;
    } else if(canStandLeft) {
      standX=leftX;
    } else if(canStandRight) {
      standX=rightX;
    } else {
      this.goal={type:"showcase",elapsed:0,duration:2.4};
      this.remember("reflection","I could not find a safe route to the open building site, so I will try another spot later.",time);
      return;
    }
    standX=clamp(standX,25,world.width-25);
    world.reserveBuild(agent.id,anchor,blueprint.cells);
    this.goal={
      type:"build",
      name:blueprint.name,
      cells:blueprint.cells,
      anchor,
      index:0,
      standX,
      progress:0,
      elapsed:0
    };
    this.remember("idea","I chose to create a "+blueprint.name.toLowerCase()+" directly on the Windows desktop.",time);
  }

  stepBuild(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    goal.elapsed+=dt;
    if(goal.index>=goal.cells.length) {
      this.finishBuild(state,world,storyWorld);
      return;
    }

    const onCreativeSurface=state.platformId==="desktop-floor"||
      String(state.platformId||"").startsWith("desktop-build-");
    if(!onCreativeSurface||!state.grounded) {
      state.moveDir=0;
      state.gesture=state.grounded?"think":"fall";
      state.label="FINDING BUILDING SPACE";
      return;
    }

    if(Math.abs(state.x-goal.standX)>28) {
      const minX=Math.min(state.x,goal.standX)-state.width*0.5;
      const maxX=Math.max(state.x,goal.standX)+state.width*0.5;
      const bodyTop=state.y-state.height;
      const bodyBottom=state.y-3;
      const blocked=world.getSolids().some(solid=>
        solid.right>minX&&solid.left<maxX&&
        bodyBottom>solid.top+0.5&&bodyTop<solid.bottom-0.5
      );
      this.moveToward(state,goal.standX,blocked?"JUMPING TO BUILD SITE":"CHOOSING A BUILD SITE");
      if(blocked&&state.grounded&&state.jumpCooldown<=0) state.jumpRequested=true;
      return;
    }

    state.moveDir=0;
    state.gesture="build";
    state.label="CREATING "+goal.name;
    const cell=goal.cells[goal.index];
    const gx=goal.anchor+cell.x;
    const gy=cell.y;
    const blockX=world.gridCenterX(gx);
    const blockY=world.gridCenterY(gy);
    state.buildTarget={x:blockX,y:blockY,type:cell.type,progress:goal.progress/0.42};

    goal.progress+=dt;
    if(goal.progress>=0.42) {
      if(world.place(gx,gy,cell.type,agent.id)) {
        state.buildPulse={x:blockX,y:blockY,time:0.48,type:cell.type};
        this.remember("build","Placed a "+cell.type+" block in my "+goal.name.toLowerCase()+".",storyWorld?.time||0);
        storyWorld?.emit("building",agent.definition.name+" placed a "+cell.type+" block.",agent.id);
        goal.index+=1;
      } else {
        this.remember("design","I changed the placement because that desktop space was already occupied.",storyWorld?.time||0);
        goal.index+=1;
      }
      goal.progress=0;
    }
  }

  finishBuild(state,world,storyWorld) {
    const finishedName=this.goal.name;
    world.recordBuild(this.agent.id,finishedName,storyWorld?.time||0);
    world.releaseBuild(this.agent.id);
    this.buildsCompleted+=1;
    this.remember("success","Finished my "+finishedName.toLowerCase()+" on the desktop.",storyWorld?.time||0);
    storyWorld?.emit("building",this.agent.definition.name+" finished the "+finishedName+".",this.agent.id);
    state.gesture="celebrate";
    state.gestureTime=1.2;
    state.label="BUILD COMPLETE!";
    this.goal={type:"showcase",elapsed:0,duration:2.6};
    this.thinkTimer=5+Math.random()*3;
    this.save();
  }

  update(agent,state,actors,world,layout,dt,storyWorld) {
    state.buildTarget=null;
    state.breakTarget=null;
    if(state.buildPulse) {
      state.buildPulse.time=Math.max(0,state.buildPulse.time-dt);
      if(state.buildPulse.time<=0) state.buildPulse=null;
    }
    if(state.reactionTimer>0) {
      state.reactionTimer=Math.max(0,state.reactionTimer-dt);
      if(!state.combatOwner) {
        state.moveDir=0;
        state.gesture=state.reactionGesture||"dodge";
        state.gestureTime=state.reactionTimer;
      }
    }

    this.observeOtherBuilds(agent,actors,world,storyWorld?.time||0);

    if(!world.creativeUnlocked) {
      this.reachMinecraftIcon(agent,state,world,layout,storyWorld);
      return;
    }

    if(!state.hasCreativePower) {
      state.hasCreativePower=true;
      this.remember("discovery","I saw Minecraft being picked up and learned I can create blocks too.",storyWorld?.time||0);
      if(agent.id!==world.carrierId) state.label="CREATIVE MODE!";
    }
    agent.hasCreativePower=true;
    if(world.carrierId===agent.id) state.carryingCube=true;

    if(this.goal?.type==="pickup") {
      this.goal.elapsed+=dt;
      state.moveDir=0;
      state.gesture="lift";
      state.gestureTime=0.12;
      state.label="CREATIVE MODE!";
      if(this.goal.elapsed>=this.goal.duration) {
        this.goal=null;
        this.thinkTimer=0.15;
      }
      return;
    }

    // After acquiring the icon, characters leave the application and use the whole desktop.
    const onCreativeSurface=state.platformId==="desktop-floor"||
      String(state.platformId||"").startsWith("desktop-build-");
    if(!state.grounded||!onCreativeSurface) {
      if(state.grounded&&layout.appWindow) {
        const exitX=state.x<layout.appWindow.left+layout.appWindow.width*0.5
          ?layout.appWindow.left-32
          :layout.appWindow.right+32;
        this.moveToward(state,clamp(exitX,20,world.width-20),"MOVING ONTO DESKTOP");
      } else {
        state.moveDir=0;
        state.gesture="fall";
        state.label="DROPPING TO DESKTOP";
      }
      return;
    }

    if(agent.id===world.carrierId&&!this.blockExperimentDone&&!this.goal) {
      this.startBlockExperiment(agent,state,world,storyWorld?.time||0);
    }
    if(this.goal?.type==="experiment") {
      this.stepBlockExperiment(agent,state,world,dt,storyWorld);
      return;
    }

    this.thinkTimer-=dt;
    if(!this.goal&&this.thinkTimer<=0) {
      this.chooseBuildGoal(agent,state,world,storyWorld?.time||0);
    }

    if(this.goal?.type==="build") {
      this.stepBuild(agent,state,world,dt,storyWorld);
      return;
    }

    if(this.goal?.type==="showcase") {
      this.goal.elapsed+=dt;
      state.moveDir=0;
      state.gesture=agent.id==="green"?"wave":"celebrate";
      state.label="MY CREATION";
      if(this.goal.elapsed>this.goal.duration) {
        this.goal=null;
        this.thinkTimer=7+Math.random()*6;
      }
      return;
    }

    // While planning the next project, characters inspect builds and visit one another.
    const others=actors.filter(other=>other.id!==state.id);
    const nearby=others.sort((a,b)=>Math.abs(a.x-state.x)-Math.abs(b.x-state.x))[0];
    if(nearby&&Math.abs(nearby.x-state.x)>52&&agent.definition.traits.sociability>0.58) {
      this.moveToward(state,nearby.x+(state.x<nearby.x?-30:30),"VISITING A FRIEND");
      state.gesture=state.moveDir?"walk":"wave";
    } else {
      state.moveDir=0;
      state.gesture="inspect";
      state.label="PLANNING A NEW CREATION";
    }
  }

  get summary() {
    return {
      goal:this.goal?.name||this.goal?.type||"thinking",
      buildsCompleted:this.buildsCompleted,
      memories:this.memories.slice(-5),
      creativeMode:!!this.agent.hasCreativePower
    };
  }
}
