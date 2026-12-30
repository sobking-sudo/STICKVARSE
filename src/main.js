import { CHARACTERS } from "./data/characters.js";
import { World } from "./core/World.js";
import { StickFigure } from "./entities/StickFigure.js";

const $ = (selector) => document.querySelector(selector);
const canvas = $("#world");
const ctx = canvas.getContext("2d");
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const lerp = (a, b, t) => a + (b - a) * t;

const world = new World();
const agents = CHARACTERS.map((definition, index) => new StickFigure(definition, index, world));
agents.forEach((agent, index) => { agent.x = 220 + index * 255; agent.y = world.groundY; agent.facing = index % 2 ? -1 : 1; });
world.agents = agents;
let selected = agents[0];
let paused = false;
let mode = "watch";
let selectedBlock = "grass";
let previous = 0;
let uiClock = 0;
let width = 1, height = 1, ratio = 1, scale = 1, cameraX = 0, offsetX = 0;
const blocks = new Map();
const blockColors = {
  grass: ["#79b84d", "#477e39", "#765039"],
  wood: ["#c18a51", "#80502f", "#543820"],
  stone: ["#aab5c0", "#737f8c", "#4d5966"],
  gold: ["#f0d16a", "#bd8d2e", "#80601f"]
};
let buildClock = 0;
let sceneTime = 0;

function resize() {
  const rect = canvas.getBoundingClientRect();
  ratio = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(1, rect.width);
  height = Math.max(1, rect.height);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
new ResizeObserver(resize).observe(canvas);
resize();

function emit(message, kind = "world") {
  world.emit(kind, message);
  renderEvents();
}

function drawSky(c) {
  const sky = c.createLinearGradient(0, 0, 0, 470);
  sky.addColorStop(0, "#6eadd1");
  sky.addColorStop(.62, "#b8d7d4");
  sky.addColorStop(1, "#e5d7ad");
  c.fillStyle = sky;
  c.fillRect(0, 0, world.width, 620);
  const sx = cameraX + width / scale * .78, sy = 95;
  const sun = c.createRadialGradient(sx, sy, 3, sx, sy, 100);
  sun.addColorStop(0, "rgba(255,246,205,.95)");
  sun.addColorStop(1, "rgba(255,246,205,0)");
  c.fillStyle = sun;
  c.fillRect(sx - 110, sy - 110, 220, 220);
  for (let i = 0; i < 7; i++) {
    const x = (i * 310 + world.time * 5) % (world.width + 260) - 100;
    const y = 65 + (i % 3) * 55;
    c.fillStyle = "rgba(255,255,255,.25)";
    c.beginPath();
    c.ellipse(x, y, 34, 9, 0, 0, Math.PI * 2);
    c.ellipse(x + 24, y - 4, 25, 12, 0, 0, Math.PI * 2);
    c.ellipse(x + 45, y + 1, 24, 8, 0, 0, Math.PI * 2);
    c.fill();
  }
}

function drawLandscape(c) {
  drawSky(c);
  c.fillStyle = "#557f54";
  c.beginPath();
  c.moveTo(0, 470);
  for (let x = 0; x <= world.width; x += 65) {
    c.lineTo(x, 435 + Math.sin(x * .004) * 23 + Math.cos(x * .011) * 13);
  }
  c.lineTo(world.width, 620);
  c.lineTo(0, 620);
  c.fill();
  c.fillStyle = "#548b4d";
  c.fillRect(0, world.groundY, world.width, 105);
  c.fillStyle = "#78a95a";
  c.fillRect(0, world.groundY, world.width, 5);
  c.strokeStyle = "rgba(207,235,156,.42)";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, world.groundY);
  c.lineTo(world.width, world.groundY);
  c.stroke();

  for (const landmark of world.landmarks) {
    c.save();
    c.translate(landmark.x, landmark.y);
    if (landmark.kind === "nature") {
      c.fillStyle = "#76533a"; c.fillRect(-7, -4, 14, 63);
      c.fillStyle = "#36794a";
      for (const [x, y, r] of [[-23,-28,25],[8,-48,30],[31,-23,22],[0,-5,25]]) {
        c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
      }
      c.fillStyle = "#8fc66a"; c.beginPath(); c.arc(-8,-52,10,0,Math.PI*2); c.fill();
    } else if (landmark.kind === "technology") {
      c.fillStyle = "#4c5c6c"; c.fillRect(-42, 12, 84, 42);
      c.fillStyle = "#8a9cac"; c.fillRect(-29, -7, 58, 24);
      c.fillStyle = "#233b4d"; c.fillRect(-21, -2, 42, 12);
      c.fillStyle = "#6de0d1"; c.fillRect(-4, -22, 8, 14);
    } else if (landmark.kind === "calm") {
      c.fillStyle = "#367b69"; c.beginPath(); c.arc(-23,18,23,Math.PI,0); c.arc(23,18,23,Math.PI,0); c.fill();
      c.strokeStyle = "#9ed5aa"; c.lineWidth = 3; c.beginPath(); c.moveTo(-60,52); c.quadraticCurveTo(0,39,60,52); c.stroke();
    } else {
      c.shadowColor = "#8bdcff"; c.shadowBlur = 22;
      c.fillStyle = "#a9eaff"; c.beginPath(); c.moveTo(0,-48); c.lineTo(25,2); c.lineTo(0,45); c.lineTo(-25,2); c.closePath(); c.fill();
      c.shadowBlur = 0;
    }
    c.fillStyle = "rgba(247,252,255,.9)";
    c.font = "12px system-ui"; c.textAlign = "center";
    c.fillText(landmark.name, 0, 78);
    c.restore();
  }

  for (const [key, type] of blocks) {
    const [gx, gy] = key.split(",").map(Number);
    const x = gx * 36, y = gy * 36, colors = blockColors[type];
    c.fillStyle = colors[0]; c.fillRect(x, y, 34, 34);
    c.fillStyle = colors[1]; c.fillRect(x, y + 25, 34, 9);
    c.fillStyle = colors[2]; c.fillRect(x, y + 30, 34, 4);
    c.strokeStyle = "rgba(20,30,30,.28)"; c.strokeRect(x, y, 34, 34);
  }
}

function stroke(c, x1, y1, x2, y2, color, size = 4.5) {
  c.strokeStyle = color; c.lineWidth = size; c.lineCap = "round"; c.lineJoin = "round";
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
}

function drawAgent(c, agent) {
  const t = agent.animationTime;
  const moving = agent.motion || 0;
  const step = Math.sin(t * 9);
  const bob = Math.abs(step) * 3 * moving + Math.sin(t * 2) * 1.2;
  const x = agent.x, y = agent.y - bob;
  const color = agent.definition.color;
  const face = agent.facing || 1;
  const pose = agent.pose || "idle";
  const isSelected = agent === selected;
  const swing = step * 15 * moving;
  const headY = pose === "rest" ? -78 : -91 + Math.sin(t * 2.2) * 1.2;

  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.fillStyle = "rgba(15,28,34,.24)";
  c.beginPath(); c.ellipse(0, 2, 21, 5, 0, 0, Math.PI * 2); c.fill();

  if (isSelected) {
    c.strokeStyle = "rgba(218,255,242,.85)"; c.lineWidth = 1.8;
    c.setLineDash([4, 5]); c.beginPath(); c.ellipse(0, -43, 33, 69, 0, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  }

  c.strokeStyle = color; c.lineWidth = agent.id === "king-orange" ? 6 : 4.8;
  c.shadowColor = color; c.shadowBlur = isSelected ? 12 : 4;
  c.beginPath(); c.arc(0, headY, agent.id === "king-orange" ? 15 : 12.5, 0, Math.PI * 2); c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = "#182331";
  c.beginPath(); c.arc(4, headY - 1, 1.5, 0, Math.PI * 2); c.arc(-4, headY - 1, 1.5, 0, Math.PI * 2); c.fill();

  if (agent.id === "king-orange") {
    c.strokeStyle = "#ffe1a0"; c.lineWidth = 2.2;
    c.beginPath(); c.moveTo(-9,headY-12); c.lineTo(-7,headY-21); c.lineTo(0,headY-15); c.lineTo(7,headY-22); c.lineTo(10,headY-12); c.stroke();
  }

  stroke(c, 0, headY + 13, 0, -35, color, 5);
  let left = -12 - swing * .55, right = -12 + swing * .55;
  if (pose === "socialize") { left = -28; right = -77; }
  if (pose === "challenge") { left = -70 + Math.sin(t*5)*12; right = -70 - Math.sin(t*5)*12; }
  if (pose === "create" || pose === "inspect") { right = -57; }
  if (pose === "rest") { left = -24; right = 24; }
  if (pose === "dance") { left = -72 + Math.sin(t*3)*12; right = -72 - Math.sin(t*3)*12; }
  stroke(c, 0, -67, left, -43, color, 4.4);
  stroke(c, 0, -67, right, -43, color, 4.4);
  if (pose === "rest") {
    stroke(c, 0, -35, -18, -10, color, 4.5);
    stroke(c, 0, -35, 18, -10, color, 4.5);
  } else {
    stroke(c, 0, -35, -9 - swing*.4, -10, color, 4.5);
    stroke(c, 0, -35, 9 + swing*.4, -10, color, 4.5);
  }
  if (pose === "think" || pose === "observe") {
    c.fillStyle = "#fff4c4"; c.beginPath(); c.arc(18,-105,2,0,Math.PI*2); c.arc(24,-112,1.2,0,Math.PI*2); c.fill();
  }
  if (pose === "create") {
    c.fillStyle = "#fff1a8"; c.shadowColor = "#fff1a8"; c.shadowBlur = 12;
    c.beginPath(); c.arc(27,-52,4,0,Math.PI*2); c.fill(); c.shadowBlur = 0;
  }
  c.restore();

  c.textAlign = "center"; c.font = isSelected ? "bold 11px system-ui" : "10px system-ui";
  c.fillStyle = isSelected ? "#ffffff" : "rgba(255,255,255,.9)";
  c.fillText(agent.definition.name, x, y - 117);
  if (isSelected) {
    c.font = "9px system-ui"; c.fillStyle = "#e5fff4";
    c.fillText(agent.brain.emotions.mood.toUpperCase(), x, y - 130);
  }
}

function render() {
  scale = Math.min(height / 620, 1.15);
  const visibleWorldWidth = width / scale;
  const groupCenter = world.getGroupCenter();
  cameraX = lerp(cameraX, clamp(groupCenter - visibleWorldWidth / 2, 0, Math.max(0, world.width - visibleWorldWidth)), .055);
  offsetX = visibleWorldWidth > world.width ? (visibleWorldWidth - world.width) / 2 : 0;

  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(offsetX - cameraX, 0);
  drawLandscape(ctx);
  for (const agent of agents) drawAgent(ctx, agent);
  ctx.restore();

  if (mode === "build" || mode === "break") {
    ctx.fillStyle = "rgba(8,18,28,.75)";
    ctx.fillRect(12, 12, 190, 25);
    ctx.fillStyle = "#e9fff7"; ctx.font = "10px system-ui";
    ctx.fillText(mode === "build" ? "BUILD · CLICK TO PLACE" : "BREAK · CLICK A BLOCK", 22, 29);
  }
}

function renderCast() {
  $("#castList").innerHTML = agents.map(agent =>
    '<button class="agent ' + (agent === selected ? "selected" : "") + '" data-id="' + agent.id + '">' +
    '<i class="swatch" style="--c:' + agent.definition.color + '"></i><span class="agent-copy"><b>' +
    agent.definition.name + '</b><small>' + agent.definition.role + '</small></span><span class="agent-state">' +
    Math.round(agent.energy * 100) + '%</span></button>'
  ).join("");
  $("#castList").querySelectorAll("[data-id]").forEach(button => {
    button.addEventListener("click", () => selectAgent(agents.find(a => a.id === button.dataset.id)));
  });
}

function renderMind() {
  const state = selected.brain.cognitiveState;
  const goal = state.goal;
  const emotions = state.emotions;
  const memories = state.memories || [];
  const relationships = state.relationships || [];
  const traits = Object.entries(selected.definition.traits).sort((a,b)=>b[1]-a[1]).slice(0,6);
  $("#mindName").textContent = selected.definition.name;
  $("#mindBody").innerHTML =
    '<div class="mind-grid"><div class="thought"><b>' + (goal?.title || "Choosing a goal") +
    '</b><p>' + (selected.thought || "Observing the world...") + '</p></div>' +
    '<div class="stats"><div class="stat"><small>ENERGY</small><b>' + Math.round(selected.energy*100) +
    '%</b></div><div class="stat"><small>MOOD</small><b>' + emotions.mood +
    '</b></div><div class="stat"><small>MEMORIES</small><b>' + memories.length +
    '</b></div></div><div><p class="eyebrow">PERSONALITY</p><div class="traits">' +
    traits.map(([name,value])=>'<span class="trait">'+name+' '+Math.round(value*100)+'</span>').join("") +
    '</div></div><div><p class="eyebrow">RECENT MEMORIES</p><div class="traits">' +
    (memories.length ? memories.map(m=>'<span class="trait">'+m.detail+'</span>').join("") : '<span class="trait">Collecting first experiences...</span>') +
    '</div></div><div><p class="eyebrow">SOCIAL CONNECTIONS</p><div class="traits">' +
    (relationships.length ? relationships.map(([id,link])=>{const other=agents.find(a=>a.id===id);return '<span class="trait">'+(other?.definition.name||id)+' · trust '+Math.round((link.trust||0)*100)+'%</span>'}).join("") : '<span class="trait">New friendships can form.</span>') +
    '</div></div></div>';
}

function renderEvents() {
  $("#events").innerHTML = world.events.slice(0, 9).map(event =>
    '<div class="event"><i></i><span><b>' + event.message.split(" ")[0] + '</b> ' +
    event.message.substring(event.message.indexOf(" ") + 1) + '</span></div>'
  ).join("") || '<p class="sub">The world is waking up...</p>';
}

function selectAgent(agent) {
  if (!agent) return;
  selected = agent;
  renderCast();
  renderMind();
}

function setMode(nextMode) {
  mode = nextMode;
  document.querySelectorAll("[data-mode]").forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
  $("#hint").textContent =
    mode === "watch" ? "Click a character to follow their story. They make their own choices." :
    mode === "move" ? "Click an empty place to give the selected character a temporary destination." :
    mode === "build" ? "Choose a block, then click an empty tile to place it." :
    "Click one of your placed blocks to remove it.";
}
document.querySelectorAll("[data-mode]").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));
document.querySelectorAll("[data-block]").forEach(button => button.addEventListener("click", () => {
  selectedBlock = button.dataset.block;
  document.querySelectorAll("[data-block]").forEach(item => item.classList.toggle("active", item === button));
}));

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / scale + cameraX - offsetX;
  const y = (event.clientY - rect.top) / scale;
  return {x, y};
}
canvas.addEventListener("click", event => {
  const point = canvasPoint(event);
  const clicked = agents.map(agent => ({agent, distance: Math.hypot(agent.x-point.x, agent.y-point.y)}))
    .filter(item => item.distance < 44).sort((a,b)=>a.distance-b.distance)[0];
  if (clicked && mode === "watch") { selectAgent(clicked.agent); return; }
  if (mode === "move") {
    selected.brain.issueUserCommand(point.x, world.time);
    emit(selected.definition.name + " received a temporary direction.", "instruction");
  } else if (mode === "build") {
    const gx = Math.floor(point.x / 36), gy = Math.floor(point.y / 36), key = gx + "," + gy;
    if (point.y < world.groundY - 8 && point.y > 30 && !blocks.has(key)) {
      blocks.set(key, selectedBlock);
      emit("You placed a " + selectedBlock + " block.", "build");
    }
  } else if (mode === "break") {
    const key = Math.floor(point.x/36) + "," + Math.floor(point.y/36);
    if (blocks.has(key)) { blocks.delete(key); emit("You removed a block.", "build"); }
  }
});

function playScene() {
  sceneTime = 9;
  $("#sceneTag").innerHTML = 'STORY MOMENT <span>●</span>';
  $("#storyBubble").hidden = false;
  $("#storyBubble").textContent = "A mysterious light has appeared near the Star Crystal...";
  emit("A mysterious light appeared near the Star Crystal. Everyone noticed something different.", "story");
}
$("#scene").addEventListener("click", playScene);

$("#pause").addEventListener("click", () => {
  paused = !paused;
  $("#pause").textContent = paused ? "▶ Resume" : "Ⅱ Pause";
  $("#status").textContent = paused ? "WORLD PAUSED" : "WORLD IS ALIVE";
});

function frame(timestamp) {
  const dt = previous ? Math.min((timestamp - previous) / 1000, .05) : 0;
  previous = timestamp;
  if (!paused) {
    world.update(dt);
    for (const agent of agents) agent.update(dt, world);
    buildClock += dt;
    if (buildClock > 2.5) {
      buildClock = 0;
      for (const agent of agents) {
        if (agent.pose === "create") {
          const key = Math.floor(agent.x / 36) + "," + Math.floor((world.groundY - 38) / 36);
          if (!blocks.has(key)) { blocks.set(key, "grass"); emit(agent.definition.name + " started building a little platform.", "build"); }
        }
      }
    }
    if (sceneTime > 0) {
      sceneTime -= dt;
      if (sceneTime <= 0) { $("#storyBubble").hidden = true; $("#sceneTag").innerHTML = 'FREE PLAY <span>●</span>'; }
    }
    uiClock += dt;
    if (uiClock > .35) { renderCast(); renderMind(); renderEvents(); uiClock = 0; }
  }
  render();
  $("#worldClock").textContent = "WORLD TIME · " + Math.floor(world.time / 60) + "m " + Math.floor(world.time % 60) + "s";
  requestAnimationFrame(frame);
}

emit("The world awakened. Seven independent minds are online.");
renderCast();
renderMind();
renderEvents();
requestAnimationFrame(frame);
