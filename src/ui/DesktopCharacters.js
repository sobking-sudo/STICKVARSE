import { DesktopPhysics } from "./DesktopPhysics.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const approach = (value, target, amount) =>
  value + (target - value) * Math.min(1, amount);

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
      zIndex: "25"
    });
    root.appendChild(this.canvas);
    this.ctx = this.canvas.getContext("2d");
    this.physics = new DesktopPhysics(root);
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

    // Clicking near a character gives it a physical reaction without blocking desktop controls.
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

    if (stageRect && stageRect.width > 30 && stageRect.height > 30) {
      // The painted ground inside the STICKVERSE canvas is a real walkable surface.
      platforms.push({
        id: "stage-floor",
        left: stageRect.left + 4,
        right: stageRect.right - 4,
        y: stageRect.top + stageRect.height * 0.83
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

    return {
      stage: stageRect,
      stageFloor: stageRect
        ? stageRect.top + stageRect.height * 0.83
        : this.height * 0.55,
      platforms,
      rootRect
    };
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
      x,
      y,
      vx: side * 28,
      vy: 0,
      width: 17,
      height: 57,
      grounded: true,
      platformId: "stage-floor",
      moveDir: side,
      maxSpeed: 142 + (agent.definition.traits.independence || 0.5) * 36,
      jumpPower: 525 + (agent.definition.traits.assertiveness || 0.5) * 35,
      jumpRequested: false,
      jumpCooldown: 0,
      targetX: x + side * 155,
      planTimer: 2.7,
      age: 0,
      animationTime: Math.random() * 4,
      facing: side,
      gesture: "walk",
      gestureTime: 0,
      landPulse: 0,
      dust: 0,
      nextHop: 2.2 + Math.random() * 2.5,
      nextDecision: 1.2,
      goalType: "",
      label: "ESCAPING"
    });

    this.spawnIndex += 1;
    this.nextSpawnAt = this.clock + (this.spawnIndex < agents.length ? 2.3 : 999999);
  }

  currentPlatform(state) {
    if (!this.layout) return null;
    return this.layout.platforms.find(platform =>
      platform.id === state.platformId &&
      state.x + state.width * 0.5 > platform.left &&
      state.x - state.width * 0.5 < platform.right
    ) || null;
  }

  choosePlan(agent, state, agents) {
    const goal = agent.brain && agent.brain.activeGoal;
    const type = goal ? goal.type : "explore";
    state.goalType = type;
    state.planTimer = 2.4 + Math.random() * 2.8;
    state.gesture = "idle";
    state.gestureTime = 0;
    const platform = this.currentPlatform(state);
    const left = platform ? platform.left + 22 : 20;
    const right = platform ? platform.right - 22 : this.width - 20;

    if (type === "rest") {
      state.targetX = state.x;
      state.label = "REST";
      state.gesture = "sit";
      state.gestureTime = state.planTimer;
      return;
    }

    if (type === "socialize" || type === "challenge") {
      const others = Array.from(this.states.values()).filter(other => other.id !== state.id);
      const other = others.sort((a, b) =>
        Math.abs(a.x - state.x) - Math.abs(b.x - state.x)
      )[0];
      state.targetX = other
        ? other.x + (state.x < other.x ? -24 : 24)
        : clamp(state.x + (Math.random() < 0.5 ? -90 : 90), left, right);
      state.label = type === "challenge" ? "PLAY?" : "HELLO";
      state.gesture = "wave";
      state.gestureTime = 0.65;
      return;
    }

    if (type === "guard") {
      const active = Array.from(this.states.values());
      const center = active.length
        ? active.reduce((sum, item) => sum + item.x, 0) / active.length
        : this.width * 0.5;
      state.targetX = clamp(center + (state.x < center ? -35 : 35), left, right);
      state.label = "WATCHING";
      return;
    }

    if (type === "create") {
      state.targetX = clamp(state.x + (state.x < this.width * 0.5 ? 95 : -95), left, right);
      state.label = "IDEA!";
      state.gesture = "create";
      state.gestureTime = 1.1;
      return;
    }

    if (type === "investigate") {
      const direction = state.x < this.width * 0.5 ? 1 : -1;
      state.targetX = clamp(state.x + direction * (75 + Math.random() * 80), left, right);
      state.label = "LOOK";
      state.gesture = "inspect";
      state.gestureTime = 0.7;
      return;
    }

    // Explore: move with intent toward a new point on the current physical surface.
    const direction = Math.random() < 0.5 ? -1 : 1;
    const distance = 85 + Math.random() * 190;
    state.targetX = clamp(state.x + direction * distance, left, right);
    state.label = "EXPLORE";
    if (agent.definition.id === "purple" || agent.definition.id === "red") {
      state.nextHop = Math.min(state.nextHop, 0.6 + Math.random() * 1.1);
    }
  }

  update(dt, agents) {
    if (!agents || !agents.length) return;
    this.clock += dt;
    this.layout = this.collectLayout();

    if (this.clock >= this.nextSpawnAt && this.states.size < agents.length) {
      this.spawn(agents);
    }

    const active = [];
    for (const [id, state] of this.states) {
      const agent = agents.find(item => item.id === id);
      if (!agent) {
        this.states.delete(id);
        continue;
      }

      state.age += dt;
      state.animationTime += dt;
      state.planTimer -= dt;
      state.nextDecision -= dt;
      state.nextHop -= dt;

      if (state.age > 2.4 && state.planTimer <= 0) {
        this.choosePlan(agent, state, agents);
      } else if (state.age <= 2.4) {
        state.targetX = state.x + (state.facing || 1) * 165;
        state.label = "ESCAPING";
      }

      const difference = state.targetX - state.x;
      state.moveDir = Math.abs(difference) < 12 ? 0 : Math.sign(difference);
      if (state.moveDir) state.facing = state.moveDir;

      if (state.grounded && state.nextHop <= 0) {
        const curiosity = agent.definition.traits.curiosity || 0.5;
        const boldness = agent.definition.traits.assertiveness || 0.5;
        const shouldHop = Math.random() < 0.22 + curiosity * 0.24 + boldness * 0.12;
        if (shouldHop) {
          state.jumpRequested = true;
          state.label = "HOP!";
        }
        state.nextHop = 3.2 + Math.random() * 4.8;
      }

      if (state.gestureTime <= 0 && state.gesture !== "sit") {
        if (!state.grounded) state.gesture = state.vy < 0 ? "jump" : "fall";
        else state.gesture = Math.abs(state.vx) > 18 ? "walk" : "idle";
      }

      active.push(state);
    }

    this.physics.update(active, this.layout.platforms, dt);

    for (const state of active) {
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
    const stride = moving ? Math.sin(phase) * Math.min(10, 4 + speed * 0.045) : 0;
    const idle = Math.sin(state.animationTime * 2.1) * 1.1;
    const airborne = !state.grounded;
    const jumping = airborne && state.vy < -30;
    const falling = airborne && state.vy >= -30;
    const landing = state.landPulse;
    const king = agent.id === "king-orange";
    const color = agent.definition.color;
    const lineWidth = king ? 4.8 : 3.7;
    const lean = clamp(state.vx / 520, -0.22, 0.22);
    const crouch = landing * 3.5;
    const headY = -51 + idle + crouch * 0.35;
    const shoulderY = -40 + crouch;
    const hipY = -22 + crouch;

    ctx.save();
    ctx.translate(state.x, state.y);
    ctx.rotate(lean * (airborne ? 1.15 : 0.7));

    // Contact shadow and a brief dust puff on hard landings.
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

    const head = { x: 0, y: headY };
    const neck = { x: 0, y: -43 + crouch };
    const chest = { x: -lean * 7, y: -34 + crouch };
    const hip = { x: -lean * 10, y: hipY };

    // Head, neck and flexible torso.
    ctx.beginPath();
    ctx.arc(head.x, head.y, king ? 8.2 : 7.2, 0, Math.PI * 2);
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

    const leftShoulder = { x: -3, y: shoulderY };
    const rightShoulder = { x: 3, y: shoulderY };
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
    } else if (state.gesture === "create") {
      leftElbow = { x: -13, y: -32 };
      leftHand = { x: -22, y: -29 };
      rightElbow = { x: 13, y: -32 };
      rightHand = { x: 22, y: -29 };
    } else if (state.gesture === "inspect") {
      leftElbow = { x: -12, y: -30 };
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

    const leftHip = { x: hip.x - 3, y: hipY };
    const rightHip = { x: hip.x + 3, y: hipY };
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

    // Name and a tiny thought/action tag remain readable over bright or dark windows.
    ctx.font = "bold 10px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(8, 16, 28, 0.92)";
    ctx.strokeText(agent.definition.name, state.x, state.y - 72);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(agent.definition.name, state.x, state.y - 72);

    if (state.label && state.age > 2.4) {
      ctx.font = "8px Segoe UI, Arial";
      ctx.fillStyle = "rgba(230,241,255,0.88)";
      ctx.fillText(state.label, state.x, state.y - 84);
    }
  }

  render(agents) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    for (const [id, state] of this.states) {
      const agent = agents.find(item => item.id === id);
      if (agent) this.drawCharacter(ctx, agent, state);
    }
  }
}
