import {
  BOARD_SIZE,
  PLAY_MIN,
  PLAY_MAX,
  CENTER,
  POCKETS,
  POCKET_CAPTURE_RADIUS,
  COIN_RADIUS,
  STRIKER_RADIUS,
  BASELINES,
  COIN_TYPES,
  GAME_MODES,
  PHYSICS_CONFIG,
} from './constants.js';

export class CarromPhysics {
  constructor(onCollision, onPocket) {
    this.Matter = window.Matter;
    this.onCollision = onCollision;
    this.onPocket = onPocket;

    this.engine = null;
    this.coins = [];
    this.striker = null;
    this.walls = [];
    this.accumulator = 0;
  }

  initWorld() {
    const { Engine, World, Bodies, Events } = this.Matter;

    this.engine = Engine.create({
      gravity: { x: 0, y: 0, scale: 0 },
      positionIterations: 10,
      velocityIterations: 8,
    });

    this.coins = [];
    this.striker = null;
    this.walls = [];
    this.accumulator = 0;

    // Build 4 main wooden cushion walls with corner pocket openings
    const wallThickness = 120;
    const halfWall = wallThickness / 2;
    const pocketClearance = 66;
    const spanLen = PLAY_MAX - PLAY_MIN - pocketClearance * 2;
    const spanCenter = CENTER;

    const wallDefs = [
      // Top
      { x: spanCenter, y: PLAY_MIN - halfWall, w: spanLen, h: wallThickness },
      // Bottom
      { x: spanCenter, y: PLAY_MAX + halfWall, w: spanLen, h: wallThickness },
      // Left
      { x: PLAY_MIN - halfWall, y: spanCenter, w: wallThickness, h: spanLen },
      // Right
      { x: PLAY_MAX + halfWall, y: spanCenter, w: wallThickness, h: spanLen },
    ];

    // Outer containment walls behind the frame so nothing can ever escape
    const outerWalls = [
      { x: CENTER, y: -40, w: BOARD_SIZE + 160, h: 80 },
      { x: CENTER, y: BOARD_SIZE + 40, w: BOARD_SIZE + 160, h: 80 },
      { x: -40, y: CENTER, w: 80, h: BOARD_SIZE + 160 },
      { x: BOARD_SIZE + 40, y: CENTER, w: 80, h: BOARD_SIZE + 160 },
    ];

    for (const wd of [...wallDefs, ...outerWalls]) {
      const wall = Bodies.rectangle(wd.x, wd.y, wd.w, wd.h, {
        isStatic: true,
        restitution: PHYSICS_CONFIG.WALL_RESTITUTION,
        friction: 0.01,
        frictionStatic: 0.01,
        label: 'wall',
      });
      this.walls.push(wall);
    }

    World.add(this.engine.world, this.walls);

    Events.on(this.engine, 'collisionStart', (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        const relVx = bodyA.velocity.x - bodyB.velocity.x;
        const relVy = bodyA.velocity.y - bodyB.velocity.y;
        const speed = Math.hypot(relVx, relVy);
        if (speed < 0.45) continue;

        const isWall = bodyA.label === 'wall' || bodyB.label === 'wall';
        if (this.onCollision) {
          this.onCollision(isWall, Math.min(1, speed / 18));
        }
      }
    });
  }

  setupRack(mode) {
    this.initWorld();
    const { World } = this.Matter;

    // Queen at center
    this._createCoin(CENTER, CENTER, COIN_TYPES.QUEEN);

    if (mode === GAME_MODES.ONE_V_ONE) {
      // Standard 19-coin hexagonal rack (9 White, 9 Black, 1 Queen)
      const spacing = COIN_RADIUS * 2 + 1.2;

      // Inner ring: 6 coins alternating White and Black
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3 - Math.PI / 2;
        const x = CENTER + Math.cos(angle) * spacing;
        const y = CENTER + Math.sin(angle) * spacing;
        const type = i % 2 === 0 ? COIN_TYPES.WHITE : COIN_TYPES.BLACK;
        this._createCoin(x, y, type);
      }

      // Outer ring: 12 coins (6 corners + 6 edge midpoints)
      let whiteLeft = 6;
      let blackLeft = 6;
      for (let i = 0; i < 12; i++) {
        let x, y;
        if (i % 2 === 0) {
          const cornerIdx = i / 2;
          const angle = (cornerIdx * Math.PI) / 3 - Math.PI / 2;
          x = CENTER + Math.cos(angle) * (spacing * 2);
          y = CENTER + Math.sin(angle) * (spacing * 2);
        } else {
          const c1 = Math.floor(i / 2);
          const c2 = (c1 + 1) % 6;
          const a1 = (c1 * Math.PI) / 3 - Math.PI / 2;
          const a2 = (c2 * Math.PI) / 3 - Math.PI / 2;
          x = CENTER + (Math.cos(a1) + Math.cos(a2)) * spacing;
          y = CENTER + (Math.sin(a1) + Math.sin(a2)) * spacing;
        }
        // Classic Y-formation: corners are white (even i/2 === 0,2,4 -> wait: 3 white corners)
        let type;
        if (i % 4 === 0 && whiteLeft > 0) {
          type = COIN_TYPES.WHITE;
          whiteLeft--;
        } else if (i % 2 === 0 && blackLeft > 0) {
          type = COIN_TYPES.BLACK;
          blackLeft--;
        } else if (whiteLeft > blackLeft) {
          type = COIN_TYPES.WHITE;
          whiteLeft--;
        } else {
          type = COIN_TYPES.BLACK;
          blackLeft--;
        }
        this._createCoin(x, y, type);
      }
    } else {
      // 1v3 Mode: 4 coins per player (White, Black, Gold, Teal) + Queen = 17 coins
      const colors = [COIN_TYPES.WHITE, COIN_TYPES.GOLD, COIN_TYPES.BLACK, COIN_TYPES.TEAL];
      const innerR = COIN_RADIUS * 2.65;
      const outerR = COIN_RADIUS * 4.85;

      // Inner ring of 8 coins (2 of each color, 4-fold symmetric)
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4 + Math.PI / 8;
        const x = CENTER + Math.cos(angle) * innerR;
        const y = CENTER + Math.sin(angle) * innerR;
        this._createCoin(x, y, colors[i % 4]);
      }

      // Outer ring of 8 coins (2 of each color, offset)
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const x = CENTER + Math.cos(angle) * outerR;
        const y = CENTER + Math.sin(angle) * outerR;
        this._createCoin(x, y, colors[(i + 2) % 4]);
      }
    }

    // Create striker body (initially placed on South baseline)
    this.striker = this._createStriker(CENTER, BASELINES[0].fixed);
    World.add(this.engine.world, [
      ...this.coins.map((c) => c.body),
      this.striker.body,
    ]);
  }

  _createCoin(x, y, coinType) {
    const { Bodies } = this.Matter;
    const body = Bodies.circle(x, y, COIN_RADIUS, {
      restitution: PHYSICS_CONFIG.COIN_RESTITUTION,
      friction: 0.015,
      frictionStatic: 0.02,
      frictionAir: PHYSICS_CONFIG.AIR_FRICTION,
      mass: PHYSICS_CONFIG.COIN_MASS,
      inertia: Infinity, // Prevent unwanted spin slowdown artifacts
      label: 'coin',
    });
    const coin = {
      id: `coin_${this.coins.length}_${coinType}`,
      coinType,
      body,
      x,
      y,
      pocketed: false,
    };
    this.coins.push(coin);
    return coin;
  }

  _createStriker(x, y) {
    const { Bodies } = this.Matter;
    const body = Bodies.circle(x, y, STRIKER_RADIUS, {
      restitution: PHYSICS_CONFIG.STRIKER_RESTITUTION,
      friction: 0.015,
      frictionStatic: 0.02,
      frictionAir: PHYSICS_CONFIG.AIR_FRICTION * 0.92,
      mass: PHYSICS_CONFIG.STRIKER_MASS,
      inertia: Infinity,
      label: 'striker',
    });
    return {
      id: 'striker',
      coinType: COIN_TYPES.STRIKER,
      body,
      x,
      y,
      pocketed: false,
    };
  }

  setStrikerActive(active) {
    if (!this.striker) return;
    const { Body } = this.Matter;
    this.striker.pocketed = !active;
    this.striker.body.isSensor = !active;
    if (!active) {
      Body.setVelocity(this.striker.body, { x: 0, y: 0 });
      Body.setPosition(this.striker.body, { x: -500, y: -500 });
    }
  }

  placeStriker(x, y) {
    if (!this.striker) return;
    const { Body } = this.Matter;
    this.striker.pocketed = false;
    this.striker.body.isSensor = false;
    Body.setVelocity(this.striker.body, { x: 0, y: 0 });
    Body.setPosition(this.striker.body, { x, y });
    this.striker.x = x;
    this.striker.y = y;
  }

  shootStriker(vx, vy) {
    if (!this.striker || this.striker.pocketed) return;
    const { Body } = this.Matter;
    this.striker.body.isSensor = false;
    Body.setVelocity(this.striker.body, { x: vx, y: vy });
  }

  isStrikerPositionValid(x, y) {
    const minDist = STRIKER_RADIUS + COIN_RADIUS + 1.5;
    for (const c of this.coins) {
      if (c.pocketed) continue;
      if (Math.hypot(c.x - x, c.y - y) < minDist) {
        return false;
      }
    }
    return true;
  }

  findSafeBaselineSpot(side, preferredCoord = CENTER) {
    const b = BASELINES[side];
    const clamped = Math.max(b.min, Math.min(b.max, preferredCoord));
    const check = (val) => {
      const x = b.axis === 'x' ? val : b.fixed;
      const y = b.axis === 'y' ? val : b.fixed;
      return this.isStrikerPositionValid(x, y) ? { x, y } : null;
    };

    const direct = check(clamped);
    if (direct) return direct;

    for (let offset = 6; offset <= b.max - b.min; offset += 6) {
      if (clamped + offset <= b.max) {
        const right = check(clamped + offset);
        if (right) return right;
      }
      if (clamped - offset >= b.min) {
        const left = check(clamped - offset);
        if (left) return left;
      }
    }
    // Fallback if entire baseline is somehow crowded
    return {
      x: b.axis === 'x' ? clamped : b.fixed,
      y: b.axis === 'y' ? clamped : b.fixed,
    };
  }

  returnCoinToCenter(coin) {
    if (!coin) return;
    const { Body } = this.Matter;
    const spot = this._findSafeCenterSpot();
    coin.pocketed = false;
    coin.body.isSensor = false;
    Body.setVelocity(coin.body, { x: 0, y: 0 });
    Body.setPosition(coin.body, spot);
    coin.x = spot.x;
    coin.y = spot.y;
  }

  _findSafeCenterSpot() {
    const minDist = COIN_RADIUS * 2 + 2;
    const isFree = (x, y) => {
      if (x < PLAY_MIN + COIN_RADIUS + 10 || x > PLAY_MAX - COIN_RADIUS - 10) return false;
      if (y < PLAY_MIN + COIN_RADIUS + 10 || y > PLAY_MAX - COIN_RADIUS - 10) return false;
      for (const c of this.coins) {
        if (c.pocketed) continue;
        if (Math.hypot(c.x - x, c.y - y) < minDist) return false;
      }
      return true;
    };

    if (isFree(CENTER, CENTER)) return { x: CENTER, y: CENTER };

    for (let r = 8; r < 220; r += 8) {
      const steps = Math.max(8, Math.round((2 * Math.PI * r) / 14));
      for (let i = 0; i < steps; i++) {
        const a = (i * Math.PI * 2) / steps;
        const cx = CENTER + Math.cos(a) * r;
        const cy = CENTER + Math.sin(a) * r;
        if (isFree(cx, cy)) return { x: cx, y: cy };
      }
    }
    return { x: CENTER, y: CENTER };
  }

  /**
   * Advances physics with a fixed timestep. Returns true if any body is still moving.
   */
  step(dtMs) {
    if (!this.engine) return false;
    const { Engine, Body } = this.Matter;

    const clampedDt = Math.min(dtMs, PHYSICS_CONFIG.MAX_ACCUMULATED_MS);
    this.accumulator += clampedDt;

    const subSteps = 2;
    const subDt = PHYSICS_CONFIG.FIXED_DT / subSteps;

    while (this.accumulator >= PHYSICS_CONFIG.FIXED_DT) {
      for (let s = 0; s < subSteps; s++) {
        Engine.update(this.engine, subDt);
        this._syncAndCheckPockets();
      }
      this.accumulator -= PHYSICS_CONFIG.FIXED_DT;
    }

    // Check if all active bodies have come to a complete stop
    let anyMoving = false;
    const thresh = PHYSICS_CONFIG.STOP_SPEED_THRESHOLD;

    for (const c of this.coins) {
      if (c.pocketed) continue;
      const spd = Math.hypot(c.body.velocity.x, c.body.velocity.y);
      if (spd < thresh) {
        if (spd > 0) Body.setVelocity(c.body, { x: 0, y: 0 });
      } else {
        anyMoving = true;
      }
    }

    if (this.striker && !this.striker.pocketed) {
      const spd = Math.hypot(this.striker.body.velocity.x, this.striker.body.velocity.y);
      if (spd < thresh) {
        if (spd > 0) Body.setVelocity(this.striker.body, { x: 0, y: 0 });
      } else {
        anyMoving = true;
      }
    }

    return anyMoving;
  }

  _syncAndCheckPockets() {
    const { Body } = this.Matter;

    for (const c of this.coins) {
      if (c.pocketed) continue;
      c.x = c.body.position.x;
      c.y = c.body.position.y;

      for (const p of POCKETS) {
        if (Math.hypot(c.x - p.x, c.y - p.y) <= POCKET_CAPTURE_RADIUS) {
          c.pocketed = true;
          c.body.isSensor = true;
          Body.setVelocity(c.body, { x: 0, y: 0 });
          Body.setPosition(c.body, { x: -400, y: -400 });
          if (this.onPocket) this.onPocket(c, p);
          break;
        }
      }
    }

    if (this.striker && !this.striker.pocketed) {
      this.striker.x = this.striker.body.position.x;
      this.striker.y = this.striker.body.position.y;

      for (const p of POCKETS) {
        if (Math.hypot(this.striker.x - p.x, this.striker.y - p.y) <= POCKET_CAPTURE_RADIUS + 2) {
          this.striker.pocketed = true;
          this.striker.body.isSensor = true;
          Body.setVelocity(this.striker.body, { x: 0, y: 0 });
          Body.setPosition(this.striker.body, { x: -500, y: -500 });
          if (this.onPocket) this.onPocket(this.striker, p);
          break;
        }
      }
    }
  }
}
