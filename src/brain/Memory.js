const storageAvailable = () => typeof localStorage !== "undefined";

export class Memory {
  constructor(agentId = "unknown") {
    this.agentId = agentId;
    this.storageKey = "stickverse.memory.v2." + agentId;
    this.episodes = [];
    this.seenAgents = new Set();
    this.seenLandmarks = new Set();
    this.visitedLandmarks = new Set();
    this.facts = new Map();
    this.limit = 160;
    this.restore();
  }

  restore() {
    if (!storageAvailable()) return;
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey) || "null");
      if (!saved || saved.version !== 2) return;
      this.episodes = Array.isArray(saved.episodes) ? saved.episodes.slice(0, this.limit) : [];
      this.seenAgents = new Set(saved.seenAgents || []);
      this.seenLandmarks = new Set(saved.seenLandmarks || []);
      this.visitedLandmarks = new Set(saved.visitedLandmarks || []);
      this.facts = new Map(saved.facts || []);
    } catch (error) {
      console.warn("Could not restore memory for " + this.agentId, error);
    }
  }

  persist() {
    if (!storageAvailable()) return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({
        version: 2,
        episodes: this.episodes,
        seenAgents: [...this.seenAgents],
        seenLandmarks: [...this.seenLandmarks],
        visitedLandmarks: [...this.visitedLandmarks],
        facts: [...this.facts.entries()]
      }));
    } catch (error) {
      console.warn("Could not save memory for " + this.agentId, error);
    }
  }

  remember(type, detail, time = 0) {
    this.episodes.unshift({ type, detail, time });
    if (this.episodes.length > this.limit) this.episodes.length = this.limit;
    this.persist();
  }

  markAgentSeen(id, name, time) {
    if (this.seenAgents.has(id)) return false;
    this.seenAgents.add(id);
    this.remember("discovery", "Met " + name + " for the first time", time);
    return true;
  }

  markLandmarkSeen(item, time) {
    if (this.seenLandmarks.has(item.id)) return false;
    this.seenLandmarks.add(item.id);
    this.facts.set("landmark:" + item.id, item.kind);
    this.remember("discovery", "Discovered " + item.name, time);
    return true;
  }

  markVisited(id, time) {
    this.visitedLandmarks.add(id);
    this.facts.set("visited:" + id, time);
    this.remember("discovery", "Finished exploring " + id, time);
  }

  hasVisited(id) { return this.visitedLandmarks.has(id); }
  hasSeen(id) { return this.seenLandmarks.has(id); }

  repetitionPenalty(type, now) {
    const recent = this.episodes.filter(entry =>
      entry.type === "goal" && entry.detail.startsWith("Chose " + type) &&
      now - entry.time < 24
    );
    if (!recent.length) return 0;
    const newest = Math.max(...recent.map(entry => entry.time));
    return Math.min(0.20, 0.055 * recent.length + 0.08 * Math.max(0, 1 - (now - newest) / 24));
  }

  relationshipExperience(agentId) {
    return this.episodes.filter(entry =>
      entry.type === "relationship" && entry.detail.includes("[" + agentId + "]")
    ).length;
  }

  count(type) { return this.episodes.filter(entry => entry.type === type).length; }
  recall(limit = 6) { return this.episodes.slice(0, limit); }
}
