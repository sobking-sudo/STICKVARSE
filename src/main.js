import { MinecraftWorldView } from "./minecraft/MinecraftWorldView.js";
import "./ui/Desktop.js";
import { CHARACTERS } from "./data/characters.js";
import { World } from "./core/World.js";
import { StickFigure } from "./entities/StickFigure.js";
import { Renderer } from "./render/Renderer.js";
import { Controls } from "./input/Controls.js";
import { DesktopCharacters } from "./ui/DesktopCharacters.js";

const canvas = document.querySelector("#stage");
const listElement = document.querySelector("#agentList");
const mindElement = document.querySelector("#mindContent");
const logElement = document.querySelector("#eventLog");
const selectedName = document.querySelector("#selectedName");
const pauseButton = document.querySelector("#pauseButton");
const simStatus = document.querySelector("#simStatus");

const world = new World();
const agents = CHARACTERS.map((definition, index) =>
  new StickFigure(definition, index, world)
);
world.agents = agents;

const renderer = new Renderer(canvas, world);
const desktopCharacters = new DesktopCharacters(document.querySelector("#desktop"));
const minecraftView = new MinecraftWorldView(document.querySelector("#minecraftRoot"), agents, world);

let selected = agents[0];
let paused = false;
let previousTime = 0;
let uiTimer = 0;

function selectAgent(agent) {
  selected = agent;
  renderRoster();
  renderMind();
}

function renderRoster() {
  listElement.innerHTML = agents.map(agent =>
    '<button class="agent-card' + (agent === selected ? " selected" : "") +
    '" data-agent="' + agent.id + '">' +
    '<span class="agent-swatch" style="--swatch:' + agent.definition.color + '"></span>' +
    '<span class="agent-card-copy"><span class="agent-card-name">' +
    agent.definition.name + '</span><span class="agent-card-role">' +
    agent.definition.role + '</span></span><span class="agent-energy">' +
    Math.round(agent.energy * 100) + '%</span></button>'
  ).join("");

  listElement.querySelectorAll("[data-agent]").forEach(button => {
    button.addEventListener("click", () => {
      const agent = agents.find(item => item.id === button.dataset.agent);
      if (agent) controls.setSelected(agent);
    });
  });
}

function meter(label, value) {
  const amount = Math.round(value * 100);
  return '<div class="meter-row"><span>' + label +
    '</span><div class="meter-track"><div class="meter-fill" style="width:' +
    amount + '%"></div></div><span class="meter-value">' + amount + '</span></div>';
}

function renderMind() {
  if (!selected) return;
  const brain = selected.brain;
  const state = brain.cognitiveState;
  const goal = state.goal;
  const desktopMind = selected.desktopMind?.summary;

  selectedName.textContent = selected.definition.name + "'s mind";

  const traits = Object.entries(selected.definition.traits)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key, value]) =>
      '<span class="trait-chip">' + key + ' ' + Math.round(value * 100) + '</span>'
    ).join("");

  const memories = state.memories.length
    ? state.memories.map(entry =>
        '<div class="memory-item">' + entry.detail + '</div>'
      ).join("")
    : '<div class="empty-state">No memories yet. This mind is just beginning to experience the world.</div>';

  const relationships = state.relationships.length
    ? state.relationships.map(([id, link]) => {
        const other = agents.find(agent => agent.id === id);
        return '<div class="memory-item">' + (other ? other.definition.name : id) +
          ' · familiarity ' + Math.round(link.familiarity * 100) +
          '% · trust ' + Math.round(link.trust * 100) + '%</div>';
      }).join("")
    : '<div class="empty-state">Relationships will form through encounters.</div>';

  const learning = state.learning.length
    ? state.learning.map(([type, value]) =>
        '<span class="trait-chip">' + type + ' ' +
        (value >= 0 ? "+" : "") + value.toFixed(2) + '</span>'
      ).join("")
    : '<div class="empty-state">The learning system is collecting its first outcomes.</div>';

  const understanding = selected.brain.lastUnderstanding;
  const noticed = understanding?.noticed?.[0] || selected.brain.worldModel?.lastNoticed;
  const understandingPanel = '<div class="desktop-mind-panel"><div class="section-label">WORLD UNDERSTANDING</div>' +
    (noticed ? '<div class="memory-item"><strong>' + noticed.kind.toUpperCase() + '</strong> · ' + noticed.meaning +
      '<br><span class="muted">Observed: ' + noticed.actorName + ' · confidence ' + Math.round((noticed.confidence||0)*100) + '%</span></div>'
      : '<div class="empty-state">I am watching for meaningful events and learning what causes them.</div>') +
    (understanding?.predictions?.length ? understanding.predictions.slice(0,2).map(item =>
      '<div class="memory-item">PREDICTION · ' + item.text + '</div>').join("") : "") +
    '</div>';

  const perception=state.perception;
  const senses=perception?.sensorySummary;
  const perceptionPanel='<div class="desktop-mind-panel"><div class="section-label">SENSORY PERCEPTION · AWARENESS '+Math.round((perception?.awareness||0)*100)+'%</div>'+
    (senses?'<div class="memory-item">VISIBLE CHARACTERS · '+senses.visibleCharacters+' / '+senses.nearbyCharacters+
      '<br>VISIBLE LANDMARKS · '+senses.visibleLandmarks+
      '<br>AUDIBLE EVENTS · '+senses.audibleEvents+
      '<br>APPROACHING · '+senses.approachingCharacters+
      '<br>ATTENTION · '+senses.focusKind+(senses.focusId?' · '+senses.focusId:'')+'</div>'
      :'<div class="empty-state">Building a sensory picture of the world.</div>')+
    '</div>';

  const desktopMemories = desktopMind?.memories?.length
    ? desktopMind.memories.slice(-3).map(item =>
        '<div class="memory-item">' + item.detail + '</div>'
      ).join("")
    : '<div class="empty-state">The desktop mind is observing the Windows environment.</div>';

  const creativePanel = '<div class="desktop-mind-panel">' +
    '<div class="section-label">DESKTOP CREATIVE MIND · ' +
    (desktopMind ? desktopMind.goal.toUpperCase() : "INITIALIZING") + '</div>' +
    '<div class="desktop-creative-line">' +
    (desktopMind?.creativeMode ? "CREATIVE MODE · DESKTOP BUILDING" : "LOOKING FOR THE MINECRAFT ICON") +
    (desktopMind ? " · BUILT: " + desktopMind.buildsCompleted +
      " · REMODELED: " + desktopMind.demolitionsCompleted +
      " · MOUSE MEETS: " + desktopMind.mouseInteractions +
      " · APPS EXPLORED: " + (desktopMind.appExplorations||0) : "") +
    '</div>' +
    (desktopMind ? '<div class="desktop-creative-line">BRAIN · ' + desktopMind.mood + ' · CHOSE: ' + desktopMind.decision + '</div><div class="desktop-creative-line">WHY: ' + desktopMind.reason + '</div>' : "") +
    '<div class="memory-list">' + desktopMemories + '</div></div>';

  mindElement.innerHTML =
    '<div class="mind-summary"><strong>' +
    (goal ? goal.title : "Choosing a goal") + '</strong><p>' +
    (selected.thought || "I am observing the world.") +
    '</p></div><div><div class="section-label">EMOTIONAL STATE · ' +
    state.mood.toUpperCase() + '</div><div class="meter-group">' +
    meter("Curiosity", state.emotions.curiosity) +
    meter("Joy", state.emotions.joy) +
    meter("Belonging", state.emotions.belonging) +
    meter("Confidence", state.emotions.confidence) +
    meter("Calm", state.emotions.calm) +
    meter("Surprise", state.emotions.surprise||0) +
    meter("Fear / alertness", state.emotions.fear||0) +
    meter("Affection", state.emotions.affection||0) +
    meter("Frustration", state.emotions.frustration) +
    meter("Energy", selected.energy) +
    '</div></div><div><div class="section-label">DOMINANT PERSONALITY TRAITS</div>' +
    '<div class="trait-chips">' + traits +
    '</div></div><div><div class="section-label">EPISODIC MEMORY</div>' +
    '<div class="memory-list">' + memories +
    '</div></div><div><div class="section-label">SOCIAL KNOWLEDGE</div>' +
    '<div class="memory-list">' + relationships +
    '</div></div><div><div class="section-label">LEARNED PREFERENCES</div>' +
    '<div class="trait-chips">' + learning +
    '</div></div>' + perceptionPanel + understandingPanel + creativePanel;
}

function renderLog() {
  logElement.innerHTML = world.events.slice(0, 12).map(event => {
    const minutes = Math.floor(event.time / 60);
    const seconds = Math.floor(event.time % 60).toString().padStart(2, "0");
    return '<div class="event-item"><i class="event-dot"></i><span><strong>' +
      minutes + ':' + seconds + '</strong> ' + event.message + '</span></div>';
  }).join("") ||
    '<div class="empty-state">The world is quiet. Events will appear as characters make decisions.</div>';
}

function renderUI() {
  renderRoster();
  renderMind();
  renderLog();
}

const controls = new Controls(canvas, world, agents, renderer, selectAgent);

pauseButton.addEventListener("click", () => {
  paused = !paused;
  pauseButton.textContent = paused ? "Resume" : "Pause";
  simStatus.textContent = paused ? "SIMULATION PAUSED" : "SIMULATION RUNNING";
});

function frame(timestamp) {
  const dt = previousTime
    ? Math.min((timestamp - previousTime) / 1000, 0.05)
    : 0;
  previousTime = timestamp;

  if (!paused) {
    world.update(dt);
    for (const agent of agents) agent.update(dt, world);
    desktopCharacters.update(dt, agents, world);
  }

  renderer.render(agents, selected);
  desktopCharacters.render(agents, selected);
  uiTimer += dt;

  if (uiTimer > 0.28) {
    renderUI();
    uiTimer = 0;
  }
  requestAnimationFrame(frame);
}

renderUI();
requestAnimationFrame(frame);
