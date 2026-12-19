import {
  PLAY_MIN,
  PLAY_MAX,
  CENTER,
  POCKETS,
  COIN_RADIUS,
  STRIKER_RADIUS,
  BASELINES,
  COIN_TYPES,
  DIFFICULTIES,
  PHYSICS_CONFIG,
} from './constants.js';

export class CarromAI {
  constructor(difficulty = 'medium') {
    this.setDifficulty(difficulty);
  }

  setDifficulty(difficulty) {
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : 'medium';
    this.config = DIFFICULTIES[this.difficulty];
  }

  /**
   * Computes the best shot for the given AI player.
   * Returns { strikerX, strikerY, vx, vy }.
   */
  chooseShot(player, physics, rules) {
    const coins = physics.coins.filter((c) => !c.pocketed);
    const ownCoins = coins.filter((c) => c.coinType === player.coinType);
    const queenCoin = coins.find((c) => c.coinType === COIN_TYPES.QUEEN);

    const mustCoverQueen = rules.queenPendingPlayer === player.id;
    const canTargetQueen =
      !mustCoverQueen &&
      queenCoin &&
      rules.queenOwner === null &&
      rules.queenPendingPlayer === null &&
      ownCoins.length >= 1;

    const targets = [...ownCoins];
    if (canTargetQueen) {
      targets.push(queenCoin);
    }

    const strikerSpots = this._sampleBaselineSpots(player.side, physics);
    let bestShot = null;
    let bestScore = -Infinity;

    // 1. Evaluate direct pocket shots
    for (const target of targets) {
      const isQueen = target.coinType === COIN_TYPES.QUEEN;

      for (const pocket of POCKETS) {
        const dxCP = pocket.x - target.x;
        const dyCP = pocket.y - target.y;
        const distCP = Math.hypot(dxCP, dyCP);
        if (distCP < 1) continue;

        const uxCP = dxCP / distCP;
        const uyCP = dyCP / distCP;

        // Ghost ball position
        const ghostDist = COIN_RADIUS + STRIKER_RADIUS;
        const gx = target.x - uxCP * ghostDist;
        const gy = target.y - uyCP * ghostDist;

        // Must be inside playing area
        if (
          gx < PLAY_MIN + STRIKER_RADIUS ||
          gx > PLAY_MAX - STRIKER_RADIUS ||
          gy < PLAY_MIN + STRIKER_RADIUS ||
          gy > PLAY_MAX - STRIKER_RADIUS
        ) {
          continue;
        }

        // Check if coin-to-pocket path is clear
        if (!this._isPathClear(target.x, target.y, pocket.x, pocket.y, COIN_RADIUS * 1.85, coins, target)) {
          continue;
        }

        for (const spot of strikerSpots) {
          const dxSG = gx - spot.x;
          const dySG = gy - spot.y;
          const distSG = Math.hypot(dxSG, dySG);
          if (distSG < 10) continue;

          const uxSG = dxSG / distSG;
          const uySG = dySG / distSG;

          // Cut angle alignment
          const cosTheta = uxSG * uxCP + uySG * uyCP;
          if (cosTheta < 0.28) continue; // Too steep (> ~74 deg)

          // Check if striker-to-ghost path is clear
          if (!this._isPathClear(spot.x, spot.y, gx, gy, STRIKER_RADIUS + COIN_RADIUS - 2, coins, target)) {
            continue;
          }

          // Score calculation
          let score = cosTheta * 100 - (distSG + distCP) * 0.06;
          if (isQueen) {
            score += 24 * this.config.queenPriority;
          }

          // Penalize potential striker scratch on thin cuts aimed toward pocket
          if (this.difficulty !== 'easy') {
            const scratchRisk = this._estimateScratchRisk(spot.x, spot.y, uxSG, uySG);
            score -= scratchRisk * 35;
          }

          if (score > bestScore) {
            bestScore = score;
            const baseSpeed = Math.min(
              PHYSICS_CONFIG.MAX_SHOT_SPEED * 0.9,
              Math.max(10.5, (distSG * 0.022 + distCP * 0.028 + 7.5) / Math.max(0.45, cosTheta))
            );
            bestShot = {
              strikerX: spot.x,
              strikerY: spot.y,
              angle: Math.atan2(uySG, uxSG),
              speed: baseSpeed,
            };
          }
        }
      }
    }

    // 2. Bank / Rebound shot fallback (Medium & Hard)
    if (!bestShot && this.config.allowBankShots) {
      bestShot = this._findBankShot(targets, strikerSpots, coins);
    }

    // 3. Fallback: Hit an own coin or break cluster cleanly
    if (!bestShot) {
      bestShot = this._findClusterHit(targets.length ? targets : coins, strikerSpots);
    }

    // 4. Apply difficulty-appropriate human-like jitter
    const jitterRad = ((Math.random() * 2 - 1) * this.config.angleJitterDeg * Math.PI) / 180;
    const powerFactor = 1 + (Math.random() * 2 - 1) * this.config.powerJitter;
    const finalAngle = bestShot.angle + jitterRad;
    const finalSpeed = Math.min(PHYSICS_CONFIG.MAX_SHOT_SPEED, Math.max(8, bestShot.speed * powerFactor));

    return {
      strikerX: bestShot.strikerX,
      strikerY: bestShot.strikerY,
      vx: Math.cos(finalAngle) * finalSpeed,
      vy: Math.sin(finalAngle) * finalSpeed,
    };
  }

  _sampleBaselineSpots(side, physics) {
    const b = BASELINES[side];
    const spots = [];
    const steps = 19;
    for (let i = 0; i < steps; i++) {
      const val = b.min + ((b.max - b.min) * i) / (steps - 1);
      const x = b.axis === 'x' ? val : b.fixed;
      const y = b.axis === 'y' ? val : b.fixed;
      if (physics.isStrikerPositionValid(x, y)) {
        spots.push({ x, y });
      }
    }
    if (spots.length === 0) {
      spots.push(physics.findSafeBaselineSpot(side, CENTER));
    }
    return spots;
  }

  _isPathClear(x1, y1, x2, y2, clearance, coins, ignoreCoin) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1) return true;

    for (const c of coins) {
      if (c === ignoreCoin || c.pocketed) continue;
      const t = Math.max(0, Math.min(1, ((c.x - x1) * dx + (c.y - y1) * dy) / lenSq));
      const projX = x1 + t * dx;
      const projY = y1 + t * dy;
      const dist = Math.hypot(c.x - projX, c.y - projY);
      if (dist < clearance) return false;
    }
    return true;
  }

  _estimateScratchRisk(sx, sy, ux, uy) {
    let risk = 0;
    for (const p of POCKETS) {
      const dx = p.x - sx;
      const dy = p.y - sy;
      const proj = dx * ux + dy * uy;
      if (proj <= 0) continue;
      const perp = Math.abs(dx * uy - dy * ux);
      if (perp < 38) {
        risk = Math.max(risk, 1 - perp / 38);
      }
    }
    return risk;
  }

  _findBankShot(targets, strikerSpots, coins) {
    const minW = PLAY_MIN + STRIKER_RADIUS;
    const maxW = PLAY_MAX - STRIKER_RADIUS;

    const mirrors = [
      (x, y) => ({ x, y: 2 * minW - y }), // Top wall
      (x, y) => ({ x, y: 2 * maxW - y }), // Bottom wall
      (x, y) => ({ x: 2 * minW - x, y }), // Left wall
      (x, y) => ({ x: 2 * maxW - x, y }), // Right wall
    ];

    let best = null;
    let bestScore = -Infinity;

    for (const target of targets) {
      for (const pocket of POCKETS) {
        const dxCP = pocket.x - target.x;
        const dyCP = pocket.y - target.y;
        const distCP = Math.hypot(dxCP, dyCP);
        if (distCP < 1) continue;
        const uxCP = dxCP / distCP;
        const uyCP = dyCP / distCP;

        const gx = target.x - uxCP * (COIN_RADIUS + STRIKER_RADIUS);
        const gy = target.y - uyCP * (COIN_RADIUS + STRIKER_RADIUS);

        for (const mirrorFn of mirrors) {
          const mg = mirrorFn(gx, gy);
          for (const spot of strikerSpots) {
            const dx = mg.x - spot.x;
            const dy = mg.y - spot.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 40) continue;
            const ux = dx / dist;
            const uy = dy / dist;

            // Check clear path from spot to target's ghost ball roughly
            if (this._isPathClear(spot.x, spot.y, gx, gy, STRIKER_RADIUS, coins, target)) {
              const score = 40 - dist * 0.04;
              if (score > bestScore) {
                bestScore = score;
                best = {
                  strikerX: spot.x,
                  strikerY: spot.y,
                  angle: Math.atan2(uy, ux),
                  speed: Math.min(PHYSICS_CONFIG.MAX_SHOT_SPEED * 0.85, 16 + dist * 0.015),
                };
              }
            }
          }
        }
      }
    }
    return best;
  }

  _findClusterHit(targets, strikerSpots) {
    const spot = strikerSpots[Math.floor(strikerSpots.length / 2)];
    if (!targets.length) {
      return {
        strikerX: spot.x,
        strikerY: spot.y,
        angle: Math.atan2(CENTER - spot.y, CENTER - spot.x),
        speed: 18,
      };
    }

    // Pick closest target coin
    let chosen = targets[0];
    let minD = Infinity;
    for (const t of targets) {
      const d = Math.hypot(t.x - spot.x, t.y - spot.y);
      if (d < minD) {
        minD = d;
        chosen = t;
      }
    }

    return {
      strikerX: spot.x,
      strikerY: spot.y,
      angle: Math.atan2(chosen.y - spot.y, chosen.x - spot.x),
      speed: 21,
    };
  }
}
