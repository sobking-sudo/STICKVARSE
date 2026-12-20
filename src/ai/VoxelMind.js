const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const countItems = inventory =>
  Object.values(inventory).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);

export class VoxelMind {
  constructor(agent) {
    this.agent = agent;
    this.storageKey = "stickverse.voxel-mind.v1." + agent.id;
    this.inventory = { dirt: 2, wood: 1, stone: 0, planks: 0, brick: 0 };
    this.memories = [];
    this.goal = null;
    this.thinkTimer = 1.1 + Math.random() * 0.7;
    this.sparCooldown = 8 + Math.random() * 10;
    this.buildCooldown = 0;
    this.lastGoalType = "";
    this.load();
    agent.voxelMind = this;
    agent.inventory = this.inventory;
  }

  load() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && saved.inventory) {
        this.inventory = { ...this.inventory, ...saved.inventory };
      }
      if (Array.isArray(saved?.memories)) this.memories = saved.memories.slice(-32);
    } catch (error) {
      this.memories = [];
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({
        inventory: this.inventory,
        memories: this.memories.slice(-32)
      }));
    } catch (error) {
      // Memory and inventory remain available for this session.
    }
    this.agent.inventory = this.inventory;
  }

  remember(kind, detail, time) {
    this.memories.push({ kind, detail, time: Number(time.toFixed(1)) });
    this.memories = this.memories.slice(-32);
    this.save();
  }

  chooseGoal(state, actors, voxelWorld) {
    const traits = this.agent.definition.traits;
    const inventoryCount = countItems(this.inventory);
    const candidates = [];
    const add = (type, score, reason) => {
      const repeats = this.memories.slice(-4).filter(item => item.kind === "goal:" + type).length;
      candidates.push({
        type,
        score: score - repeats * 0.13 + Math.random() * 0.035,
        reason
      });
    };

    const mineable = voxelWorld.findMineTarget(state.x, state.y, this.inventory);
    if (mineable && inventoryCount < 13) {
      const scarcity = Math.max(0, 5 - (this.inventory.wood || 0) - (this.inventory.stone || 0)) * 0.055;
      add("gather", 0.37 + traits.curiosity * 0.17 + traits.independence * 0.08 + scarcity,
        "I need materials before I can build something useful.");
    }

    if (inventoryCount >= 4 && this.buildCooldown <= 0) {
      add("build", 0.22 + traits.creativity * 0.32 + traits.inventiveness * 0.24 +
        Math.min(0.1, inventoryCount * 0.008),
        "I have enough blocks and want to create something of my own.");
    }

    if ((this.inventory.wood || 0) >= 2 || (this.inventory.stone || 0) >= 3) {
      add("craft", 0.28 + traits.inventiveness * 0.31,
        "I can turn raw materials into something more useful.");
    }

    const opponents = actors.filter(other => other.id !== state.id);
    const nearest = opponents.sort((a, b) =>
      Math.abs(a.x - state.x) - Math.abs(b.x - state.x)
    )[0];

    if (nearest && this.sparCooldown <= 0 && !(state.sparLockedUntil > 0) &&
        traits.competitiveness > 0.58 && traits.assertiveness > 0.48) {
      add("spar", 0.16 + traits.competitiveness * 0.31 +
        traits.assertiveness * 0.12 + (nearest.id === "red" ? 0.025 : 0),
        "A friendly skill contest could test my timing and reflexes.");
    }

    if (nearest && traits.protectiveness > 0.7) {
      add("defend", 0.24 + traits.protectiveness * 0.31,
        "I should stay near the others and watch the area.");
    }

    add("explore", 0.22 + traits.curiosity * 0.19 + traits.independence * 0.12,
      "I want to discover another part of this little world.");

    candidates.sort((a, b) => b.score - a.score);
    const choice = candidates[0] || {
      type: "explore",
      reason: "I am looking for a new idea."
    };
    this.goal = {
      type: choice.type,
      reason: choice.reason,
      elapsed: 0,
      progress: 0,
      count: 0,
      target: null,
      phase: 0,
      phaseTime: 0,
      round: 0,
      blueprint: null,
      blueprintIndex: 0,
      anchor: null,
      structure: null,
      targetId: nearest?.id || null
    };
    this.lastGoalType = choice.type;
    this.remember("goal:" + choice.type, choice.reason, this.agent.world?.time || 0);
    state.goalType = choice.type;
    return this.goal;
  }

  finishGoal(state, success, world, message) {
    const goal = this.goal;
    if (!goal) return;
    this.remember(success ? "success" : "reflection",
      message || (success ? "Completed " + goal.type : "Changed plan: " + goal.type),
      world?.time || 0);
    state.label = success ? "DONE" : "REPLAN";
    this.goal = null;
    this.thinkTimer = 1.1 + Math.random() * 1.1;
    state.moveDir = 0;
    state.gesture = "idle";
    if (goal.type === "build") this.buildCooldown = 14;
    if (goal.type === "spar") this.sparCooldown = 30 + Math.random() * 18;
  }

  update(agent, state, actors, voxelWorld, dt, storyWorld) {
    state.miningTarget = null;
    this.thinkTimer -= dt;
    this.sparCooldown = Math.max(0, this.sparCooldown - dt);
    this.buildCooldown = Math.max(0, this.buildCooldown - dt);

    if (state.reactionTimer > 0 && !state.combatOwner) {
      state.reactionTimer = Math.max(0, state.reactionTimer - dt);
      state.moveDir = 0;
      state.gesture = state.reactionGesture || "dodge";
      state.gestureTime = state.reactionTimer;
      return;
    }

    if (!this.goal && this.thinkTimer <= 0) {
      this.chooseGoal(state, actors, voxelWorld);
      if (storyWorld) storyWorld.emit("voxel", agent.definition.name + " decided to " + this.goal.type + ".", agent.id);
    }

    if (!this.goal) {
      state.moveDir = 0;
      state.label = "THINKING";
      state.gesture = "think";
      return;
    }

    const goal = this.goal;
    goal.elapsed += dt;
    state.goalType = goal.type;
    state.targetX = state.x;
    state.moveDir = 0;
    state.label = goal.type.toUpperCase();

    if (goal.type === "gather") {
      this.stepGather(state, voxelWorld, dt, storyWorld);
    } else if (goal.type === "build") {
      this.stepBuild(state, voxelWorld, dt, storyWorld);
    } else if (goal.type === "craft") {
      goal.progress += dt;
      state.gesture = "craft";
      state.label = "CRAFTING";
      if (goal.progress > 0.85) {
        const result = voxelWorld.craft(this.inventory);
        if (result) {
          this.remember("craft", "Made " + result.amount + " " + result.output + ".", storyWorld?.time || 0);
          this.finishGoal(state, true, storyWorld, "Crafted " + result.output + ".");
        } else {
          this.finishGoal(state, false, storyWorld, "The recipe no longer had enough materials.");
        }
      }
    } else if (goal.type === "spar") {
      this.stepSpar(state, actors, dt, storyWorld);
    } else if (goal.type === "defend") {
      const partner = actors.find(other => other.id === goal.targetId);
      if (!partner) {
        this.finishGoal(state, false, storyWorld, "I could not find my teammate.");
      } else {
        const targetX = partner.x + (state.x < partner.x ? -38 : 38);
        state.targetX = targetX;
        state.moveDir = Math.abs(targetX - state.x) < 8 ? 0 : Math.sign(targetX - state.x);
        state.gesture = state.moveDir ? "walk" : "guard";
        state.label = state.moveDir ? "MOVING TO HELP" : "GUARDING";
        if (goal.elapsed > 5.5) this.finishGoal(state, true, storyWorld, "Stayed close and watched over the group.");
      }
    } else if (goal.type === "explore") {
      if (goal.targetX == null) {
        const direction = Math.random() < 0.5 ? -1 : 1;
        goal.targetX = clamp(state.x + direction * (100 + Math.random() * 180),
          voxelWorld.leftBound || 35, voxelWorld.rightBound || 5000);
      }
      state.targetX = goal.targetX;
      state.moveDir = Math.abs(state.targetX - state.x) < 10 ? 0 : Math.sign(state.targetX - state.x);
      state.gesture = state.moveDir ? "walk" : "inspect";
      if (goal.elapsed > 4.2) this.finishGoal(state, true, storyWorld, "Explored a new section of the desktop world.");
    }
  }

  stepGather(state, voxelWorld, dt, storyWorld) {
    const goal = this.goal;
    if (!goal.target || !voxelWorld.hasBlock(goal.target.gx, goal.target.gy)) {
      goal.target = voxelWorld.findMineTarget(state.x, state.y, this.inventory);
      goal.progress = 0;
    }
    const target = goal.target;
    if (!target) {
      this.finishGoal(state, goal.count > 0, storyWorld,
        goal.count > 0 ? "Collected useful blocks." : "No reachable blocks were nearby.");
      return;
    }

    const side = state.x <= target.x ? -1 : 1;
    const standX = target.x + side * (voxelWorld.tile * 0.5 + state.width * 0.5 + 2);
    state.targetX = standX;
    if (Math.abs(state.x - standX) > 7) {
      state.moveDir = Math.sign(standX - state.x);
      if (state.grounded && state.jumpCooldown <= 0 &&
          voxelWorld.hasObstacleOnPath(state, standX)) {
        state.jumpRequested = true;
        state.label = "JUMPING OVER BLOCKS";
      }
      state.gesture = "walk";
      state.label = "COLLECT " + target.type.toUpperCase();
      return;
    }

    state.moveDir = 0;
    const handY = state.y - 30;
    if (Math.abs(handY - target.y) > 105 && state.grounded && state.jumpCooldown <= 0) {
      state.jumpRequested = true;
      state.label = "REACHING";
      return;
    }

    state.gesture = "mine";
    state.label = "MINING " + target.type.toUpperCase();
    goal.progress += dt;
    state.miningTarget = {
      x: target.x,
      y: target.y,
      progress: clamp(goal.progress / 0.95, 0, 1)
    };
    if (goal.progress > 0.95) {
      const drop = voxelWorld.mine(target.gx, target.gy, this.inventory);
      if (drop) {
        goal.count += 1;
        this.remember("resource", "Collected " + drop + " from the shared world.", storyWorld?.time || 0);
      }
      goal.target = null;
      goal.progress = 0;
      this.save();
      if (goal.count >= 2 || countItems(this.inventory) >= 16) {
        this.finishGoal(state, true, storyWorld, "Collected materials for future building.");
      }
    }
  }

  stepBuild(state, voxelWorld, dt, storyWorld) {
    const goal = this.goal;
    if (!goal.blueprint) {
      const traits = this.agent.definition.traits;
      const kind = traits.creativity + traits.inventiveness > 1.55 && countItems(this.inventory) >= 7 ? "arch" : "wall";
      goal.blueprint = voxelWorld.makeBlueprint(kind);
      goal.structure = kind === "arch" ? "ARCH" : "WALL";
      goal.anchor = voxelWorld.findBuildAnchor(state.x, goal.blueprint);
      goal.side = state.x < voxelWorld.gridXToScreen(goal.anchor || 2) ? -1 : 1;
      goal.width = Math.max(...goal.blueprint.map(cell => cell.x)) + 1;
      if (goal.anchor == null || countItems(this.inventory) < goal.blueprint.length) {
        this.finishGoal(state, false, storyWorld, "I could not find a clear place or enough blocks to build.");
        return;
      }
    }

    if (goal.blueprintIndex >= goal.blueprint.length) {
      this.finishGoal(state, true, storyWorld, "Built a " + goal.structure + " from collected blocks.");
      return;
    }

    const cell = goal.blueprint[goal.blueprintIndex];
    const gx = goal.anchor + cell.x;
    const gy = cell.y;
    const blockX = voxelWorld.gridXToScreen(gx);
    const standX = goal.side < 0
      ? voxelWorld.gridXToScreen(goal.anchor) - voxelWorld.tile * 0.5 - state.width * 0.5 - 3
      : voxelWorld.gridXToScreen(goal.anchor + goal.width - 1) +
        voxelWorld.tile * 0.5 + state.width * 0.5 + 3;

    state.targetX = standX;
    if (Math.abs(state.x - standX) > 8) {
      state.moveDir = Math.sign(standX - state.x);
      if (state.grounded && state.jumpCooldown <= 0 &&
          voxelWorld.hasObstacleOnPath(state, standX)) {
        state.jumpRequested = true;
        state.label = "JUMPING TO BUILD";
      }
      state.gesture = "walk";
      state.label = "BUILDING " + goal.structure;
      return;
    }

    const blockY = voxelWorld.gridYToScreen(gy);
    if (Math.abs((state.y - 30) - blockY) > 112 && state.grounded && state.jumpCooldown <= 0) {
      state.jumpRequested = true;
      state.label = "JUMP TO BUILD";
      return;
    }

    state.moveDir = 0;
    state.gesture = "build";
    state.label = "PLACING BLOCK";
    goal.progress += dt;
    if (goal.progress > 0.48) {
      const material = ["planks", "wood", "brick", "stone", "dirt"]
        .find(type => (this.inventory[type] || 0) > 0);
      if (!material || !voxelWorld.place(gx, gy, material)) {
        this.finishGoal(state, false, storyWorld, "The next block could not be placed.");
        return;
      }
      this.inventory[material] -= 1;
      this.save();
      state.buildPulse = { x: blockX, y: blockY, time: 0.42 };
      goal.blueprintIndex += 1;
      goal.progress = 0;
      state.combatFlash = 0.08;
      this.remember("build", "Placed a " + material + " block.", storyWorld?.time || 0);
    }
  }

  stepSpar(state, actors, dt, storyWorld) {
    const goal = this.goal;
    const opponent = actors.find(other => other.id === goal.targetId);
    if (!opponent) {
      this.finishGoal(state, false, storyWorld, "The sparring partner left.");
      return;
    }

    if (opponent.sparLockedUntil > 0 && opponent.sparPartner !== this.agent.id) {
      this.finishGoal(state, false, storyWorld, "Another sparring match already started nearby.");
      return;
    }
    const gap = opponent.x - state.x;
    const standX = opponent.x - Math.sign(gap || 1) * 34;
    if (Math.abs(gap) > 58) {
      state.targetX = standX;
      state.moveDir = Math.sign(standX - state.x);
      state.gesture = "walk";
      state.label = "APPROACHING " + opponent.name.toUpperCase();
      return;
    }

    const phases = [
      { duration: 0.34, own: "windup", other: "guard", label: "FEINT" },
      { duration: 0.17, own: "strike", other: "dodge", label: "QUICK STRIKE" },
      { duration: 0.30, own: "recover", other: "stagger", label: "RESET" },
      { duration: 0.28, own: "dodge", other: "windup", label: "COUNTER WINDUP" },
      { duration: 0.17, own: "stagger", other: "strike", label: "COUNTER" },
      { duration: 0.34, own: "recover", other: "recover", label: "RESET" }
    ];
    const phase = phases[goal.phase];
    state.moveDir = 0;
    state.gesture = phase.own;
    state.label = phase.label;
    opponent.reactionTimer = Math.max(opponent.reactionTimer || 0, phase.duration);
    opponent.reactionGesture = phase.other;
    opponent.combatOwner = false;
    opponent.sparLockedUntil = Math.max(opponent.sparLockedUntil || 0, phase.duration + 0.08);
    opponent.sparPartner = this.agent.id;
    opponent.label = phase.other.toUpperCase();
    opponent.facing = -state.facing;

    goal.phaseTime += dt;
    if ((goal.phase === 1 || goal.phase === 4) && !goal.hitApplied) {
      goal.hitApplied = true;
      const direction = Math.sign(opponent.x - state.x) || 1;
      if (goal.phase === 1) {
        opponent.vx += direction * 72;
        opponent.combatFlash = 0.25;
        state.combatFlash = 0.2;
      } else {
        state.vx -= direction * 68;
        state.combatFlash = 0.25;
        opponent.combatFlash = 0.2;
      }
      this.remember("spar", "Completed a clean, non-lethal back-and-forth training exchange.", storyWorld?.time || 0);
    }

    if (goal.phaseTime >= phase.duration) {
      goal.phaseTime = 0;
      goal.phase = (goal.phase + 1) % phases.length;
      goal.hitApplied = false;
      if (goal.phase === 0) goal.round += 1;
    }

    if (goal.round >= 2) {
      state.sparWins = (state.sparWins || 0) + 1;
      this.finishGoal(state, true, storyWorld, "Finished a two-round friendly sparring match.");
    }
  }

  get summary() {
    return {
      goal: this.goal?.type || "thinking",
      inventory: { ...this.inventory },
      memories: this.memories.slice(-5)
    };
  }
}
