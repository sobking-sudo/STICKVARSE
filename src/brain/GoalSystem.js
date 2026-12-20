import { DecisionEngine } from "./DecisionEngine.js";

export class GoalSystem {
  constructor() {
    this.decisionEngine = new DecisionEngine();
    this.lastDecision = null;
  }

  choose(agent, perception, emotions, memory, learning, world) {
    const traits = agent.definition.traits;
    const candidates = [];
    const add = (type, title, reason, baseScore, extra = {}) => {
      candidates.push({
        type, title, reason, baseScore,
        elapsed: 0, phase: "travel", phaseTime: 0, ...extra
      });
    };

    if (agent.energy < 0.84) {
      add("rest", "Recover energy", "My energy is getting low; a quiet moment will help.", (1 - agent.energy) * 1.35 + traits.caution * 0.12);
    }

    const sociallyRelevant=perception.nearestVisible||perception.nearestNeighbor;
    if (sociallyRelevant && traits.sociability > 0.28) {
      const other = sociallyRelevant.agent;
      const link = agent.brain.relationships.get(other.id);
      add("socialize", "Connect with " + other.definition.name,
        "I want to understand what " + other.definition.name + " is doing.",
        traits.sociability * 0.36 + (1 - emotions.belonging) * 0.34 + (1 - link.familiarity) * 0.16,
        { targetId: other.id });
    }

    const event=agent.brain.lastUnderstanding?.noticed?.[0]||agent.brain.worldModel?.lastNoticed;
    if(event&&world.time-(event.time||0)<9) {
      const witness=event.actorId?world.agents.find(item=>item.id===event.actorId):null;
      add("respond","Understand what happened",
        event.meaning||"I noticed something important and want to understand it.",
        .46+event.intensity*.34+traits.curiosity*.12,
        {eventId:event.time+":"+event.kind,targetId:witness?.id||null,targetX:witness?.x});
    }

    const unknown = perception.landmarks.find(item => !memory.hasVisited(item.id));
    if (unknown) {
      add("investigate", "Investigate " + unknown.name,
        "I have not fully explored this place yet.",
        traits.curiosity * 0.42 + emotions.curiosity * 0.30 + 0.18,
        { landmarkId: unknown.id, targetX: unknown.x });
    }

    const bench = world.getLandmark("workbench");
    if (bench && traits.creativity + traits.inventiveness > 1.0) {
      add("create", "Experiment at the workbench",
        "I have an idea worth testing.",
        traits.creativity * 0.30 + traits.inventiveness * 0.38 + 0.12,
        { landmarkId: bench.id, targetX: bench.x });
    }

    if (traits.protectiveness > 0.58) {
      add("guard", "Check on the group",
        "I should keep an eye on how everyone is doing.",
        traits.protectiveness * 0.48 + emotions.belonging * 0.16);
    }

    if (sociallyRelevant && traits.competitiveness > 0.58 && sociallyRelevant.distance < 460) {
      add("challenge", "Challenge " + sociallyRelevant.agent.definition.name,
        "A friendly challenge could test what I can do.",
        traits.competitiveness * 0.43 + emotions.confidence * 0.18,
        { targetId: sociallyRelevant.agent.id });
    }

    add("explore", "Explore somewhere new",
      "There may be something interesting beyond what I know.",
      0.24 + traits.curiosity * 0.26 + (1 - emotions.joy) * 0.08,
      { targetX: world.randomExplorePoint(agent) });

    const result = this.decisionEngine.evaluate(agent, candidates, {
      emotions, memory, learning, world
    });
    this.lastDecision = result;
    return result.chosen || {
      type: "rest", title: "Take a moment", reason: "I need a moment to decide.",
      elapsed: 0, phaseTime: 0
    };
  }
}
