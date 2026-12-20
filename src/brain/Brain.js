import { Memory } from "./Memory.js";
import { Emotions } from "./Emotions.js";
import { Relationships } from "./Relationships.js";
import { Perception } from "./Perception.js";
import { Learning } from "./Learning.js";
import { GoalSystem } from "./GoalSystem.js";
import { Planner } from "./Planner.js";
import { WorldModel } from "./WorldModel.js";

export class Brain {
  constructor(agent) {
    this.agent = agent;
    this.memory = new Memory(agent.id);
    this.emotions = new Emotions();
    this.relationships = new Relationships(agent.id);
    this.perception = new Perception();
    this.learning = new Learning(agent.id);
    this.goals = new GoalSystem();
    this.planner = new Planner();
    this.worldModel = new WorldModel(agent.id);
    this.lastUnderstanding = null;
    this.activeGoal = null;
    this.lastIntent = { mode: "think", targetX: agent.x, text: "I am observing the world." };
    this.userCommand = null;
    this.lastObservation = null;
    this.decisionAlternatives = [];
    this.replanCooldown = 0;
  }

  issueUserCommand(x, worldTime) {
    this.userCommand = { x, expires: worldTime + 5 };
    this.memory.remember("instruction", "A human asked me to move to a chosen place", worldTime);
    this.agent.world?.emit("instruction", this.agent.definition.name + " received a temporary movement instruction.");
  }

  cancelGoal(world, reason = "I changed my plan after noticing something new.") {
    if (this.activeGoal) this.memory.remember("reflection", reason, world.time);
    this.activeGoal = null;
    this.replanCooldown = 0;
  }

  finishGoal(world, result) {
    const goal = this.activeGoal;
    if (!goal) return;

    const reward = result.success ? 0.78 : 0.22;
    this.learning.reinforce(goal.type, reward);
    this.memory.remember("outcome", (result.success ? "Completed: " : "Ended: ") + goal.title, world.time);

    if (goal.type === "investigate" && goal.landmarkId && result.success) {
      this.memory.markVisited(goal.landmarkId, world.time);
    }

    if ((goal.type === "socialize" || goal.type === "challenge") && result.targetAgent && result.success) {
      const style = goal.type === "challenge" ? "challenge" : "friendly";
      this.relationships.interact(result.targetAgent.id, style, goal.type === "challenge" ? 0.06 : 0.1);
      result.targetAgent.brain.relationships.interact(this.agent.id, style, 0.055);
      this.memory.remember("relationship", "Spent time with " + result.targetAgent.definition.name + " [" + result.targetAgent.id + "]", world.time);
      result.targetAgent.brain.memory.remember("relationship", "Spent time with " + this.agent.definition.name + " [" + this.agent.id + "]", world.time);
    }

    if (goal.type === "create" && result.success) {
      this.memory.facts.set("idea:" + world.time.toFixed(1), "A workbench experiment");
    }

    world.emit("decision", this.agent.definition.name + " " +
      (result.success ? "completed" : "changed") + " the goal: " + goal.title + ".");
    this.activeGoal = null;
  }

  update(world, dt) {
    const agent = this.agent;
    const observation = this.perception.sample(agent, world);
    this.lastObservation = observation;
    this.lastUnderstanding = this.worldModel.observe(agent, world, observation);

    for (const neighbor of observation.neighbors) {
      if (this.memory.markAgentSeen(neighbor.agent.id, neighbor.agent.definition.name, world.time)) {
        this.relationships.meet(neighbor.agent.id);
      }
    }
    for (const landmark of observation.landmarks) {
      this.memory.markLandmarkSeen(landmark, world.time);
    }

    this.emotions.update(agent, observation, dt, this.lastUnderstanding);
    this.replanCooldown = Math.max(0, this.replanCooldown - dt);

    if (this.userCommand && world.time < this.userCommand.expires) {
      if (Math.abs(agent.x - this.userCommand.x) > 35) {
        this.lastIntent = {
          mode: "move", targetX: this.userCommand.x,
          text: "I am following your temporary instruction."
        };
        return this.lastIntent;
      }
      this.userCommand = null;
      this.memory.remember("instruction", "Reached the requested location", world.time);
    } else if (this.userCommand) {
      this.userCommand = null;
    }

    if (this.activeGoal) {
      const result = this.planner.step(agent, this.activeGoal, world, dt);
      this.lastIntent = result;
      if (result.done) this.finishGoal(world, result);
      return this.lastIntent;
    }

    if (this.replanCooldown > 0) return this.lastIntent;

    this.activeGoal = this.goals.choose(
      agent, observation, this.emotions, this.memory, this.learning, world
    );
    this.decisionAlternatives = this.goals.lastDecision?.alternatives || [];
    this.memory.remember(
      "goal",
      "Chose " + this.activeGoal.type + " — " + this.activeGoal.title + " because it " +
        (this.activeGoal.decision?.explanation || this.activeGoal.reason),
      world.time
    );

    this.lastIntent = this.planner.step(agent, this.activeGoal, world, dt);
    return this.lastIntent;
  }

  get cognitiveState() {
    return {
      mood: this.emotions.mood,
      emotions: this.emotions,
      understanding: this.lastUnderstanding,
      perception: this.lastObservation,
      goal: this.activeGoal,
      memories: this.memory.recall(5),
      relationships: this.relationships.strongestLinks(3),
      learning: this.learning.summary(),
      alternatives: this.decisionAlternatives
    };
  }
}
