import {
  BOARD_SIZE,
  FRAME_WIDTH,
  PLAY_MIN,
  PLAY_MAX,
  PLAY_SIZE,
  CENTER,
  POCKETS,
  POCKET_RADIUS,
  COIN_RADIUS,
  STRIKER_RADIUS,
  BASELINES,
  SIDES,
  COIN_TYPES,
  COIN_VISUALS,
} from './constants.js';

export class BoardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.boardCache = document.createElement('canvas');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.displaySize = 600;
    this.particles = [];
    this.pocketAnims = [];
    this.buildBoardCache();
    this.resize(480);
  }

  resize(pixelSize) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.displaySize = pixelSize;
    this.canvas.width = Math.round(pixelSize * this.dpr);
    this.canvas.height = Math.round(pixelSize * this.dpr);
    this.canvas.style.width = `${pixelSize}px`;
    this.canvas.style.height = `${pixelSize}px`;
  }

  /**
   * Pre-renders the static wooden board, markings, and pockets to an offscreen canvas.
   */
  buildBoardCache() {
    const size = BOARD_SIZE * 2; // 2000x2000 crisp offscreen cache
    this.boardCache.width = size;
    this.boardCache.height = size;
    const ctx = this.boardCache.getContext('2d');
    ctx.save();
    ctx.scale(2, 2);

    // 1. Outer Mahogany Frame
    const frameGrad = ctx.createLinearGradient(0, 0, BOARD_SIZE, BOARD_SIZE);
    frameGrad.addColorStop(0, '#5a2e16');
    frameGrad.addColorStop(0.5, '#3e1e0d');
    frameGrad.addColorStop(1, '#2b1307');

    this._roundRect(ctx, 0, 0, BOARD_SIZE, BOARD_SIZE, 36);
    ctx.fillStyle = frameGrad;
    ctx.fill();

    // Subtle wood grain lines on frame
    ctx.save();
    this._roundRect(ctx, 0, 0, BOARD_SIZE, BOARD_SIZE, 36);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 210, 160, 0.045)';
    ctx.lineWidth = 2;
    for (let i = -BOARD_SIZE; i < BOARD_SIZE * 2; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.bezierCurveTo(i + 40, BOARD_SIZE * 0.33, i - 40, BOARD_SIZE * 0.66, i + 20, BOARD_SIZE);
      ctx.stroke();
    }
    ctx.restore();

    // Outer frame highlight & inner bevel shadow
    ctx.strokeStyle = 'rgba(255, 215, 165, 0.22)';
    ctx.lineWidth = 3;
    this._roundRect(ctx, 4, 4, BOARD_SIZE - 8, BOARD_SIZE - 8, 33);
    ctx.stroke();

    // Gold corner brass inlays on frame
    const brassPositions = [
      [28, 28],
      [BOARD_SIZE - 28, 28],
      [28, BOARD_SIZE - 28],
      [BOARD_SIZE - 28, BOARD_SIZE - 28],
    ];
    for (const [bx, by] of brassPositions) {
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#d4a656';
      ctx.fill();
      ctx.strokeStyle = '#6e4c17';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 2. Playing Surface (Warm Maple / Birch)
    const surfGrad = ctx.createRadialGradient(CENTER, CENTER, 60, CENTER, CENTER, PLAY_SIZE * 0.72);
    surfGrad.addColorStop(0, '#f5e4c3');
    surfGrad.addColorStop(0.68, '#edd5aa');
    surfGrad.addColorStop(1, '#dfc08b');

    this._roundRect(ctx, PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE, 16);
    ctx.fillStyle = surfGrad;
    ctx.fill();

    // Subtle wood grain on playing surface
    ctx.save();
    this._roundRect(ctx, PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE, 16);
    ctx.clip();
    ctx.strokeStyle = 'rgba(130, 85, 40, 0.035)';
    ctx.lineWidth = 1.5;
    for (let y = PLAY_MIN; y <= PLAY_MAX; y += 9) {
      ctx.beginPath();
      ctx.moveTo(PLAY_MIN, y);
      ctx.bezierCurveTo(
        PLAY_MIN + PLAY_SIZE * 0.35,
        y + Math.sin(y * 0.04) * 5,
        PLAY_MIN + PLAY_SIZE * 0.65,
        y - Math.cos(y * 0.04) * 5,
        PLAY_MAX,
        y
      );
      ctx.stroke();
    }

    // Inner frame drop shadow onto surface
    ctx.strokeStyle = 'rgba(35, 14, 4, 0.42)';
    ctx.lineWidth = 10;
    this._roundRect(ctx, PLAY_MIN - 3, PLAY_MIN - 3, PLAY_SIZE + 6, PLAY_SIZE + 6, 18);
    ctx.stroke();
    ctx.restore();

    // Crisp inner border line
    ctx.strokeStyle = '#6e3f1d';
    ctx.lineWidth = 2.5;
    this._roundRect(ctx, PLAY_MIN, PLAY_MIN, PLAY_SIZE, PLAY_SIZE, 16);
    ctx.stroke();

    // 3. Traditional Carrom Markings
    this._drawCenterMarkings(ctx);
    this._drawBaselines(ctx);
    this._drawDiagonalArrows(ctx);

    // 4. Four Corner Pockets
    for (const p of POCKETS) {
      // Outer recessed rim
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_RADIUS + 4, 0, Math.PI * 2);
      ctx.fillStyle = '#4a2612';
      ctx.fill();

      // Deep pocket well
      const pGrad = ctx.createRadialGradient(p.x - 4, p.y - 4, 4, p.x, p.y, POCKET_RADIUS);
      pGrad.addColorStop(0, '#070504');
      pGrad.addColorStop(0.75, '#140c08');
      pGrad.addColorStop(1, '#26170f');
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = pGrad;
      ctx.fill();

      // Subtle inner highlight rim
      ctx.beginPath();
      ctx.arc(p.x, p.y, POCKET_RADIUS, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 210, 150, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawCenterMarkings(ctx) {
    // Outer decorative circle
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 96, 0, Math.PI * 2);
    ctx.strokeStyle = '#5c2d16';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(CENTER, CENTER, 90, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(180, 44, 58, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 8-point traditional star motif inside center circle
    ctx.save();
    ctx.translate(CENTER, CENTER);
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(10, -54);
      ctx.lineTo(0, -86);
      ctx.lineTo(-10, -54);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(176, 38, 52, 0.18)' : 'rgba(62, 34, 18, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(92, 45, 22, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Inner red Queen circle
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, COIN_RADIUS + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(198, 40, 56, 0.22)';
    ctx.fill();
    ctx.strokeStyle = '#b02634';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  _drawBaselines(ctx) {
    const halfBand = 15;
    const endCircleR = 16;

    for (const side of [SIDES.SOUTH, SIDES.NORTH, SIDES.EAST, SIDES.WEST]) {
      const b = BASELINES[side];
      const isHoriz = b.axis === 'x';

      ctx.save();
      ctx.strokeStyle = '#3b2112';
      ctx.lineWidth = 2;

      if (isHoriz) {
        // Outer & inner parallel baseline lines
        ctx.beginPath();
        ctx.moveTo(b.min, b.fixed - halfBand);
        ctx.lineTo(b.max, b.fixed - halfBand);
        ctx.moveTo(b.min, b.fixed + halfBand);
        ctx.lineTo(b.max, b.fixed + halfBand);
        ctx.stroke();

        // Subtle tint inside baseline band
        ctx.fillStyle = 'rgba(92, 45, 22, 0.06)';
        ctx.fillRect(b.min, b.fixed - halfBand, b.max - b.min, halfBand * 2);

        // End circles
        for (const ex of [b.min, b.max]) {
          ctx.beginPath();
          ctx.arc(ex, b.fixed, endCircleR, 0, Math.PI * 2);
          ctx.fillStyle = '#b82e3b';
          ctx.fill();
          ctx.strokeStyle = '#3b2112';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(ex, b.fixed, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#f5e4c3';
          ctx.fill();
        }
      } else {
        ctx.beginPath();
        ctx.moveTo(b.fixed - halfBand, b.min);
        ctx.lineTo(b.fixed - halfBand, b.max);
        ctx.moveTo(b.fixed + halfBand, b.min);
        ctx.lineTo(b.fixed + halfBand, b.max);
        ctx.stroke();

        ctx.fillStyle = 'rgba(92, 45, 22, 0.06)';
        ctx.fillRect(b.fixed - halfBand, b.min, halfBand * 2, b.max - b.min);

        for (const ey of [b.min, b.max]) {
          ctx.beginPath();
          ctx.arc(b.fixed, ey, endCircleR, 0, Math.PI * 2);
          ctx.fillStyle = '#b82e3b';
          ctx.fill();
          ctx.strokeStyle = '#3b2112';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(b.fixed, ey, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#f5e4c3';
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  _drawDiagonalArrows(ctx) {
    ctx.save();
    ctx.strokeStyle = '#4f2c17';
    ctx.lineWidth = 1.8;

    for (const p of POCKETS) {
      const dx = p.x - CENTER;
      const dy = p.y - CENTER;
      const dist = Math.hypot(dx, dy);
      const ux = dx / dist;
      const uy = dy / dist;

      const startDist = 148;
      const endDist = dist - 78;
      const sx = CENTER + ux * startDist;
      const sy = CENTER + uy * startDist;
      const ex = CENTER + ux * endDist;
      const ey = CENTER + uy * endDist;

      // Diagonal shaft
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      // Decorative curved arc near the pocket
      const angle = Math.atan2(uy, ux);
      const arcCenterX = CENTER + ux * (endDist - 26);
      const arcCenterY = CENTER + uy * (endDist - 26);
      ctx.beginPath();
      ctx.arc(arcCenterX, arcCenterY, 32, angle - 0.85, angle + 0.85);
      ctx.stroke();

      // Small arrowheads at arc tips
      for (const offset of [-0.85, 0.85]) {
        const tipX = arcCenterX + Math.cos(angle + offset) * 32;
        const tipY = arcCenterY + Math.sin(angle + offset) * 32;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#4f2c17';
        ctx.fill();
      }
    }
    ctx.restore();
  }

  spawnPocketAnim(x, y, color) {
    this.pocketAnims.push({
      x,
      y,
      color,
      progress: 0,
    });
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + Math.random() * 0.4;
      const sp = 1.5 + Math.random() * 2.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        color,
        size: 3 + Math.random() * 2.5,
      });
    }
  }

  spawnCelebration() {
    const colors = ['#f6cb6b', '#d92b4b', '#2a9d8f', '#ffffff', '#e8a838'];
    for (let i = 0; i < 65; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 7;
      this.particles.push({
        x: CENTER,
        y: CENTER,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1.5 + Math.random() * 0.8,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 4,
      });
    }
  }

  /**
   * Main render loop call.
   */
  render(state) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    const scale = this.displaySize / BOARD_SIZE;
    ctx.scale(scale, scale);

    // 1. Draw cached board
    ctx.drawImage(this.boardCache, 0, 0, BOARD_SIZE, BOARD_SIZE);

    // 2. Highlight active player's baseline subtly
    if (state.activeSide !== undefined && state.activeSide !== null) {
      this._drawActiveBaselineGlow(ctx, state.activeSide);
    }

    // 3. Draw pocket animations (under coins)
    this._updateAndDrawPocketAnims(ctx);

    // 4. Draw coins
    for (const coin of state.coins) {
      if (!coin.pocketed) {
        this._drawCoin(ctx, coin.x, coin.y, COIN_RADIUS, coin.coinType);
      }
    }

    // 5. Draw aiming guide (behind striker)
    if (state.aim && state.aim.active && state.striker && !state.striker.pocketed) {
      this._drawAimGuide(ctx, state.striker, state.aim, state.coins);
    }

    // 6. Draw striker
    if (state.striker && !state.striker.pocketed && state.showStriker) {
      this._drawStriker(
        ctx,
        state.striker.x,
        state.striker.y,
        state.strikerValid,
        state.isHumanTurn && state.canShoot,
        Boolean(state.useGrayStriker)
      );
    }

    // 7. Draw particles
    this._updateAndDrawParticles(ctx);

    ctx.restore();
  }

  _drawActiveBaselineGlow(ctx, side) {
    const b = BASELINES[side];
    if (!b) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 203, 107, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (b.axis === 'x') {
      ctx.moveTo(b.min + 18, b.fixed);
      ctx.lineTo(b.max - 18, b.fixed);
    } else {
      ctx.moveTo(b.fixed, b.min + 18);
      ctx.lineTo(b.fixed, b.max - 18);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawCoin(ctx, x, y, r, coinType) {
    if (coinType === COIN_TYPES.WHITE) {
      this._drawBluePiece(ctx, x, y, r);
      return;
    }

    const vis = COIN_VISUALS[coinType] || COIN_VISUALS[COIN_TYPES.WHITE];

    // Drop shadow
    ctx.beginPath();
    ctx.arc(x + 2.5, y + 4, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 8, 2, 0.36)';
    ctx.fill();

    // Base disc
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, vis.primary);
    grad.addColorStop(1, vis.secondary);

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Outer rim
    ctx.strokeStyle = vis.rim;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Inner lathe rings
    ctx.beginPath();
    ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
    ctx.strokeStyle = vis.accent;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
    ctx.strokeStyle = vis.accent;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Queen crown dot
    if (coinType === COIN_TYPES.QUEEN) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd166';
      ctx.fill();
    }

    // Specular highlight
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fill();
  }

  _drawBluePiece(ctx, x, y, r) {
    // 1. Subtle 3D drop shadow
    ctx.beginPath();
    ctx.arc(x + 2.2, y + 3.8, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 16, 40, 0.42)';
    ctx.fill();

    // 2. Outer cobalt-blue 3D rim / border
    const rimGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    rimGrad.addColorStop(0, '#1e5be0');
    rimGrad.addColorStop(0.55, '#0e3aa8');
    rimGrad.addColorStop(1, '#072473');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    ctx.strokeStyle = '#061d5c';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3. Glossy azure inner disc
    const innerR = r * 0.77;
    const faceGrad = ctx.createRadialGradient(
      x - innerR * 0.28,
      y - innerR * 0.28,
      innerR * 0.08,
      x,
      y,
      innerR
    );
    faceGrad.addColorStop(0, '#4dc3ff');
    faceGrad.addColorStop(0.55, '#1388f5');
    faceGrad.addColorStop(1, '#0a5cc9');

    ctx.beginPath();
    ctx.arc(x, y, innerR, 0, Math.PI * 2);
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Crisp light-blue inner bezel ring
    ctx.strokeStyle = 'rgba(215, 242, 255, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // 4. Clean white 3-pointed star emblem in center
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    const outerTip = innerR * 0.62;
    const innerNotch = innerR * 0.16;
    for (let i = 0; i < 3; i++) {
      const tipAngle = (i * Math.PI * 2) / 3 - Math.PI / 2;
      const notchAngle = tipAngle + Math.PI / 3;
      const tx = Math.cos(tipAngle) * outerTip;
      const ty = Math.sin(tipAngle) * outerTip;
      const nx = Math.cos(notchAngle) * innerNotch;
      const ny = Math.sin(notchAngle) * innerNotch;
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
      ctx.lineTo(nx, ny);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 5. Smooth glossy top-left highlight
    ctx.beginPath();
    ctx.ellipse(x - r * 0.26, y - r * 0.3, r * 0.28, r * 0.14, -Math.PI / 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fill();
  }

  _drawStriker(ctx, x, y, isValid, highlightReady, useGrayStriker = false) {
    const r = STRIKER_RADIUS;
    const vis = useGrayStriker
      ? {
          primary: '#d6dbe2',
          secondary: '#6b737e',
          rim: '#eef2f6',
          accent: '#3d434d',
        }
      : COIN_VISUALS[COIN_TYPES.STRIKER];

    // Ready pulse ring
    if (highlightReady && isValid) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.006);
      ctx.beginPath();
      ctx.arc(x, y, r + 5 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(246, 203, 107, ${0.35 + pulse * 0.35})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // Invalid placement ring
    if (!isValid) {
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(230, 57, 70, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    // Shadow
    ctx.beginPath();
    ctx.arc(x + 3, y + 5, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 8, 2, 0.42)';
    ctx.fill();

    // Striker body
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, vis.primary);
    grad.addColorStop(1, vis.secondary);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = vis.rim;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Ornate star pattern
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = vis.accent;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(0, r * 0.72);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = vis.accent;
    ctx.fill();
    ctx.restore();

    if (useGrayStriker) {
      ctx.beginPath();
      ctx.ellipse(x - r * 0.25, y - r * 0.28, r * 0.34, r * 0.16, -Math.PI / 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.fill();
    }
  }

  _drawAimGuide(ctx, striker, aim, coins) {
    const { powerRatio, dirX, dirY, pullX, pullY } = aim;
    if (powerRatio <= 0.02) return;

    // Color from green -> amber -> red
    const hue = Math.round(130 - powerRatio * 125);
    const powerColor = `hsl(${hue}, 85%, 52%)`;

    ctx.save();

    // Power circle around striker
    const ringR = STRIKER_RADIUS + 14 + powerRatio * 48;
    ctx.beginPath();
    ctx.arc(striker.x, striker.y, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.75;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(striker.x, striker.y, ringR, 0, Math.PI * 2);
    ctx.fillStyle = powerColor;
    ctx.globalAlpha = 0.1;
    ctx.fill();

    // Pull-back tether line
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(striker.x, striker.y);
    ctx.lineTo(pullX, pullY);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(pullX, pullY, 7, 0, Math.PI * 2);
    ctx.fillStyle = powerColor;
    ctx.fill();

    // Forward raycast to find first coin or wall impact
    const maxRay = 260 + powerRatio * 440;
    const hitDist = this._raycastAim(striker.x, striker.y, dirX, dirY, maxRay, coins);

    const endX = striker.x + dirX * hitDist;
    const endY = striker.y + dirY * hitDist;

    // Forward dotted trajectory line
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(striker.x, striker.y);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([9, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost striker at impact point
    ctx.beginPath();
    ctx.arc(endX, endY, STRIKER_RADIUS * 0.85, 0, Math.PI * 2);
    ctx.strokeStyle = powerColor;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.65;
    ctx.stroke();

    ctx.restore();
  }

  _raycastAim(sx, sy, dx, dy, maxDist, coins) {
    let bestT = maxDist;
    const minWall = PLAY_MIN + STRIKER_RADIUS;
    const maxWall = PLAY_MAX - STRIKER_RADIUS;

    if (dx > 0.0001) bestT = Math.min(bestT, (maxWall - sx) / dx);
    else if (dx < -0.0001) bestT = Math.min(bestT, (minWall - sx) / dx);

    if (dy > 0.0001) bestT = Math.min(bestT, (maxWall - sy) / dy);
    else if (dy < -0.0001) bestT = Math.min(bestT, (minWall - sy) / dy);

    const hitR = STRIKER_RADIUS + COIN_RADIUS;
    for (const c of coins) {
      if (c.pocketed) continue;
      const ocX = c.x - sx;
      const ocY = c.y - sy;
      const proj = ocX * dx + ocY * dy;
      if (proj <= 0) continue;
      const perpSq = ocX * ocX + ocY * ocY - proj * proj;
      if (perpSq < hitR * hitR) {
        const thc = Math.sqrt(hitR * hitR - perpSq);
        const t = proj - thc;
        if (t > 0 && t < bestT) {
          bestT = t;
        }
      }
    }
    return Math.max(20, bestT);
  }

  _updateAndDrawPocketAnims(ctx) {
    for (let i = this.pocketAnims.length - 1; i >= 0; i--) {
      const anim = this.pocketAnims[i];
      anim.progress += 0.07;
      if (anim.progress >= 1) {
        this.pocketAnims.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = 1 - anim.progress;
      ctx.beginPath();
      ctx.arc(anim.x, anim.y, POCKET_RADIUS * (0.8 + anim.progress * 0.7), 0, Math.PI * 2);
      ctx.strokeStyle = anim.color;
      ctx.lineWidth = 4 * (1 - anim.progress);
      ctx.stroke();
      ctx.restore();
    }
  }

  _updateAndDrawParticles(ctx) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= 0.025;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.restore();
    }
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
