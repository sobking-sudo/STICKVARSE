import { DecisionEngine } from "../brain/DecisionEngine.js";

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const distance=(a,b)=>Math.hypot((a.x||0)-(b.x||0),(a.y||0)-(b.y||0));

export class DesktopCreativeMind {
  constructor(agent) {
    this.agent=agent;
    this.decisionEngine=new DecisionEngine();
    this.lastDecision=null;
    this.storageKey="stickverse.desktop-mind.v5."+agent.id;
    this.memories=[];
    this.buildsCompleted=0;
    this.demolitionsCompleted=0;
    this.mouseInteractions=0;
    this.appExplorations=0;
    this.appVisitCooldowns=new Map();
    this.observedBuilds=new Set();
    this.blockExperimentDone=false;
    this.goal=null;
    this.thinkTimer=0.35+Math.random()*0.45;
    this.mouseCooldown=0;
    this.lastMouseActionSerial=0;
    this.lastMouseClickSerial=0;
    this.inspiration=[];
    this.load();
    agent.desktopMind=this;
  }

  load() {
    try {
      const current=localStorage.getItem(this.storageKey);
      const legacy=current?null:localStorage.getItem("stickverse.desktop-mind.v4."+this.agent.id);
      const saved=JSON.parse(current||legacy||"null");
      if(saved&&Array.isArray(saved.memories)) this.memories=saved.memories.slice(-70);
      if(saved&&Number.isFinite(saved.buildsCompleted)) this.buildsCompleted=saved.buildsCompleted;
      if(saved&&Number.isFinite(saved.demolitionsCompleted)) this.demolitionsCompleted=saved.demolitionsCompleted;
      if(saved&&Number.isFinite(saved.mouseInteractions)) this.mouseInteractions=saved.mouseInteractions;
      if(saved&&Number.isFinite(saved.appExplorations)) this.appExplorations=saved.appExplorations;
      if(saved&&Array.isArray(saved.observedBuilds)) this.observedBuilds=new Set(saved.observedBuilds);
      if(saved&&Array.isArray(saved.inspiration)) this.inspiration=saved.inspiration.slice(-12);
      this.blockExperimentDone=!!saved?.blockExperimentDone;
      if(legacy&&saved) this.save();
    } catch(error) {
      this.memories=[];
      this.buildsCompleted=0;
      this.demolitionsCompleted=0;
      this.mouseInteractions=0;
      this.appExplorations=0;
      this.appVisitCooldowns=new Map();
      this.observedBuilds=new Set();
      this.inspiration=[];
      this.blockExperimentDone=false;
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey,JSON.stringify({
        memories:this.memories.slice(-70),
        buildsCompleted:this.buildsCompleted,
        demolitionsCompleted:this.demolitionsCompleted,
        mouseInteractions:this.mouseInteractions,
        appExplorations:this.appExplorations,
        observedBuilds:Array.from(this.observedBuilds).slice(-50),
        inspiration:this.inspiration.slice(-12),
        blockExperimentDone:this.blockExperimentDone
      }));
    } catch(error) {
      // In-memory behaviour remains available if browser storage is full.
    }
  }

  remember(kind,detail,time=0) {
    if(this.memories.length&&this.memories[this.memories.length-1].detail===detail) return;
    this.memories.push({kind,detail,time:Number(time.toFixed(1))});
    this.memories=this.memories.slice(-70);
    this.save();
  }

  emit(storyWorld,kind,message) {
    storyWorld?.emit(kind,message,this.agent.id);
  }

  moveToward(state,targetX,label) {
    state.targetX=targetX;
    const dx=targetX-state.x;
    state.moveDir=Math.abs(dx)<10?0:Math.sign(dx);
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
      this.inspiration.push({owner:build.owner,structure:build.structure});
      this.inspiration=this.inspiration.slice(-12);
      this.remember(
        "inspiration",
        "I watched "+name+"'s "+build.structure.toLowerCase()+" and kept an idea to change or improve it later.",
        time
      );
    }
  }

  perceiveMouse(agent,state,world,time) {
    const mouse=world.mouse;
    if(!mouse?.visible) {
      state.lookAt=null;
      return false;
    }

    state.lookAt={x:mouse.x,y:mouse.y};
    if(mouse.actionSerial&&mouse.actionSerial!==this.lastMouseActionSerial) {
      this.lastMouseActionSerial=mouse.actionSerial;
      this.mouseInteractions++;
      const action=mouse.action||"changed something on the desktop";
      this.remember("mouse","I saw the mouse "+action+". I should pay attention to what it changed.",time);
      const range=distance({x:state.x,y:state.y-28},{x:mouse.actionX??mouse.x,y:mouse.actionY??mouse.y});
      if(range<230&&this.goal?.type!=="build"&&this.goal?.type!=="demolish") {
        state.gesture="surprised";
        state.gestureTime=0.5;
        state.label="THE MOUSE DID THAT!";
      }
    }

    if(mouse.clickSerial&&mouse.clickSerial!==this.lastMouseClickSerial) {
      this.lastMouseClickSerial=mouse.clickSerial;
      const range=distance({x:state.x,y:state.y-28},{x:mouse.x,y:mouse.y});
      if(range<180) {
        state.gesture="mouse";
        state.gestureTime=0.48;
        state.label="I SEE YOU!";
        this.remember("curiosity","The mouse clicked close to me. I wonder what it will do next.",time);
      }
    }

    const range=distance({x:state.x,y:state.y-28},{x:mouse.x,y:mouse.y});
    if(range<125&&!state.draggedByMouse&&this.mouseCooldown<=0&&
      (mouse.down||(mouse.idleTime??999)<1.8)&&
      !["build","demolish","experiment","pickup"].includes(this.goal?.type)) {
      const traits=agent.definition.traits;
      if(mouse.down) {
        state.gesture="mouse";
        state.gestureTime=0.25;
        state.label="FOLLOWING THE CURSOR";
      } else if((traits.curiosity||0.5)>0.58&&Math.random()<0.025) {
        this.goal={type:"mouse",elapsed:0,duration:1.25+Math.random()*0.7};
        this.mouseCooldown=3.2;
        this.remember("curiosity","I decided to walk over and investigate the mouse cursor.",time);
      }
    }
    return true;
  }

  reachMinecraftIcon(agent,state,world,layout,storyWorld) {
    if(agent.id!=="second-coming") {
      state.moveDir=0;
      state.gesture="inspect";
      state.label="WATCHING SECOND COMING";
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
    const onDesktopFloor=state.grounded&&state.platformId==="desktop-floor";
    if(onDesktopFloor) {
      this.moveToward(state,icon.centerX,"MINECRAFT ICON");
      if(Math.abs(state.x-icon.centerX)<27&&Math.abs(state.y-icon.bottom)<13) {
        if(world.activateCreative(agent.id,storyWorld?.time||0)) {
          state.carryingCube=true;
          state.hasCreativePower=true;
          state.gesture="lift";
          state.gestureTime=1.25;
          state.label="CREATIVE MODE!";
          this.goal={type:"pickup",elapsed:0,duration:0.9};
          this.remember("discovery","I picked up the Minecraft icon and discovered I could place and break blocks on the desktop.",storyWorld?.time||0);
          this.emit(storyWorld,"creative","Second Coming picked up Minecraft. Creative Mode is now active!");
        }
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

    state.moveDir=0;
    state.gesture="fall";
    state.label="FINDING A WAY OUT";
  }

  startBlockExperiment(agent,state,world,time) {
    const anchor=world.findAnchor(state.x,[{x:0,y:0,type:"grass"}],agent.id);
    if(anchor===null) {
      this.blockExperimentDone=true;
      this.save();
      return;
    }
    this.goal={type:"experiment",phase:"place",x:anchor,y:0,progress:0};
    this.remember("idea","First I will place one grass block, then try breaking that exact block.",time);
  }

  stepBlockExperiment(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    const x=world.gridCenterX(goal.x);
    const y=world.gridCenterY(goal.y);
    state.moveDir=0;
    state.targetX=state.x;

    if(goal.phase==="place") {
      state.gesture="build";
      state.label="PLACE A BLOCK";
      state.buildTarget={x,y,type:"grass",progress:Math.min(1,goal.progress/0.42)};
      goal.progress+=dt;
      if(goal.progress>=0.42) {
        if(world.place(goal.x,goal.y,"grass",agent.id)) {
          state.buildPulse={x,y,time:0.5,type:"grass"};
          goal.phase="inspect";
          goal.progress=0;
          this.remember("experiment","I placed a grass block on the Windows desktop.",storyWorld?.time||0);
          this.emit(storyWorld,"creative","Second Coming placed a block, then paused to inspect it.");
        } else {
          this.blockExperimentDone=true;
          this.goal=null;
          this.thinkTimer=0.5;
        }
      }
      return;
    }

    if(goal.phase==="inspect") {
      state.gesture="inspect";
      state.label="WHAT IF I BREAK IT?";
      goal.progress+=dt;
      if(goal.progress>0.55) {
        goal.phase="break";
        goal.progress=0;
      }
      return;
    }

    state.gesture="break";
    state.label="BREAK THE BLOCK";
    state.breakTarget={x,y,type:"grass",progress:Math.min(1,goal.progress/0.62)};
    goal.progress+=dt;
    if(goal.progress>=0.62) {
      const removed=world.remove(goal.x,goal.y);
      if(removed) {
        world.recordBreak(agent.id,removed,"first experiment",storyWorld?.time||0);
        state.breakBurst={x,y,time:0.45,type:removed.type};
        this.remember("experiment","I broke the same block I had just placed. I learned that the desktop objects are editable.",storyWorld?.time||0);
        this.emit(storyWorld,"creative","Second Coming broke the test block. Place and break both work!");
      }
      state.breakTarget=null;
      this.blockExperimentDone=true;
      this.goal=null;
      this.thinkTimer=0.25;
      this.save();
    }
  }

  chooseBuildGoal(agent,state,world,time) {
    const blueprint=world.blueprintFor(agent,this.buildsCompleted,this.inspiration);
    const site=world.findBuildSite(state.x,blueprint.cells,agent.id);
    if(!site) {
      this.goal={type:"showcase",elapsed:0,duration:1.2};
      this.remember("reflection","I could not find a free place, so I will inspect the desktop and plan a smaller design.",time);
      return;
    }

    const anchor=site.anchor;
    const baseY=site.baseY;
    const maxX=anchor+Math.max(...blueprint.cells.map(cell=>cell.x));
    const leftX=world.gridCenterX(anchor)-world.tile*0.5-22;
    const rightX=world.gridCenterX(maxX)+world.tile*0.5+22;
    const canStandLeft=leftX>=25;
    const canStandRight=rightX<=world.width-25;
    let standX;
    if(canStandLeft&&canStandRight) {
      standX=Math.abs(state.x-leftX)<Math.abs(state.x-rightX)?leftX:rightX;
    } else if(canStandLeft) {
      standX=leftX;
    } else {
      standX=rightX;
    }
    standX=clamp(standX,25,world.width-25);
    world.reserveBuild(agent.id,anchor,blueprint.cells,baseY);
    this.goal={
      type:"build",
      name:blueprint.name,
      cells:blueprint.cells,
      anchor,
      baseY,
      index:0,
      standX,
      progress:0,
      elapsed:0,
      remoteBuild:false
    };
    this.remember("idea","I chose a new design: "+blueprint.name.toLowerCase()+". I will not simply repeat my last build.",time);
  }

  stepBuild(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    if(goal.index>=goal.cells.length) {
      this.finishBuild(state,world,storyWorld);
      return;
    }

    const onCreativeSurface=state.platformId==="desktop-floor"||
      String(state.platformId||"").startsWith("desktop-build-");
    if(!onCreativeSurface||!state.grounded) {
      state.moveDir=0;
      state.gesture=state.grounded?"think":"fall";
      state.label="FINDING A BUILDING SPOT";
      return;
    }

    if(Math.abs(state.x-goal.standX)>28&&!goal.remoteBuild) {
      const blocked=world.pathIsBlocked(state,goal.standX);
      if(blocked) {
        goal.remoteBuild=true;
      } else {
        this.moveToward(state,goal.standX,"CHOOSING A BUILD SITE");
        return;
      }
    }

    state.moveDir=0;
    state.gesture="build";
    state.label="CREATING "+goal.name;
    const cell=goal.cells[goal.index];
    const gx=goal.anchor+cell.x;
    const gy=goal.baseY+cell.y;
    const blockX=world.gridCenterX(gx);
    const blockY=world.gridCenterY(gy);
    state.lookAt={x:blockX,y:blockY};
    state.buildTarget={x:blockX,y:blockY,type:cell.type,progress:goal.progress/0.34};

    goal.progress+=dt;
    if(goal.progress>=0.34) {
      if(world.place(gx,gy,cell.type,agent.id)) {
        state.buildPulse={x:blockX,y:blockY,time:0.4,type:cell.type};
        this.remember("build","I placed a "+cell.type+" block in my "+goal.name.toLowerCase()+".",storyWorld?.time||0);
        this.emit(storyWorld,"building",agent.definition.name+" placed a "+cell.type+" block.");
      } else {
        this.remember("design","That spot was occupied, so I changed my placement plan.",storyWorld?.time||0);
      }
      goal.index++;
      goal.progress=0;
    }
  }

  finishBuild(state,world,storyWorld) {
    const finishedName=this.goal.name;
    world.recordBuild(this.agent.id,finishedName,storyWorld?.time||0);
    world.releaseBuild(this.agent.id);
    this.buildsCompleted++;
    this.agent.brain?.learning?.reinforce("create",0.82);
    this.agent.brain?.memory?.remember("outcome","Completed a desktop build: "+finishedName,storyWorld?.time||0);
    this.remember("success","I finished "+finishedName.toLowerCase()+". Now I can improve it or create something different.",storyWorld?.time||0);
    this.emit(storyWorld,"building",agentMessage(this.agent.definition.name,finishedName));
    state.gesture="celebrate";
    state.gestureTime=0.95;
    state.label="DONE! WHAT NEXT?";
    this.goal={type:"showcase",elapsed:0,duration:1.2};
    this.thinkTimer=1.3+Math.random()*2.2;
    this.save();
  }

  chooseDemolitionGoal(agent,state,world,time,storyWorld) {
    const own=world.ownedBlocks(agent.id);
    if(own.length<10) return false;
    const count=Math.min(6,Math.max(3,Math.floor(own.length*0.18)));
    const candidates=own.slice().sort((a,b)=>b.y-a.y||(b.placedAt||0)-(a.placedAt||0));
    const targets=candidates.slice(0,count).map(block=>({x:block.x,y:block.y,type:block.type}));
    if(!targets.length) return false;
    this.goal={type:"demolish",targets,index:0,progress:0};
    this.remember("idea","My design can be improved. I will break a few of my own blocks and rebuild the shape.",time);
    this.emit(storyWorld,"remodel",agent.definition.name+" started remodeling an older desktop creation.");
    return true;
  }

  stepDemolition(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    const target=goal.targets[goal.index];
    if(!target) {
      world.releaseBuild(agent.id);
      this.demolitionsCompleted++;
      this.agent.brain?.learning?.reinforce("remodel",0.78);
      this.agent.brain?.memory?.remember("outcome","Remodeled part of an older desktop creation",storyWorld?.time||0);
      this.remember("remodel","I removed part of my old design and made room for a new idea.",storyWorld?.time||0);
      this.goal={type:"showcase",elapsed:0,duration:0.8};
      this.thinkTimer=0.7;
      this.save();
      return;
    }

    const block=world.getBlock(target.x,target.y);
    if(!block) {
      goal.index++;
      goal.progress=0;
      return;
    }

    const blockX=world.gridCenterX(target.x);
    const blockY=world.gridCenterY(target.y);
    const approachX=clamp(blockX+(state.x<blockX?-24:24),24,world.width-24);
    if(Math.abs(state.x-approachX)>18&&!world.pathIsBlocked(state,approachX)) {
      this.moveToward(state,approachX,"MOVING TO THE BLOCK");
      return;
    }

    state.moveDir=0;
    state.facing=blockX>=state.x?1:-1;
    state.gesture="break";
    state.label="REMOVING OLD BLOCKS";
    state.breakTarget={x:blockX,y:blockY,type:block.type,progress:Math.min(1,goal.progress/0.3)};
    goal.progress+=dt;
    if(goal.progress>=0.3) {
      const removed=world.remove(target.x,target.y);
      if(removed) {
        world.recordBreak(agent.id,removed,"remodel",storyWorld?.time||0);
        state.breakBurst={x:blockX,y:blockY,time:0.42,type:removed.type};
        this.emit(storyWorld,"remodel",agent.definition.name+" broke a block from an older design.");
      }
      goal.index++;
      goal.progress=0;
    }
  }

  chooseCognitiveAction(agent,state,actors,world,time,storyWorld) {
    const brain=agent.brain;
    if(!brain?.emotions||!brain?.memory||!brain?.learning) return false;

    const traits=agent.definition.traits;
    const candidates=[];
    // Construction is not an idle/default action. Require a concrete idea
    // learned from another character and enough creative motivation.
    const hasUsefulInspiration=this.inspiration.some(item=>
      item&&item.structure&&item.owner!==agent.id
    );
    const creativeDrive=(traits.creativity||0)+(traits.inventiveness||0);
    const ownRecentBuild=(world.buildHistory||[]).slice().reverse().find(item=>item.owner===agent.id);
    const buildCooldown=ownRecentBuild
      ? Math.max(0,24-(time-(ownRecentBuild.time||0)))
      : 0;
    if(hasUsefulInspiration&&creativeDrive>1.05&&buildCooldown<=0) {
      candidates.push({
        type:"create",
        desktopAction:"build",
        title:"Develop an idea inspired by a friend's creation",
        reason:"I studied another design, have a concrete idea to adapt, and waited before starting another project.",
        baseScore:0.34+Math.min(0.18,(creativeDrive-1.05)*0.25),
        targetX:world.width*0.55
      });
    }

    const ownBlocks=world.ownedBlocks(agent.id);
    const canRemodel=this.buildsCompleted>=2&&
      this.demolitionsCompleted<Math.floor(this.buildsCompleted/2)&&ownBlocks.length>=10;
    if(canRemodel) {
      candidates.push({
        type:"remodel",
        desktopAction:"remodel",
        title:"Improve one of my older creations",
        reason:"Changing part of an old design may teach me a better way to build.",
        baseScore:0.51,
        targetX:state.x
      });
    }

    const mouse=world.mouse;
    if(mouse?.visible&&(mouse.down||(mouse.idleTime??999)<2.1)&&
      this.mouseCooldown<=0&&traits.curiosity>0.5) {
      candidates.push({
        type:"investigate",
        desktopAction:"mouse",
        title:"Investigate the mouse pointer",
        reason:"The pointer can change the world, so observing it may teach me something.",
        baseScore:0.44,
        targetX:clamp(mouse.x,24,world.width-24)
      });
    }

    const activeBuilder=actors.find(other=>other.id!==agent.id&&other.desktopMind?.goal?.type==="build"&&traits.sociability>0.3);
    if(activeBuilder) {
      candidates.push({
        type:"socialize",
        desktopAction:"visit",
        title:"Study "+(activeBuilder.definition?.name||activeBuilder.name||activeBuilder.id)+"'s work in progress",
        reason:"Watching a friend build may teach me a technique I can adapt in my own design.",
        baseScore:0.48+traits.curiosity*0.12,
        targetId:activeBuilder.id,
        targetX:activeBuilder.x
      });
    }

    const otherBuilds=(world.buildHistory||[]).filter(item=>item.owner!==agent.id);
    const latestOtherBuild=otherBuilds.slice().reverse().find(build=>
      actors.some(actor=>actor.id===build.owner)
    );
    if(latestOtherBuild&&traits.sociability>0.35) {
      const friend=actors.find(actor=>actor.id===latestOtherBuild.owner);
      if(friend) {
        candidates.push({
          type:"socialize",
          desktopAction:"visit",
          title:"Visit "+friend.name+"'s creation",
          reason:"I can learn by observing another character and sharing ideas.",
          baseScore:0.39,
          targetId:friend.id,
          targetX:friend.x
        });
      }
    }

    // Explore only application windows inside this simulation, never real OS files/apps.
    const appIcons=Array.from(document.querySelectorAll(".desktop-icon[data-open]"))
      .filter(icon=>icon.dataset.open!=="stickverse");
    const availableApp=appIcons
      .filter(icon=>(this.appVisitCooldowns.get(icon.dataset.open)||0)<=time)
      .sort((a,b)=>a.dataset.open.localeCompare(b.dataset.open))[0];
    if(availableApp) {
      const iconRect=availableApp.getBoundingClientRect();
      const desktopRect=document.querySelector("#desktop")?.getBoundingClientRect();
      candidates.push({
        type:"explore", desktopAction:"exploreApp",
        title:"Explore "+(availableApp.innerText||availableApp.dataset.open).trim(),
        reason:"I noticed an application shortcut I have not explored recently.",
        baseScore:0.31+(traits.curiosity||0.5)*0.18,
        appId:availableApp.dataset.open,
        targetX:desktopRect?iconRect.left-desktopRect.left+iconRect.width*0.5:state.x
      });
    }

    const result=this.decisionEngine.evaluate(agent,candidates,{
      emotions:brain.emotions,
      memory:brain.memory,
      learning:brain.learning,
      world:{time}
    });
    this.lastDecision=result;
    const chosen=result.chosen;
    if(!chosen) return false;

    const explanation=chosen.decision?.explanation||chosen.reason;
    this.remember(
      "decision",
      "I compared several possible actions and chose "+chosen.title.toLowerCase()+
        " because "+explanation+".",
      time
    );

    if(chosen.desktopAction==="remodel") {
      if(this.chooseDemolitionGoal(agent,state,world,time,storyWorld)) return true;
    } else if(chosen.desktopAction==="mouse") {
      this.goal={type:"mouse",elapsed:0,duration:1.1+Math.random()*0.9};
      this.remember("curiosity","I chose to investigate the mouse instead of ignoring it.",time);
      return true;
    } else if(chosen.desktopAction==="visit") {
      this.goal={type:"visit",targetId:chosen.targetId,elapsed:0,duration:1.5};
      this.remember("social","I chose to visit "+chosen.title.replace("Visit ","")+".",time);
      return true;
    } else if(chosen.desktopAction==="exploreApp") {
      this.goal={type:"app",appId:chosen.appId,phase:"approach",elapsed:0,duration:3.2,clicked:false};
      this.remember("curiosity","I decided to explore "+chosen.title+" on the simulated desktop.",time);
      return true;
    }

    if(chosen.desktopAction==="build") {
      this.chooseBuildGoal(agent,state,world,time);
      return true;
    }
    return false;
  }

  chooseNextAction(agent,state,actors,world,time,storyWorld) {
    if(this.chooseCognitiveAction(agent,state,actors,world,time,storyWorld)) return;
    // No meaningful reason to act: pause and observe instead of inventing a task.
    this.goal={type:"think",elapsed:0,duration:3.5+Math.random()*3.5};
    this.remember("reflection","I do not have a useful goal yet, so I will observe, compare ideas, and wait for something meaningful.",time);
  }

  stepMouseGoal(agent,state,world,dt,storyWorld) {
    const mouse=world.mouse;
    this.goal.elapsed+=dt;
    if(!mouse?.visible) {
      state.moveDir=0;
      state.gesture="think";
      state.label="WAITING FOR THE MOUSE";
    } else {
      const targetX=clamp(mouse.x,22,world.width-22);
      if(Math.abs(state.x-targetX)>34) {
        this.moveToward(state,targetX,"FOLLOWING THE CURSOR");
      } else {
        state.moveDir=0;
        state.facing=mouse.x>=state.x?1:-1;
        state.gesture="mouse";
        state.label="LOOKING AT THE CURSOR";
      }
      state.lookAt={x:mouse.x,y:mouse.y};
    }
    if(this.goal.elapsed>=this.goal.duration) {
      this.remember("learning","I learned that the mouse can point, pick things up, and change my desktop world.",storyWorld?.time||0);
      agent.brain?.learning?.reinforce("investigate",0.68);
      agent.brain?.memory?.remember("outcome","Investigated the mouse and learned from its actions",storyWorld?.time||0);
      this.goal=null;
      this.mouseCooldown=4;
      this.thinkTimer=0.8;
    }
  }

  stepVisitGoal(agent,state,actors,dt,storyWorld) {
    this.goal.elapsed+=dt;
    const friend=actors.find(other=>other.id===this.goal.targetId);
    if(!friend||this.goal.elapsed>this.goal.duration) {
      this.goal=null;
      this.thinkTimer=0.6;
      return;
    }
    if(Math.abs(state.x-friend.x)>34) {
      this.moveToward(state,friend.x+(state.x<friend.x?-25:25),"GOING TO SEE THE BUILD");
    } else {
      if(!this.goal.interactionRecorded) {
        this.goal.interactionRecorded=true;
        agent.brain?.relationships?.interact(friend.id,"friendly",0.045);
        agent.brain?.learning?.reinforce("socialize",0.68);
        agent.brain?.memory?.remember("relationship","Visited "+(friend.definition?.name||friend.name||friend.id)+" to study a desktop creation",storyWorld?.time||0);
      }
      state.moveDir=0;
      state.facing=friend.x>=state.x?1:-1;
      state.lookAt={x:friend.x,y:friend.y-34};
      state.gesture="wave";
      state.label="NICE BUILD!";
    }
  }

  stepAppGoal(agent,state,world,dt,storyWorld) {
    const goal=this.goal;
    goal.elapsed+=dt;
    const icon=document.querySelector('.desktop-icon[data-open="'+goal.appId+'"]');
    if(!icon) { this.goal=null; this.thinkTimer=0.8; return; }

    if(!goal.clicked) {
      const rect=icon.getBoundingClientRect();
      const root=document.querySelector("#desktop")?.getBoundingClientRect();
      const targetX=root?rect.left-root.left+rect.width*0.5:state.x;
      if(Math.abs(state.x-targetX)>24) {
        this.moveToward(state,targetX,"EXPLORING "+goal.appId.toUpperCase());
        return;
      }
      state.moveDir=0;
      state.facing=targetX>=state.x?1:-1;
      state.gesture="inspect";
      state.label="OPENING "+goal.appId.toUpperCase();
      // This click only opens a window inside the STICKVERSE simulation.
      icon.click();
      goal.clicked=true;
      goal.elapsed=0;
      this.appExplorations++;
      this.appVisitCooldowns.set(goal.appId,(storyWorld?.time||0)+38);
      this.remember("discovery","I opened "+goal.appId+" and began exploring its simulated window.",storyWorld?.time||0);
      this.emit(storyWorld,"explore",this.agent.definition.name+" explored the "+goal.appId+" desktop app.");
      this.save();
      return;
    }

    state.moveDir=0;
    state.gesture=goal.elapsed<1.1?"surprised":"inspect";
    state.label=goal.elapsed<1.1?"NEW PLACE!":"STUDYING THE WINDOW";
    if(goal.elapsed>=goal.duration) {
      this.remember("learning","I learned that desktop shortcuts open separate application spaces.",storyWorld?.time||0);
      agent.brain?.learning?.reinforce("investigate",0.55);
      agent.brain?.memory?.remember("discovery","Explored the "+goal.appId+" app window",storyWorld?.time||0);
      this.goal=null;
      this.thinkTimer=1.1;
    }
  }

  update(agent,state,actors,world,layout,dt,storyWorld) {
    state.buildTarget=null;
    state.breakTarget=null;
    state.lookAt=null;
    this.mouseCooldown=Math.max(0,this.mouseCooldown-dt);

    if(state.buildPulse) {
      state.buildPulse.time=Math.max(0,state.buildPulse.time-dt);
      if(state.buildPulse.time<=0) state.buildPulse=null;
    }
    if(state.breakBurst) {
      state.breakBurst.time=Math.max(0,state.breakBurst.time-dt);
      if(state.breakBurst.time<=0) state.breakBurst=null;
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
    this.perceiveMouse(agent,state,world,storyWorld?.time||0);

    if(state.draggedByMouse) {
      state.moveDir=0;
      state.gesture="surprised";
      state.label="THE MOUSE IS MOVING ME!";
      return;
    }

    if(!world.creativeUnlocked) {
      this.reachMinecraftIcon(agent,state,world,layout,storyWorld);
      return;
    }

    if(!state.hasCreativePower) {
      state.hasCreativePower=true;
      this.remember("discovery","I saw Minecraft get picked up. I can now create directly on the desktop too.",storyWorld?.time||0);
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
        this.thinkTimer=0.12;
      }
      return;
    }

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

    // Unlocking Creative Mode must not automatically alter the world.
    // Block experiments require a deliberate goal, never an automatic trigger.
    if(this.goal?.type==="experiment") {
      this.stepBlockExperiment(agent,state,world,dt,storyWorld);
      return;
    }

    this.thinkTimer-=dt;
    if(!this.goal&&this.thinkTimer<=0) {
      const firstStoryBuild=(world.buildHistory||[]).some(build=>build.owner==="second-coming");
      if(agent.id!=="second-coming"&&world.carrierId==="second-coming"&&!firstStoryBuild) {
        const protagonist=actors.find(other=>other.id==="second-coming");
        if(protagonist) {
          state.moveDir=0;
          state.gesture="inspect";
          state.label="WATCHING SECOND COMING";
          this.thinkTimer=0.9;
          return;
        }
      }
      this.chooseNextAction(agent,state,actors,world,storyWorld?.time||0,storyWorld);
    }

    if(this.goal?.type==="build") {
      this.stepBuild(agent,state,world,dt,storyWorld);
      return;
    }
    if(this.goal?.type==="demolish") {
      this.stepDemolition(agent,state,world,dt,storyWorld);
      return;
    }
    if(this.goal?.type==="mouse") {
      this.stepMouseGoal(agent,state,world,dt,storyWorld);
      return;
    }
    if(this.goal?.type==="app") {
      this.stepAppGoal(agent,state,world,dt,storyWorld);
      return;
    }
    if(this.goal?.type==="visit") {
      this.stepVisitGoal(agent,state,actors,dt,storyWorld);
      return;
    }
    if(this.goal?.type==="think") {
      this.goal.elapsed+=dt;
      state.moveDir=0;
      state.gesture="think";
      state.label="THINKING · OBSERVING · PLANNING";
      if(this.goal.elapsed>=this.goal.duration) {
        this.goal=null;
        this.thinkTimer=1.8+Math.random()*2.8;
      }
      return;
    }
    if(this.goal?.type==="showcase") {
      this.goal.elapsed+=dt;
      state.moveDir=0;
      state.gesture=agent.id==="green"?"wave":"celebrate";
      state.label="WHAT SHOULD I MAKE NEXT?";
      if(this.goal.elapsed>this.goal.duration) {
        this.goal=null;
        this.thinkTimer=0.4;
      }
      return;
    }

    // A mind always has a current intention: inspect, think, or react to the cursor.
    const mouse=world.mouse;
    state.moveDir=0;
    state.gesture=mouse?.visible?"inspect":"think";
    state.label=mouse?.visible?"WATCHING THE MOUSE":"PLANNING A NEW IDEA";
    if(mouse?.visible) state.lookAt={x:mouse.x,y:mouse.y};
  }

  get summary() {
    return {
      goal:this.goal?.name||this.goal?.type||"thinking",
      buildsCompleted:this.buildsCompleted,
      demolitionsCompleted:this.demolitionsCompleted,
      mouseInteractions:this.mouseInteractions,
      appExplorations:this.appExplorations,
      memories:this.memories.slice(-5),
      creativeMode:!!this.agent.hasCreativePower,
      mood:this.agent.brain?.emotions?.mood||"Thoughtful",
      decision:this.lastDecision?.chosen?.title||"Comparing possible actions",
      reason:this.lastDecision?.chosen?.decision?.explanation||"The character is evaluating its options.",
      alternatives:(this.lastDecision?.alternatives||[]).slice(0,2).map(item=>item.title)
    };
  }
}

function agentMessage(name,structure) {
  return name+" finished a new "+structure.toLowerCase()+"!";
}
