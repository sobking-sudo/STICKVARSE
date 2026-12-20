const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class DesktopPhysics {
  constructor(root) {
    this.root = root;
    this.accumulator = 0;
    this.fixedStep = 1 / 120;
    this.gravity = 1480;
    this.maxSubsteps = 10;
  }

  update(actors, platforms, frameDt, solids = []) {
    this.accumulator += clamp(frameDt, 0, 0.05);
    let steps = 0;
    while (this.accumulator >= this.fixedStep && steps < this.maxSubsteps) {
      this.step(actors, platforms, this.fixedStep, solids);
      this.accumulator -= this.fixedStep;
      steps += 1;
    }
    if (steps === this.maxSubsteps) this.accumulator = 0;
  }

  step(actors, platforms, dt, solids = []) {
    const bounds = this.root.getBoundingClientRect();
    const width = Math.max(1, bounds.width);
    const height = Math.max(1, bounds.height);

    for (const actor of actors) {
      const halfWidth = actor.width * 0.5;
      const desiredVelocity = (actor.moveDir || 0) * actor.maxSpeed;
      const acceleration = actor.grounded ? 1280 : 650;
      const difference = desiredVelocity - actor.vx;
      actor.vx += clamp(difference, -acceleration * dt, acceleration * dt);

      if (actor.grounded && Math.abs(actor.moveDir || 0) < 0.01) {
        actor.vx *= Math.exp(-10.5 * dt);
        if (Math.abs(actor.vx) < 2) actor.vx = 0;
      }

      if (actor.jumpRequested && actor.grounded && actor.jumpCooldown <= 0) {
        actor.vy = -actor.jumpPower;
        actor.grounded = false;
        actor.platformId = null;
        actor.jumpRequested = false;
        actor.jumpCooldown = 0.28;
        actor.landPulse = 0;
        actor.gesture = "jump";
        actor.gestureTime = 0.35;
      } else {
        actor.jumpRequested = false;
      }

      actor.jumpCooldown = Math.max(0, actor.jumpCooldown - dt);
      const oldY = actor.y;
      const previousX = actor.x;
      actor.x += actor.vx * dt;

      // Solid voxel blocks stop horizontal movement instead of letting characters pass through them.
      if (solids.length) {
        const bodyTop = actor.y - actor.height;
        const bodyBottom = actor.y;
        for (const solid of solids) {
          const verticalOverlap = bodyBottom > solid.top + 0.5 &&
            bodyTop < solid.bottom - 0.5;
          if (!verticalOverlap) continue;

          const charLeft = actor.x - halfWidth;
          const charRight = actor.x + halfWidth;
          const overlapsX = charRight > solid.left && charLeft < solid.right;
          if (!overlapsX) continue;

          if (actor.vx > 0 && previousX + halfWidth <= solid.left + 1) {
            actor.x = solid.left - halfWidth;
            actor.vx = 0;
          } else if (actor.vx < 0 && previousX - halfWidth >= solid.right - 1) {
            actor.x = solid.right + halfWidth;
            actor.vx = 0;
          } else if (previousX < (solid.left + solid.right) * 0.5) {
            actor.x = solid.left - halfWidth;
            actor.vx = Math.min(0, actor.vx);
          } else {
            actor.x = solid.right + halfWidth;
            actor.vx = Math.max(0, actor.vx);
          }
        }
      }

      if (actor.x < halfWidth + 4) {
        actor.x = halfWidth + 4;
        actor.vx = Math.max(0, actor.vx) * 0.18;
      } else if (actor.x > width - halfWidth - 4) {
        actor.x = width - halfWidth - 4;
        actor.vx = Math.min(0, actor.vx) * 0.18;
      }

      const currentPlatform = actor.grounded
        ? platforms.find(platform =>
            platform.id === actor.platformId &&
            actor.x + halfWidth > platform.left &&
            actor.x - halfWidth < platform.right &&
            Math.abs(actor.y - platform.y) < 3
          )
        : null;

      if (currentPlatform) {
        actor.y = currentPlatform.y;
        actor.vy = 0;
      } else {
        actor.grounded = false;
        actor.vy = Math.min(1040, actor.vy + this.gravity * dt);
        const nextY = actor.y + actor.vy * dt;
        let landing = null;

        if (actor.vy >= 0) {
          for (const platform of platforms) {
            const overlaps = actor.x + halfWidth > platform.left &&
              actor.x - halfWidth < platform.right;
            const crossedTop = oldY <= platform.y + 2 && nextY >= platform.y;
            if (overlaps && crossedTop && (!landing || platform.y < landing.y)) {
              landing = platform;
            }
          }
        }

        if (landing) {
          actor.y = landing.y;
          actor.vy = 0;
          actor.grounded = true;
          actor.platformId = landing.id;
          actor.landPulse = 1;
          actor.gesture = "land";
          actor.gestureTime = 0.22;
          actor.dust = Math.min(1, (actor.dust || 0) + 0.7);
        } else {
          actor.y = nextY;
        }
      }

      actor.landPulse = Math.max(0, (actor.landPulse || 0) - dt * 3.8);
      actor.dust = Math.max(0, (actor.dust || 0) - dt * 2.8);
      actor.gestureTime = Math.max(0, (actor.gestureTime || 0) - dt);
      actor.combatFlash = Math.max(0, (actor.combatFlash || 0) - dt);
      actor.sparLockedUntil = Math.max(0, (actor.sparLockedUntil || 0) - dt);

      if (actor.y > height + 90) {
        actor.y = height - 46;
        actor.vy = 0;
        actor.grounded = true;
        actor.platformId = "desktop-floor";
        actor.landPulse = 0.8;
      }
    }

    // Lightweight body-to-body contact: characters have weight and bump one another.
    for (let i = 0; i < actors.length; i += 1) {
      for (let j = i + 1; j < actors.length; j += 1) {
        const a = actors[i];
        const b = actors[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) < 16 && Math.abs(dy) < 34) {
          const direction = dx === 0 ? (i % 2 ? -1 : 1) : Math.sign(dx);
          const overlap = 16 - Math.abs(dx);
          a.x -= direction * overlap * 0.5;
          b.x += direction * overlap * 0.5;
          a.vx -= direction * 18;
          b.vx += direction * 18;
          if (a.grounded && b.grounded) {
            if (a.gesture !== "strike" && a.gesture !== "dodge") a.gesture = "bump";
            if (b.gesture !== "strike" && b.gesture !== "dodge") b.gesture = "bump";
            a.gestureTime = 0.18;
            b.gestureTime = 0.18;
          }
        }
      }
    }
  }
}
