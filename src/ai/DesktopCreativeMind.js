const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const approach=(value,target,amount)=>value+(target-value)*Math.min(1,amount);

export class DesktopCreativeMind {
  constructor(agent) {
    this.agent=agent;
    this.storageKey="stickverse.desktop-mind.v2."+agent.id;
    this.memories=[];
    this.buildsCompleted=0;
    this.goal=null;
    this.thinkTimer=0.8+Math.random()*0.8;
    this.actionClock=0;
    this.load();
    agent.desktopMind=this;
  }

  load() {
    try {
      const saved=JSON.parse(localStorage.getItem(this.storageKey)||"null");
      if(saved&&Array.isArray(saved.memories)) this.memories=saved.memories.slice(-40);
      if(saved&&Number.isFinite(saved.buildsCompleted)) this.buildsCompleted=saved.buildsCompleted;
    } catch(error) {
      this.memories=[];
      this.buildsCompleted=0;
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey,JSON.stringify({
        memories:this.memories.slice(-40),
        buildsCompleted:this.buildsCompleted
      }));
    } catch(error) {
      // The character still remembers actions for this session.
    }
  }

  remember(kind,detail,time=0) {
    this.memories.push({kind,detail,time:Number(time.toFixed(1))});
    this.memories=this.memories.slice(-40);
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

  reachMinecraftIcon(agent,state,world,layout,storyWorld) {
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
      if(Math.abs(state.x-icon.centerX)<27 && Math.abs(state.y-layout.floorY)<9) {
        if(world.activateCreative(agent.id,storyWorld?.time||0)) {
          state.carryingCube=true;
          state.hasCreativePower=true;
          state.gesture="lift";
          state.gestureTime=1.25;
          state.label="CREATIVE MODE!";
          this.remember("discovery","Picked up the Minecraft icon and unlocked Creative Mode.",storyWorld?.time||0);
          storyWorld?.emit("creative",agent.definition.name+" picked up the Minecraft icon. Creative Mode is now active!",agent.id);
        }
      }
      return;
    }

    if(state.grounded) {
      const exitX=state.x<windowRect.left+windowRect.width*0.5
        ? windowRect.left-32
        : windowRect.right+32;
      this.moveToward(state,clamp(exitX,20,world.width-20),"LEAVING THE WINDOW");
      return;
    }

    if(outsideWindow) {
      this.moveToward(state,icon.centerX,"DROPPING TO TASKBAR");
    } else {
      state.moveDir=0;
      state.gesture="fall";
      state.label="FINDING A WAY OUT";
    }
  }

  chooseBuildGoal(agent,state,world,time) {
    const blueprint=world.blueprintFor(agent);
    const anchor=world.findAnchor(state.x,blueprint.cells);
    if(anchor===null) {
      this.goal={type:"showcase",elapsed:0};
      this.remember("reflection","There is no empty desktop space for my next creation.",time);
      return;
    }
    const minX=anchor;
    const maxX=anchor+Math.max(...blueprint.cells.map(cell=>cell.x));
    const leftX=world.gridCenterX(minX)-world.tile*0.5-22;
    const rightX=world.gridCenterX(maxX)+world.tile*0.5+22;
    const standX=Math.abs(state.x-leftX)<Math.abs(state.x-rightX)?leftX:rightX;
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
    this.remember("idea","I decided to build a "+blueprint.name.toLowerCase()+" directly on the desktop.",time);
  }

  stepBuild(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    goal.elapsed+=dt;
    if(goal.index>=goal.cells.length) {
      this.finishBuild(state,world,storyWorld);
      return;
    }

    if(state.platformId!=="desktop-floor"||!state.grounded) {
      state.moveDir=0;
      state.gesture=state.grounded?"think":"fall";
      state.label="FINDING BUILDING SPACE";
      return;
    }

    if(Math.abs(state.x-goal.standX)>13) {
      this.moveToward(state,goal.standX,"CHOOSING A BUILD SITE");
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
        this.remember("design","I adjusted my build because a block space was occupied.",storyWorld?.time||0);
      }
      goal.progress=0;
    }
  }

  finishBuild(state,world,storyWorld) {
    world.save();
    this.buildsCompleted+=1;
    this.remember("success","Finished building my own desktop structure.",storyWorld?.time||0);
    storyWorld?.emit("building",this.agent.definition.name+" finished the "+this.goal.name+".",this.agent.id);
    state.gesture="celebrate";
    state.gestureTime=1.2;
    state.label="BUILD COMPLETE!";
    this.goal={type:"showcase",elapsed:0};
    this.thinkTimer=4.5+Math.random()*2.5;
    this.save();
  }

  update(agent,state,actors,world,layout,dt,storyWorld) {
    state.miningTarget=null;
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

    if(!world.creativeUnlocked) {
      this.reachMinecraftIcon(agent,state,world,layout,storyWorld);
      return;
    }

    if(!state.hasCreativePower) {
      state.hasCreativePower=true;
      this.remember("discovery","I saw the Minecraft icon activate and learned I can create blocks too.",storyWorld?.time||0);
      if(agent.id!==world.carrierId) state.label="CREATIVE MODE!";
    }
    if(world.carrierId===agent.id) state.carryingCube=true;

    // Characters first leave the application window, then build on the desktop surface.
    if(!state.grounded||state.platformId!=="desktop-floor") {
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

    this.thinkTimer-=dt;
    if(!this.goal&&this.thinkTimer<=0) {
      if(this.buildsCompleted<1) this.chooseBuildGoal(agent,state,world,storyWorld?.time||0);
      else this.goal={type:"showcase",elapsed:0};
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
      if(this.goal.elapsed>this.thinkTimer) {
        this.goal=null;
        this.thinkTimer=8+Math.random()*7;
      }
      return;
    }

    // Idle minds still observe one another and the desktop instead of wandering aimlessly.
    const others=actors.filter(other=>other.id!==state.id);
    const nearby=others.sort((a,b)=>Math.abs(a.x-state.x)-Math.abs(b.x-state.x))[0];
    if(nearby&&Math.abs(nearby.x-state.x)>52&&agent.definition.traits.sociability>0.58) {
      this.moveToward(state,nearby.x+(state.x<nearby.x?-30:30),"VISITING A FRIEND");
      state.gesture=state.moveDir?"walk":"wave";
    } else {
      state.moveDir=0;
      state.gesture="inspect";
      state.label="LOOKING AT THE DESKTOP";
    }
  }

  get summary() {
    return {
      goal:this.goal?.type||"thinking",
      buildsCompleted:this.buildsCompleted,
      memories:this.memories.slice(-5)
    };
  }
}
