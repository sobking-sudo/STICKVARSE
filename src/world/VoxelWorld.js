const BLOCKS = {
  grass: { front: "#668f46", top: "#8fba5b", side: "#456a35", drop: "dirt" },
  dirt: { front: "#8c6242", top: "#b07a50", side: "#63432f" },
  wood: { front: "#99683d", top: "#c39158", side: "#6d482c" },
  leaves: { front: "#477d4a", top: "#70a95d", side: "#315d3a" },
  stone: { front: "#737f8c", top: "#a7b0b9", side: "#4d5965" },
  coal: { front: "#3e454d", top: "#737b82", side: "#262d34" },
  planks: { front: "#bb8a50", top: "#dfb675", side: "#8a6037" },
  brick: { front: "#a85e55", top: "#d18475", side: "#74413d" }
};

const keyOf = (x, y) => x + "," + y;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class VoxelWorld {
  constructor() {
    this.tile = 22;
    this.originX = 0;
    this.floorY = 0;
    this.columns = 0;
    this.blocks = new Map();
    this.revision = 0;
    this.storageKey = "stickverse.voxel-world.v1";
    this.loaded = false;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved && saved.version === 1 && Array.isArray(saved.blocks)) {
          this.blocks = new Map(saved.blocks);
          this.loaded = true;
        }
      }
    } catch (error) {
      this.blocks = new Map();
    }
  }

  save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({
        version: 1,
        blocks: Array.from(this.blocks.entries())
      }));
    } catch (error) {
      // The world remains playable when browser storage is unavailable.
    }
  }

  configure(stageRect, floorY) {
    if (!stageRect || stageRect.width < 180 || stageRect.height < 100) return;
    this.tile = clamp(Math.round(stageRect.width / 48), 18, 25);
    this.columns = Math.max(12, Math.floor(stageRect.width / this.tile));
    this.originX = stageRect.left + (stageRect.width - this.columns * this.tile) / 2;
    this.floorY = floorY;
    this.width = this.columns * this.tile;
    this.leftBound = this.originX + 22;
    this.rightBound = this.originX + this.width - 22;

    if (!this.loaded || this.blocks.size === 0) this.seed();
  }

  seed() {
    this.blocks.clear();
    const leftTree = 4;
    const rightRock = Math.max(leftTree + 8, this.columns - 6);

    // A small side-view voxel landscape. Blocks are shared by every character.
    const addTree = (x) => {
      this.set(x, 0, "wood");
      this.set(x, 1, "wood");
      this.set(x - 1, 1, "leaves");
      this.set(x + 1, 1, "leaves");
      this.set(x - 1, 2, "leaves");
      this.set(x + 1, 2, "leaves");
    };
    const addRock = (x) => {
      this.set(x, 0, "stone");
      this.set(x + 1, 0, "stone");
      this.set(x, 1, "coal");
      this.set(x - 1, 1, "stone");
    };

    addTree(leftTree);
    addTree(Math.floor(this.columns * 0.31));
    addTree(Math.floor(this.columns * 0.68));
    addRock(rightRock);
    addRock(Math.floor(this.columns * 0.52));

    const middle = Math.floor(this.columns / 2);
    this.set(middle - 4, 0, "dirt");
    this.set(middle + 4, 0, "dirt");

    this.loaded = true;
    this.revision += 1;
    this.save();
  }

  set(x, y, type) {
    if (y < 0 || y > 12 || x < 0 || x >= this.columns) return false;
    this.blocks.set(keyOf(x, y), type);
    return true;
  }

  hasBlock(x, y) {
    return this.blocks.has(keyOf(x, y));
  }

  getBlock(x, y) {
    return this.blocks.get(keyOf(x, y)) || null;
  }

  gridXToScreen(x) {
    return this.originX + (x + 0.5) * this.tile;
  }

  gridYToScreen(y) {
    return this.floorY - (y + 0.5) * this.tile;
  }

  screenToGridX(x) {
    return Math.floor((x - this.originX) / this.tile);
  }

  makeBlueprint(kind) {
    if (kind === "wall") {
      return [
        { x: 0, y: 0 }, { x: 1, y: 0 },
        { x: 0, y: 1 }, { x: 1, y: 1 }
      ];
    }
    if (kind === "arch") {
      return [
        { x: 0, y: 0 }, { x: 2, y: 0 },
        { x: 0, y: 1 }, { x: 2, y: 1 },
        { x: 0, y: 2 }, { x: 1, y: 2 }, { x: 2, y: 2 }
      ];
    }
    return [
      { x: 0, y: 0 }, { x: 0, y: 1 },
      { x: 0, y: 2 }, { x: 0, y: 3 }
    ];
  }

  findBuildAnchor(screenX, blueprint) {
    const width = Math.max(...blueprint.map(cell => cell.x)) + 1;
    const base = clamp(this.screenToGridX(screenX), 2, this.columns - width - 2);
    const offsets = [0, -4, 4, -8, 8, -12, 12, -2, 2];

    for (const offset of offsets) {
      const anchor = clamp(base + offset, 1, this.columns - width - 1);
      const planned = new Set();
      let valid = true;

      for (const cell of blueprint) {
        const x = anchor + cell.x;
        const y = cell.y;
        if (this.hasBlock(x, y)) {
          valid = false;
          break;
        }
        if (y > 0 &&
            !this.hasBlock(x, y - 1) &&
            !planned.has(keyOf(x, y - 1)) &&
            !planned.has(keyOf(x - 1, y)) &&
            !planned.has(keyOf(x + 1, y))) {
          valid = false;
          break;
        }
        planned.add(keyOf(x, y));
      }
      if (valid) return anchor;
    }
    return null;
  }

  findMineTarget(actorX, actorY, inventory) {
    const entries = [];
    for (const [key, type] of this.blocks.entries()) {
      const [gx, gy] = key.split(",").map(Number);
      if (gy < 0 || this.hasBlock(gx, gy + 1)) continue;
      if (type === "leaves") continue;

      const x = this.gridXToScreen(gx);
      const y = this.gridYToScreen(gy);
      const count = inventory[type] || 0;
      const preference = count >= 5 ? 90 : count >= 3 ? 35 : 0;
      const distance = Math.abs(x - actorX) + Math.abs(y - (actorY - 28)) * 1.2 + preference;
      entries.push({ gx, gy, x, y, type, distance });
    }
    entries.sort((a, b) => a.distance - b.distance);
    return entries.length && entries[0].distance < 520 ? entries[0] : null;
  }

  mine(gx, gy, inventory) {
    const key = keyOf(gx, gy);
    const type = this.blocks.get(key);
    if (!type || gy < 0) return null;
    this.blocks.delete(key);
    const drop = BLOCKS[type]?.drop || type;
    inventory[drop] = (inventory[drop] || 0) + 1;
    this.revision += 1;
    this.save();
    return drop;
  }

  canPlace(gx, gy) {
    if (gx < 0 || gx >= this.columns || gy < 0 || gy > 8 || this.hasBlock(gx, gy)) return false;
    if (gy === 0) return true;
    return this.hasBlock(gx, gy - 1) ||
      this.hasBlock(gx - 1, gy) ||
      this.hasBlock(gx + 1, gy);
  }

  place(gx, gy, type) {
    if (!BLOCKS[type] || !this.canPlace(gx, gy)) return false;
    this.blocks.set(keyOf(gx, gy), type);
    this.revision += 1;
    this.save();
    return true;
  }

  getPlatforms() {
    const byRow = new Map();
    for (const [key] of this.blocks.entries()) {
      const [gx, gy] = key.split(",").map(Number);
      if (this.hasBlock(gx, gy + 1)) continue;
      if (!byRow.has(gy)) byRow.set(gy, []);
      byRow.get(gy).push(gx);
    }

    const platforms = [];
    for (const [gy, columns] of byRow.entries()) {
      columns.sort((a, b) => a - b);
      let start = null;
      let previous = null;
      for (const column of columns) {
        if (start === null) start = column;
        if (previous !== null && column > previous + 1) {
          platforms.push(this.platformFor(gy, start, previous));
          start = column;
        }
        previous = column;
      }
      if (start !== null) platforms.push(this.platformFor(gy, start, previous));
    }
    return platforms;
  }

  platformFor(gy, start, end) {
    return {
      id: "voxel-" + gy + "-" + start,
      left: this.originX + start * this.tile,
      right: this.originX + (end + 1) * this.tile,
      y: this.floorY - (gy + 1) * this.tile
    };
  }

  getSolids() {
    const solids = [];
    for (const [key, type] of this.blocks.entries()) {
      if (type === "leaves") continue;
      const [gx, gy] = key.split(",").map(Number);
      solids.push({
        left: this.originX + gx * this.tile,
        right: this.originX + (gx + 1) * this.tile,
        top: this.floorY - (gy + 1) * this.tile,
        bottom: this.floorY - gy * this.tile
      });
    }
    return solids;
  }


  hasObstacleOnPath(actor, targetX) {
    const from = actor.x;
    const minX = Math.min(from, targetX) - actor.width * 0.5;
    const maxX = Math.max(from, targetX) + actor.width * 0.5;
    const bodyTop = actor.y - actor.height;
    const bodyBottom = actor.y;
    return this.getSolids().some(solid => {
      const crossesPath = solid.right > minX && solid.left < maxX;
      const overlapsBody = bodyBottom > solid.top + 0.5 &&
        bodyTop < solid.bottom - 0.5;
      return crossesPath && overlapsBody;
    });
  }

  craft(inventory) {
    if ((inventory.wood || 0) >= 2) {
      inventory.wood -= 2;
      inventory.planks = (inventory.planks || 0) + 4;
      return { input: "wood", output: "planks", amount: 4 };
    }
    if ((inventory.stone || 0) >= 3) {
      inventory.stone -= 3;
      inventory.brick = (inventory.brick || 0) + 2;
      return { input: "stone", output: "brick", amount: 2 };
    }
    return null;
  }

  render(ctx, stageRect) {
    if (!stageRect || this.columns < 1) return;
    const size = this.tile;
    ctx.save();
    ctx.beginPath();
    ctx.rect(stageRect.left, stageRect.top, stageRect.width, stageRect.height);
    ctx.clip();

    const groundTop = this.floorY;
    for (let gx = 0; gx < this.columns; gx += 1) {
      this.drawCube(ctx, this.gridXToScreen(gx), groundTop + size * 0.5, size, "grass", true);
    }

    const ordered = Array.from(this.blocks.entries()).map(([key, type]) => {
      const [gx, gy] = key.split(",").map(Number);
      return { gx, gy, type };
    }).sort((a, b) => a.gy - b.gy || a.gx - b.gx);

    for (const block of ordered) {
      this.drawCube(ctx, this.gridXToScreen(block.gx), this.gridYToScreen(block.gy), size, block.type, false);
    }

    ctx.strokeStyle = "rgba(222,244,206,0.38)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.originX, this.floorY);
    ctx.lineTo(this.originX + this.columns * size, this.floorY);
    ctx.stroke();
    ctx.restore();
  }

  drawCube(ctx, centerX, centerY, size, type, ground) {
    const palette = BLOCKS[type] || BLOCKS.dirt;
    const half = size * 0.5;
    const topY = centerY - half;
    const left = centerX - half;
    const faceHeight = ground ? size : size - 3;

    ctx.fillStyle = palette.front;
    ctx.fillRect(left, topY + 3, size, faceHeight - 3);
    ctx.fillStyle = palette.side;
    ctx.beginPath();
    ctx.moveTo(centerX, topY + 3);
    ctx.lineTo(centerX + half, topY + 3);
    ctx.lineTo(centerX + half, topY + faceHeight);
    ctx.lineTo(centerX, topY + faceHeight);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = palette.top;
    ctx.beginPath();
    ctx.moveTo(left, topY + 3);
    ctx.lineTo(centerX, topY - 2);
    ctx.lineTo(centerX + half, topY + 3);
    ctx.lineTo(centerX, topY + 8);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.rect(left + 1, topY + 4, size - 2, faceHeight - 5);
    ctx.clip();
    const seed = Math.abs(Math.floor(centerX * 7 + centerY * 3 + type.length * 19));
    for (let i = 0; i < 6; i += 1) {
      const px = left + 2 + ((seed + i * 7) % Math.max(4, size - 5));
      const py = topY + 5 + ((seed + i * 11) % Math.max(4, faceHeight - 7));
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.10)" : "rgba(20,20,20,0.10)";
      ctx.fillRect(px, py, 2 + (i % 2), 2);
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(15,25,22,0.38)";
    ctx.lineWidth = 1;
    ctx.strokeRect(left + 0.5, topY + 3.5, size - 1, faceHeight - 4);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.moveTo(left + 2, topY + 5);
    ctx.lineTo(centerX - 1, topY + 1);
    ctx.stroke();
  }
}
