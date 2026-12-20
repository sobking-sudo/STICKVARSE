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
      const energyPenalty = ["explore","challenge","remodel"].includes(candidate.type)
        ? (1 - agent.energy) * 0.22
        : 0;
      const forecast = this.forecast(candidate, agent, context);
      const predictedValue = forecast.successProbability * 0.12 - forecast.effort * 0.045 - forecast.risk * 0.035;

      const score =
        candidate.baseScore * 0.30 +
        traitFit * 0.19 +
        emotionalFit * 0.18 +
        novelty * 0.12 +
        socialFit * 0.08 +
        learnedPreference * 0.09 +
        predictedValue -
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
          forecast,
          explanation
        }
      };
    });

    ranked.sort((a, b) => b.score - a.score);
    return { chosen: ranked[0] || null, alternatives: ranked.slice(1, 4) };
  }

  forecast(goal, agent, context) {
    const distance = goal.targetX != null ? Math.abs(goal.targetX - agent.x) : 120;
    const effort = Math.min(1, distance / 900 + (goal.type === "challenge" ? 0.22 : 0.08));
    const energyFactor = 0.55 + agent.energy * 0.45;
    const noveltyFactor = goal.landmarkId && !context.memory.hasVisited(goal.landmarkId) ? 0.08 : 0;
    const relationship = goal.targetId ? agent.brain.relationships.get(goal.targetId) : null;
    const socialRisk = relationship ? relationship.rivalry * 0.35 + (1 - relationship.trust) * 0.12 : 0.08;
    const successProbability = Math.max(0.12, Math.min(0.96,
      0.72 * energyFactor + noveltyFactor - effort * 0.22 - socialRisk
    ));
    const risk = Math.max(0, Math.min(1, socialRisk + (goal.type === "challenge" ? 0.18 : 0.02)));
    return {
      successProbability: Number(successProbability.toFixed(2)),
      effort: Number(effort.toFixed(2)),
      risk: Number(risk.toFixed(2)),
      expectedOutcome: successProbability > 0.72 ? "likely positive" : successProbability > 0.48 ? "uncertain" : "difficult"
    };
  }

  traitFit(goal, traits) {
    const map = {
      rest: traits.caution,
      socialize: traits.sociability,
      investigate: traits.curiosity,
      create: (traits.creativity + traits.inventiveness) / 2,
      guard: traits.protectiveness,
      challenge: traits.competitiveness,
      remodel: traits.creativity * 0.45 + traits.inventiveness * 0.35 + traits.independence * 0.2,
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
      remodel: emotions.curiosity * 0.5 + emotions.confidence * 0.35 + emotions.calm * 0.15,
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
