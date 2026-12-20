const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/**
 * Utility-based decision layer.
 * It compares several plausible goals instead of selecting the first rule that matches.
 */
export class DecisionEngine {
  evaluate(agent, candidates, context) {
    const traits = agent.definition.traits;
    const { emotions, memory, learning, world } = context;

    const ranked = candidates.map((candidate) => {
      const traitFit = this.traitFit(candidate, traits);
      const emotionalFit = this.emotionalFit(candidate, emotions, agent);
      const novelty = this.novelty(candidate, memory);
      const socialFit = this.socialFit(candidate, agent, world);
      const learnedPreference = learning.bias(candidate.type);
      const repetitionPenalty = memory.repetitionPenalty(candidate.type, world.time);
      const distancePenalty = this.distancePenalty(candidate, agent);
      const energyPenalty = candidate.type === "explore" || candidate.type === "challenge"
        ? (1 - agent.energy) * 0.22
        : 0;

      const score =
        candidate.baseScore * 0.30 +
        traitFit * 0.19 +
        emotionalFit * 0.18 +
        novelty * 0.12 +
        socialFit * 0.08 +
        learnedPreference * 0.09 -
        repetitionPenalty -
        distancePenalty -
        energyPenalty;

      const explanation = this.explain(candidate, {
        traitFit, emotionalFit, novelty, socialFit,
        learnedPreference, repetitionPenalty, distancePenalty
      });

      return {
        ...candidate,
        score: Number(score.toFixed(4)),
        decision: {
          traitFit: Number(traitFit.toFixed(2)),
          emotionalFit: Number(emotionalFit.toFixed(2)),
          novelty: Number(novelty.toFixed(2)),
          socialFit: Number(socialFit.toFixed(2)),
          learnedPreference: Number(learnedPreference.toFixed(2)),
          explanation
        }
      };
    });

    ranked.sort((a, b) => b.score - a.score);
    return { chosen: ranked[0] || null, alternatives: ranked.slice(1, 4) };
  }

  traitFit(goal, traits) {
    const map = {
      rest: traits.caution,
      socialize: traits.sociability,
      investigate: traits.curiosity,
      create: (traits.creativity + traits.inventiveness) / 2,
      guard: traits.protectiveness,
      challenge: traits.competitiveness,
      explore: traits.curiosity * 0.7 + traits.independence * 0.3
    };
    return clamp(map[goal.type] ?? 0.35);
  }

  emotionalFit(goal, emotions, agent) {
    const map = {
      rest: (1 - agent.energy) * 0.9 + emotions.frustration * 0.1,
      socialize: (1 - emotions.belonging) * 0.75 + emotions.joy * 0.25,
      investigate: emotions.curiosity,
      create: emotions.curiosity * 0.55 + emotions.confidence * 0.45,
      guard: emotions.belonging * 0.7 + emotions.calm * 0.3,
      challenge: emotions.confidence * 0.65 + (1 - emotions.frustration) * 0.35,
      explore: emotions.curiosity * 0.65 + (1 - emotions.joy) * 0.35
    };
    return clamp(map[goal.type] ?? 0.35);
  }

  novelty(goal, memory) {
    if (goal.landmarkId) return memory.hasVisited(goal.landmarkId) ? 0.12 : 1;
    if (goal.targetId) return memory.relationshipExperience(goal.targetId) < 2 ? 0.9 : 0.48;
    return memory.count("goal") < 3 ? 0.8 : 0.52;
  }

  socialFit(goal, agent, world) {
    if (!goal.targetId) return goal.type === "guard" ? 0.7 : 0.45;
    const link = agent.brain.relationships.get(goal.targetId);
    if (goal.type === "challenge") return clamp(0.45 + link.rivalry * 0.35 + agent.definition.traits.competitiveness * 0.2);
    return clamp(0.45 + link.affinity * 0.25 + (1 - link.familiarity) * 0.3);
  }

  distancePenalty(goal, agent) {
    const distance = goal.targetX != null
      ? Math.abs(goal.targetX - agent.x)
      : goal.landmarkX != null ? Math.abs(goal.landmarkX - agent.x) : 0;
    return Math.min(0.16, distance / 6000);
  }

  explain(goal, parts) {
    const reasons = [];
    if (parts.emotionalFit > 0.68) reasons.push("matches the current emotional state");
    if (parts.traitFit > 0.72) reasons.push("fits the character's personality");
    if (parts.novelty > 0.75) reasons.push("offers a new experience");
    if (parts.socialFit > 0.68) reasons.push("supports an important social connection");
    if (parts.learnedPreference > 0.08) reasons.push("was reinforced by past positive outcomes");
    if (parts.repetitionPenalty > 0.08) reasons.push("has been done recently");
    return reasons.length ? reasons.join("; ") : "best overall utility among the available choices";
  }
}
