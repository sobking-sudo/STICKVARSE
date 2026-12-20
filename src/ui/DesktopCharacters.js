import { DesktopPhysics } from "./DesktopPhysics.js";
import { VoxelWorld } from "../world/VoxelWorld.js";
import { VoxelMind } from "../ai/VoxelMind.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class DesktopCharacters {
  constructor(root) {
    this.root = root;
    this.canvas = document.createElement("canvas");
    this.canvas.id = "desktopActors";
    Object.assign(this.canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      pointerEvents: "none",
      zIndex: "18"
    });
    root.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.physics = new DesktopPhysics(root);
    this.voxels = new VoxelWorld();
    this.states = new Map();
    this.clock = 0;
    this.spawnIndex = 0;
    this.nextSpawnAt = 0.65;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
    this.layout = null;

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(root);
    this.resize();

    // A click near a character gives it a small, playful physical reaction.
    root.addEventListener("pointerdown", event => this.handlePointer(event));
  }

  resize() {
    const rect = this.root.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  localRect(element) {
    const rootRect = this.root.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      left: rect.left - rootRect.left,
      right: rect.right - rootRect.left,
      top: rect.top - rootRect.top,
      bottom: rect.bottom - rootRect.top,
      width: rect.width,
      height: rect.height
    };
  }

  collectLayout() {
    const rootRect = this.root.getBoundingClientRect();
    const stage = document.querySelector("#stage");
    const stageRect = stage ? this.localRect(stage) : null;
    const platforms = [];
    const stageFloor = stageRect && stageRect.height > 30
      ? stageRect.top + stageRect.height * 0.83
      : this.height * 0.55;

    if (stageRect && stageRect.width > 30 && stageRect.height > 30) {
      platforms.push({
        id: "stage-floor",
        left: stageRect.left + 4,
        right: stageRect.right - 4,
        y: stageFloor
      });
    }

    document.querySelectorAll(".dashboard .panel").forEach((panel, index) => {
      const rect = this.localRect(panel);
      if (rect.width > 65 && rect.height > 20 &&
          rect.top < this.height - 38 && rect.bottom > 0) {
        platforms.push({
          id: "panel-" + index,
          left: rect.left + 3,
          right: rect.right - 3,
          y: rect.top
        });
      }
    });

    document.querySelectorAll(".window:not([hidden]) .window-titlebar").forEach((bar, index) => {
      const rect = this.localRect(bar);
      if (rect.width > 90 && rect.height > 10 &&
          rect.top < this.height - 40 && rect.bottom > 0) {
        platforms.push({
          id: "titlebar-" + index,
          left: rect.left + 4,
          right: rect.right - 4,
          y: rect.bottom
        });
      }
    });

    document.querySelectorAll(".desktop-icon").forEach((icon, index) => {
      const rect = this.localRect(icon);
      if (rect.width > 30 && rect.bottom > 0 && rect.top < this.height - 46) {
        platforms.push({
          id: "icon-" + index,
          left: rect.left + 3,
          right: rect.right - 3,
          y: rect.bottom - 2
        });
      }
    });

    const taskbar = document.querySelector(".taskbar");
    const taskbarRect = taskbar ? this.localRect(taskbar) : null;
    const floorY = taskbarRect ? taskbarRect.top : this.height - 46;
    platforms.push({
      id: "desktop-floor",
      left: 0,
      right: this.width,
      y: floorY
    });

    return { stage: stageRect, stageFloor, platforms, rootRect };
  }

  spawn(agents) {
    if (!this.layout || !this.layout.stage) return;
    const choices = agents.filter(agent => !agent.desktopRoaming);
    if (!choices.length) return;

    const agent = choices[0];
    const stage = this.layout.stage;
    const side = this.spawnIndex % 2 === 0 ? -1 : 1;
    const x = side < 0 ? stage.left + 18 : stage.right - 18;
    const y = this.layout.stageFloor;

    agent.desktopRoaming = true;
    this.states.set(agent.id, {
      id: agent.id,
      name: agent.definition.name,
      x,
      y,
      vx: side * 22,
      vy: 0,
      width: 17,
      height: 57,
      grounded: true,
      platformId: "stage-floor",
      moveDir: side,
      maxSpeed: 132 + (agent.definition.traits.independence || 0.5) * 42,
      jumpPower: 525 + (agent.definition.traits.assertiveness || 0.5) * 35,
      jumpRequested: false,
      jumpCooldown: 0,
      targetX: x + side * 150,
      age: 0,
      animationTime: Math.random() * 4,
      facing: side,
      gesture: "walk",
      gestureTime: 0,
      landPulse: 0,
      dust: 0,
      nextHop: 3 + Math.random() * 3,
      goalType: "thinking",
      label: "AWAKENING",
      actionProgress: 0,
      reactionTimer: 0,
      reactionGesture: "dodge",
      sparLockedUntil: 0,
      combatFlash: 0,
      sparWins: 0
    });

    this.spawnIndex += 1;
    this.nextSpawnAt = this.clock + (this.spawnIndex < agents.length ? 2.1 : 999999);
  }

  update(dt, agents, storyWorld) {
    if (!agents || !agents.length) return;
    this.clock += dt;
    this.layout = this.collectLayout();

    // Each character gets its own persistent voxel mind and inventory.
    for (const agent of agents) {
      if (!agent.voxelMind) new VoxelMind(agent);
    }

    this.voxels.configure(this.layout.stage, this.layout.stageFloor);

    if (this.clock >= this.nextSpawnAt && this.states.size < agents.length) {
      this.spawn(agents);
    }

    const actorStates = Array.from(this.states.values());
    for (const state of actorStates) {
      const agent = agents.find(item => item.id === state.id);
      if (!agent) {
        this.states.delete(state.id);
        continue;
      }

      state.age += dt;
      state.animationTime += dt;
      state.nextHop -= dt;
      if (state.buildPulse) {
        state.buildPulse.time = Math.max(0, state.buildPulse.time - dt);
        if (state.buildPulse.time <= 0) state.buildPulse = null;
      }

      agent.voxelMind.update(agent, state, actorStates, this.voxels, dt, storyWorld);

      if (Math.abs(state.moveDir || 0) > 0.01) {
        state.facing = Math.sign(state.moveDir);
      }

      // Curious characters occasionally hop while exploring, not while mining or placing blocks.
      if (state.grounded && state.nextHop <= 0 &&
          (state.goalType === "explore" || state.goalType === "defend")) {
        if (Math.random() < 0.22 + (agent.definition.traits.curiosity || 0.5) * 0.24) {
          state.jumpRequested = true;
          state.label = "HOP!";
        }
        state.nextHop = 3.5 + Math.random() * 4.5;
      }
    }

    const platforms = [
      ...this.layout.platforms,
      ...this.voxels.getPlatforms()
    ];
    this.physics.update(actorStates, platforms, dt, this.voxels.getSolids());

    for (const state of actorStates) {
      if (state.grounded && state.gesture === "fall") state.gesture = "land";
      if (state.gesture === "land" && state.gestureTime <= 0) {
        state.gesture = Math.abs(state.vx) > 18 ? "walk" : "idle";
      }
    }
  }

  handlePointer(event) {
    if (event.target && event.target.closest &&
        event.target.closest("button, input, textarea, select, .window-titlebar, .window-controls")) {
      return;
    }

    const rootRect = this.root.getBoundingClientRect();
    const x = event.clientX - rootRect.left;
    const y = event.clientY - rootRect.top;

    for (const state of this.states.values()) {
      if (Math.abs(state.x - x) < 19 && Math.abs((state.y - 28) - y) < 36) {
        state.vy = -390;
        state.grounded = false;
        state.platformId = null;
        state.gesture = "surprised";
        state.gestureTime = 0.55;
        state.label = "HEY!";
        return;
      }
    }
  }

  drawSegment(ctx, a, b, width) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  drawCharacter(ctx, agent, state) {
    const speed = Math.abs(state.vx);
    const moving = state.grounded && speed > 16;
    const phase = state.animationTime * (7 + speed * 0.035);
    const stride = moving ? Math.sin(phase) * Math.min(11, 4 + speed * 0.045) : 0;
    const idle = Math.sin(state.animationTime * 2.1) * 1.1;
    const airborne = !state.grounded;
    const jumping = airborne && state.vy < -30;
    const falling = airborne && state.vy >= -30;
    const landing = state.landPulse;
    const king = agent.id === "king-orange";
    const color = agent.definition.color;
    const lineWidth = king ? 4.8 : 3.7;
    const lean = clamp(state.vx / 520, -0.22, 0.22);
    const crouch = landing * 3.5 + (state.gesture === "guard" ? 2.5 : 0);
    const headY = -51 + idle + crouch * 0.35;

    ctx.save();
    ctx.translate(state.x, state.y);
    ctx.scale(state.facing || 1, 1);
    const poseLean = state.gesture === "dodge" ? -0.3
      : state.gesture === "stagger" ? 0.32
      : state.gesture === "strike" ? 0.12 : 0;
    ctx.rotate(lean * (airborne ? 1.15 : 0.7) + poseLean);

    ctx.fillStyle = "rgba(4, 10, 20, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, 2, 10 + Math.min(12, speed * 0.035), 3.1, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.dust > 0.03) {
      ctx.globalAlpha = state.dust * 0.48;
      ctx.strokeStyle = "rgba(220,235,250,0.8)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i += 1) {
        const side = i % 2 ? -1 : 1;
        ctx.beginPath();
        ctx.arc(side * (7 + i * 4), -2, 3 + i * 2, Math.PI * 1.05, Math.PI * 1.8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;

    const neck = { x: 0, y: -43 + crouch };
    const chest = { x: -lean * 7, y: -34 + crouch };
    const hip = { x: -lean * 10, y: -22 + crouch };

    ctx.beginPath();
    ctx.arc(0, headY, king ? 8.2 : 7.2, 0, Math.PI * 2);
    ctx.stroke();
    this.drawSegment(ctx, neck, chest, lineWidth * 0.92);
    this.drawSegment(ctx, chest, hip, lineWidth * 1.04);

    if (king) {
      ctx.strokeStyle = "#ffd28a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, headY - 7);
      ctx.lineTo(-4, headY - 15);
      ctx.lineTo(0, headY - 10);
      ctx.lineTo(4, headY - 15);
      ctx.lineTo(5, headY - 7);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
    }

    const leftShoulder = { x: -3, y: -40 + crouch };
    const rightShoulder = { x: 3, y: -40 + crouch };
    let leftElbow;
    let rightElbow;
    let leftHand;
    let rightHand;

    if (jumping || falling || state.gesture === "surprised") {
      const spread = falling ? 15 : 10;
      leftElbow = { x: -13 - spread * 0.25, y: -54 };
      rightElbow = { x: 13 + spread * 0.25, y: -54 };
      leftHand = { x: -21 - spread * 0.35, y: -65 };
      rightHand = { x: 21 + spread * 0.35, y: -65 };
    } else if (state.gesture === "wave") {
      leftElbow = { x: -13, y: -30 };
      leftHand = { x: -20, y: -18 };
      rightElbow = { x: 12, y: -52 };
      rightHand = { x: 16, y: -66 + Math.sin(state.animationTime * 14) * 3 };
    } else if (state.gesture === "mine") {
      leftElbow = { x: -13, y: -31 };
      leftHand = { x: -18, y: -17 };
      rightElbow = { x: 15, y: -48 };
      rightHand = { x: 23, y: -60 + Math.sin(state.animationTime * 13) * 3 };
    } else if (state.gesture === "build") {
      leftElbow = { x: -12, y: -34 };
      leftHand = { x: -20, y: -27 };
      rightElbow = { x: 14, y: -36 };
      rightHand = { x: 25, y: -32 + Math.sin(state.animationTime * 9) * 2 };
    } else if (state.gesture === "craft") {
      leftElbow = { x: -10, y: -28 };
      leftHand = { x: -5, y: -20 };
      rightElbow = { x: 10, y: -28 };
      rightHand = { x: 5, y: -20 };
    } else if (state.gesture === "guard") {
      leftElbow = { x: -14, y: -47 };
      leftHand = { x: -4, y: -38 };
      rightElbow = { x: 14, y: -47 };
      rightHand = { x: 5, y: -38 };
    } else if (state.gesture === "windup") {
      leftElbow = { x: -13, y: -28 };
      leftHand = { x: -19, y: -17 };
      rightElbow = { x: 19, y: -31 };
      rightHand = { x: 28, y: -48 };
    } else if (state.gesture === "strike") {
      leftElbow = { x: -13, y: -31 };
      leftHand = { x: -18, y: -17 };
      rightElbow = { x: 19, y: -42 };
      rightHand = { x: 34, y: -46 };
    } else if (state.gesture === "dodge") {
      leftElbow = { x: -20, y: -50 };
      leftHand = { x: -28, y: -63 };
      rightElbow = { x: 15, y: -25 };
      rightHand = { x: 23, y: -12 };
    } else if (state.gesture === "stagger") {
      leftElbow = { x: -20, y: -48 };
      leftHand = { x: -29, y: -55 };
      rightElbow = { x: 20, y: -46 };
      rightHand = { x: 29, y: -52 };
    } else if (state.gesture === "create" || state.gesture === "inspect") {
      leftElbow = { x: -13, y: -30 };
      leftHand = { x: -17, y: -25 };
      rightElbow = { x: 12, y: -50 };
      rightHand = { x: 18, y: -55 };
    } else {
      const armSwing = moving ? -stride * 0.78 : Math.sin(state.animationTime * 1.6) * 1.4;
      leftElbow = { x: -11 + armSwing * 0.38, y: -29 };
      rightElbow = { x: 11 - armSwing * 0.38, y: -29 };
      leftHand = { x: -13 + armSwing, y: -16 + Math.abs(stride) * 0.12 };
      rightHand = { x: 13 - armSwing, y: -16 + Math.abs(stride) * 0.12 };
    }

    this.drawSegment(ctx, leftShoulder, leftElbow, lineWidth * 0.9);
    this.drawSegment(ctx, leftElbow, leftHand, lineWidth * 0.82);
    this.drawSegment(ctx, rightShoulder, rightElbow, lineWidth * 0.9);
    this.drawSegment(ctx, rightElbow, rightHand, lineWidth * 0.82);

    if (state.gesture === "mine") {
      ctx.strokeStyle = "#dbe7f5";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(rightHand.x - 7, rightHand.y + 4);
      ctx.lineTo(rightHand.x + 8, rightHand.y - 11);
      ctx.moveTo(rightHand.x + 2, rightHand.y - 5);
      ctx.lineTo(rightHand.x + 11, rightHand.y - 5);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
    } else if (state.gesture === "build") {
      ctx.fillStyle = "#c28b50";
      ctx.fillRect(rightHand.x - 4, rightHand.y - 4, 9, 9);
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.lineWidth = 1;
      ctx.strokeRect(rightHand.x - 4, rightHand.y - 4, 9, 9);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
    }

    const leftHip = { x: hip.x - 3, y: -22 + crouch };
    const rightHip = { x: hip.x + 3, y: -22 + crouch };
    let leftKnee;
    let rightKnee;
    let leftFoot;
    let rightFoot;

    if (jumping || falling) {
      leftKnee = { x: -10 - stride * 0.2, y: -10 };
      rightKnee = { x: 10 + stride * 0.2, y: -13 };
      leftFoot = { x: -15 - stride * 0.2, y: -4 };
      rightFoot = { x: 15 + stride * 0.2, y: -7 };
    } else if (state.gesture === "sit") {
      leftKnee = { x: -12, y: -9 };
      rightKnee = { x: 12, y: -9 };
      leftFoot = { x: -19, y: -2 };
      rightFoot = { x: 19, y: -2 };
    } else if (state.gesture === "dodge") {
      leftKnee = { x: -13, y: -10 };
      rightKnee = { x: 9, y: -15 };
      leftFoot = { x: -19, y: -2 };
      rightFoot = { x: 15, y: -3 };
    } else if (state.gesture === "strike") {
      leftKnee = { x: -4, y: -12 };
      rightKnee = { x: 12, y: -10 };
      leftFoot = { x: -4, y: -1 };
      rightFoot = { x: 21, y: -1 };
    } else {
      leftKnee = { x: -5 + stride * 0.42, y: -11 + crouch * 0.2 };
      rightKnee = { x: 5 - stride * 0.42, y: -11 + crouch * 0.2 };
      leftFoot = { x: -7 + stride, y: -1 };
      rightFoot = { x: 7 - stride, y: -1 };
    }

    this.drawSegment(ctx, leftHip, leftKnee, lineWidth);
    this.drawSegment(ctx, leftKnee, leftFoot, lineWidth * 0.93);
    this.drawSegment(ctx, rightHip, rightKnee, lineWidth);
    this.drawSegment(ctx, rightKnee, rightFoot, lineWidth * 0.93);

    ctx.shadowBlur = 0;
    ctx.restore();

    if (state.gesture === "strike" || state.combatFlash > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.max(state.combatFlash || 0, state.gesture === "strike" ? 0.55 : 0);
      ctx.strokeStyle = "#fff0b0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(state.x + (state.facing || 1) * 22, state.y - 44, 9 + (1 - (state.combatFlash || 0)) * 5, -0.8, 0.8);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = "bold 10px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(8, 16, 28, 0.92)";
    ctx.strokeText(agent.definition.name, state.x, state.y - 72);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(agent.definition.name, state.x, state.y - 72);

    if (state.label) {
      ctx.font = "8px Segoe UI, Arial";
      ctx.fillStyle = "rgba(230,241,255,0.92)";
      ctx.fillText(state.label, state.x, state.y - 84);
    }
  }

  drawVoxelActions(ctx) {
    for (const state of this.states.values()) {
      if (state.miningTarget) {
        const target = state.miningTarget;
        const amount = target.progress;
        ctx.save();
        ctx.globalAlpha = 0.2 + amount * 0.62;
        ctx.strokeStyle = "#17202a";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(target.x - 6, target.y - 5);
        ctx.lineTo(target.x - 1, target.y - 1);
        ctx.lineTo(target.x - 4, target.y + 5);
        ctx.moveTo(target.x - 1, target.y - 1);
        ctx.lineTo(target.x + 4, target.y - 4);
        if (amount > 0.45) {
          ctx.moveTo(target.x + 1, target.y - 1);
          ctx.lineTo(target.x + 5, target.y + 5);
        }
        if (amount > 0.78) {
          ctx.moveTo(target.x - 4, target.y + 5);
          ctx.lineTo(target.x + 2, target.y + 7);
          ctx.lineTo(target.x + 5, target.y + 5);
        }
        ctx.stroke();
        ctx.restore();
      }

      if (state.buildPulse && state.buildPulse.time > 0) {
        const pulse = state.buildPulse.time / 0.42;
        ctx.save();
        ctx.globalAlpha = pulse * 0.65;
        ctx.strokeStyle = "#ffe3a3";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(state.buildPulse.x, state.buildPulse.y, 5 + (1 - pulse) * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  drawHotbar(ctx, agent) {
    if (!this.layout?.stage || !agent) return;
    const stage = this.layout.stage;
    const inventory = agent.voxelMind?.inventory || agent.inventory || {};
    const slots = ["wood", "stone", "dirt", "planks", "brick"];
    const colors = {
      wood: "#a97848",
      stone: "#929da8",
      dirt: "#966744",
      planks: "#c99a5d",
      brick: "#b86a5f"
    };
    const x = stage.left + 12;
    const y = stage.top + 12;

    ctx.save();
    ctx.fillStyle = "rgba(7,13,24,0.82)";
    ctx.strokeStyle = "rgba(190,214,242,0.24)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, 196, 48, 7);
    ctx.fill();
    ctx.stroke();

    ctx.font = "bold 8px Segoe UI, Arial";
    ctx.fillStyle = "#dce8f8";
    ctx.textAlign = "left";
    const goal = agent.voxelMind?.summary.goal || "thinking";
    ctx.fillText(agent.definition.name.toUpperCase() + "  ·  " + goal.toUpperCase(), x + 8, y + 11);

    slots.forEach((type, index) => {
      const sx = x + 7 + index * 36;
      const sy = y + 17;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(sx, sy, 31, 25);
      ctx.strokeStyle = "rgba(220,235,255,0.15)";
      ctx.strokeRect(sx + 0.5, sy + 0.5, 30, 24);
      ctx.fillStyle = colors[type];
      ctx.fillRect(sx + 5, sy + 5, 10, 10);
      ctx.fillStyle = "rgba(255,255,255,0.23)";
      ctx.fillRect(sx + 5, sy + 5, 10, 2);
      ctx.font = "bold 8px Segoe UI, Arial";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "right";
      ctx.fillText(String(inventory[type] || 0), sx + 27, sy + 19);
    });
    ctx.restore();
  }

  render(agents, selected) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (this.layout?.stage) this.voxels.render(ctx, this.layout.stage);
    this.drawVoxelActions(ctx);

    for (const [id, state] of this.states) {
      const agent = agents.find(item => item.id === id);
      if (agent) this.drawCharacter(ctx, agent, state);
    }

    const activeSelected = selected || agents.find(agent => this.states.has(agent.id)) || agents[0];
    this.drawHotbar(ctx, activeSelected);
  }
}
