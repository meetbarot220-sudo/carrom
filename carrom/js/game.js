import {
  BOARD_SIZE,
  CENTER,
  STRIKER_RADIUS,
  BASELINES,
  SIDES,
  COIN_VISUALS,
  GAME_MODES,
  PHYSICS_CONFIG,
} from './constants.js?v=6';
import { audio } from './audio.js';
import { BoardRenderer } from './renderer.js?v=10';
import { CarromPhysics } from './physics.js';
import { CarromRules } from './rules.js?v=8';
import { CarromAI } from './ai.js';

class CarromGame {
  constructor() {
    this._setLoadingProgress(25, 'Checking physics engine...');
    if (!window.Matter) {
      throw new Error('Matter.js physics engine failed to load.');
    }

    this.canvas = document.getElementById('carrom-canvas');
    if (!this.canvas) {
      throw new Error('Carrom board canvas element not found.');
    }

    this._setLoadingProgress(45, 'Building Carrom board...');
    this.renderer = new BoardRenderer(this.canvas);
    this.physics = new CarromPhysics(
      (isWall, intensity) => {
        if (isWall) audio.playWallHit(intensity);
        else audio.playClack(intensity);
      },
      (coin, pocket) => this._handlePocketEvent(coin, pocket)
    );
    this.ai = new CarromAI('medium');
    this.rules = null;

    this.mode = GAME_MODES.ONE_V_ONE;
    this.difficulty = 'medium';
    this.playerName = 'You';
    this.showAimGuide = true;

    this.gameState = 'loading'; // loading | initializing | countdown | playing | paused | gameover
    this.turnPhase = 'aiming'; // aiming | bot_thinking | shooting
    this.pausedFromState = null;
    this.pausedFromTurnPhase = null;
    this.countdownRunId = 0;

    this.aim = {
      active: false,
      powerRatio: 0,
      dirX: 0,
      dirY: -1,
      pullX: CENTER,
      pullY: CENTER,
    };
    this.dragMode = null; // 'aim' | 'slide'
    this.activePointerId = null;

    this.lastFrameTime = 0;
    this.elapsedMs = 0;
    this.turnTimeLimitMs = 15000;
    this.turnTimeRemainingMs = 15000;
    this.botTimer = null;
    this.countdownTimer = null;
    this.toastTimer = null;

    this._setLoadingProgress(65, 'Initializing controls & settings...');
    this._loadSettings();
    this._bindUI();
    this._bindCanvasInput();
    this._bindResize();

    this._setLoadingProgress(85, 'Starting render loop...');
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);

    this.startMatch(this.mode);
  }

  _setLoadingProgress(percent, statusText) {
    const fill = document.getElementById('loading-progress-fill');
    const status = document.getElementById('loading-status');
    if (fill) fill.style.width = `${percent}%`;
    if (status && statusText) status.textContent = statusText;
  }

  _hideLoadingOverlay() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.style.display = 'none';
    }
  }

  _showLoadingError(message) {
    const status = document.getElementById('loading-status');
    const errEl = document.getElementById('loading-error');
    if (status) status.textContent = 'Initialization Failed';
    if (errEl) {
      errEl.textContent = message;
      errEl.classList.remove('hidden');
    }
  }

  _loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('carrom_master_settings') || '{}');
      if (typeof saved.sfx === 'boolean') audio.setSfxEnabled(saved.sfx);
      if (typeof saved.music === 'boolean') audio.setMusicEnabled(saved.music);
      if (typeof saved.guide === 'boolean') this.showAimGuide = saved.guide;
      if (saved.difficulty) {
        this.difficulty = saved.difficulty;
        this.ai.setDifficulty(saved.difficulty);
      }
      if (saved.playerName) this.playerName = saved.playerName;
    } catch {
      // Ignore storage errors
    }

    document.getElementById('opt-sfx').checked = audio.sfxEnabled;
    document.getElementById('opt-music').checked = audio.musicEnabled;
    document.getElementById('opt-guide').checked = this.showAimGuide;
    document.getElementById('input-player-name').value = this.playerName;
    this._syncDifficultyButtons();
    this._syncAudioIcons();
  }

  _saveSettings() {
    try {
      localStorage.setItem(
        'carrom_master_settings',
        JSON.stringify({
          sfx: audio.sfxEnabled,
          music: audio.musicEnabled,
          guide: this.showAimGuide,
          difficulty: this.difficulty,
          playerName: this.playerName,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  _bindUI() {
    // Mode Selection
    document.getElementById('btn-mode-back').addEventListener('click', () => {
      this._showScreen('screen-game');
      if (this.gameState === 'paused') {
        this.resumeGame();
      }
    });

    document.querySelectorAll('#difficulty-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.difficulty = btn.dataset.diff;
        this.ai.setDifficulty(this.difficulty);
        this._syncDifficultyButtons();
        this._saveSettings();
      });
    });

    document.getElementById('btn-mode-1v1').addEventListener('click', () => {
      this._startFromModeScreen(GAME_MODES.ONE_V_ONE);
    });

    document.getElementById('btn-mode-1v3').addEventListener('click', () => {
      this._startFromModeScreen(GAME_MODES.ONE_V_THREE);
    });

    // In-game controls
    const slider = document.getElementById('striker-slider');
    slider.addEventListener('input', () => {
      if (
        this.gameState !== 'playing' ||
        this.turnPhase !== 'aiming' ||
        !this.rules ||
        this.rules.currentPlayer.isBot
      ) {
        return;
      }
      const val = Number(slider.value);
      this.physics.placeStriker(val, BASELINES[SIDES.SOUTH].fixed);
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      this.pauseGame();
    });

    document.getElementById('btn-quick-sfx').addEventListener('click', () => {
      audio.init();
      audio.setSfxEnabled(!audio.sfxEnabled);
      document.getElementById('opt-sfx').checked = audio.sfxEnabled;
      this._syncAudioIcons();
      this._saveSettings();
    });

    document.getElementById('btn-quick-music').addEventListener('click', () => {
      audio.init();
      audio.setMusicEnabled(!audio.musicEnabled);
      document.getElementById('opt-music').checked = audio.musicEnabled;
      this._syncAudioIcons();
      this._saveSettings();
    });

    // Settings Modal
    document.getElementById('opt-sfx').addEventListener('change', (e) => {
      audio.init();
      audio.setSfxEnabled(e.target.checked);
      this._syncAudioIcons();
      this._saveSettings();
    });

    document.getElementById('opt-music').addEventListener('change', (e) => {
      audio.init();
      audio.setMusicEnabled(e.target.checked);
      this._syncAudioIcons();
      this._saveSettings();
    });

    document.getElementById('opt-guide').addEventListener('change', (e) => {
      this.showAimGuide = e.target.checked;
      this._saveSettings();
    });

    // Modal Close buttons
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._closeModal(btn.dataset.close);
      });
    });

    // Pause Modal
    document.getElementById('btn-resume').addEventListener('click', () => {
      this.resumeGame();
    });

    document.getElementById('btn-restart').addEventListener('click', () => {
      this._closeModal('modal-pause');
      this.startMatch(this.mode);
    });

    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      this._openModal('modal-settings');
    });

    document.getElementById('btn-pause-howto').addEventListener('click', () => {
      this._openModal('modal-howto');
    });

    document.getElementById('btn-pause-menu').addEventListener('click', () => {
      this._closeModal('modal-pause');
      this._openModeSwitch();
    });

    // End Screen Modal
    document.getElementById('btn-end-menu').addEventListener('click', () => {
      this._closeModal('modal-end');
      this._openModeSwitch();
    });
  }

  _syncDifficultyButtons() {
    document.querySelectorAll('#difficulty-selector .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.diff === this.difficulty);
    });
  }

  _syncAudioIcons() {
    const sfxBtn = document.getElementById('btn-quick-sfx');
    const musBtn = document.getElementById('btn-quick-music');
    sfxBtn.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    sfxBtn.classList.toggle('muted', !audio.sfxEnabled);
    musBtn.classList.toggle('muted', !audio.musicEnabled);
  }

  _showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
    if (id === 'screen-game') {
      requestAnimationFrame(() => this.fitBoard());
    }
  }

  _openModal(id) {
    document.getElementById(id).classList.remove('hidden');
  }

  _closeModal(id) {
    document.getElementById(id).classList.add('hidden');
  }

  _startFromModeScreen(mode) {
    audio.init();
    const rawName = document.getElementById('input-player-name').value.trim();
    this.playerName = rawName || 'You';
    this._saveSettings();
    this.startMatch(mode);
  }

  startMatch(mode) {
    try {
      if (!window.Matter) {
        throw new Error('Matter.js physics engine failed to load.');
      }
      if (!this.canvas) {
        throw new Error('Carrom canvas element not found.');
      }

      if (this.botTimer) {
        clearTimeout(this.botTimer);
        this.botTimer = null;
      }
      if (this.countdownTimer) {
        clearTimeout(this.countdownTimer);
        this.countdownTimer = null;
      }

      this.gameState = 'initializing';
      this.turnPhase = 'aiming';
      this.countdownRunId += 1;
      const runId = this.countdownRunId;

      this.mode = mode;
      const is1v1 = mode === GAME_MODES.ONE_V_ONE;
      document.body.classList.remove('loss-screen');
      document.body.classList.toggle('mode-1v1', is1v1);
      const gameScreen = document.getElementById('screen-game');
      if (gameScreen) gameScreen.classList.toggle('mode-1v1', is1v1);

      const topRow = document.getElementById('p1v1-top-row');
      const bottomRow = document.getElementById('p1v1-bottom-row');
      const botSlot = document.getElementById('p1v1-bot-slot');
      const botTimer = document.getElementById('bot-timer-wrap');
      const humanSlot = document.getElementById('p1v1-human-slot');
      if (topRow) topRow.classList.toggle('hidden', !is1v1);
      if (bottomRow) bottomRow.classList.toggle('hidden', !is1v1);
      if (botSlot) botSlot.classList.toggle('hidden', !is1v1);
      if (botTimer) botTimer.classList.toggle('hidden', !is1v1);
      if (humanSlot) humanSlot.classList.toggle('hidden', !is1v1);

      const turnTimerWrap = document.getElementById('turn-timer-wrap');
      if (turnTimerWrap) {
        turnTimerWrap.classList.toggle('hidden', !is1v1);
        turnTimerWrap.classList.add('bot-idle');
      }
      this.turnTimeRemainingMs = this.turnTimeLimitMs;
      this._updateTurnTimerBar();

      this.rules = new CarromRules(mode, this.playerName);
      this.physics.setupRack(mode);
      this.renderer.particles = [];
      this.renderer.pocketAnims = [];
      this.elapsedMs = 0;
      this._resetAim();

      // Place striker on first player's baseline while countdown runs
      const firstPlayer = this.rules.currentPlayer;
      const spot = this.physics.findSafeBaselineSpot(firstPlayer.side, CENTER);
      this.physics.placeStriker(spot.x, spot.y);

      const sliderWrap = document.getElementById('striker-slider-wrap');
      const slider = document.getElementById('striker-slider');
      sliderWrap.classList.add('disabled');
      slider.value = Math.round(spot.x);

      this._showScreen('screen-game');
      this.fitBoard();
      requestAnimationFrame(() => this.fitBoard());
      this._renderPlayersHUD();
      this._updateQueenHUD();
      this._updateTimerHUD();

      this.gameState = 'countdown';
      this._setLoadingProgress(100, 'Ready!');
      this._hideLoadingOverlay();
      this._runCountdown(runId, () => {
        if (this.gameState === 'countdown' && this.countdownRunId === runId) {
          this.gameState = 'playing';
          this._beginTurn();
        }
      });
    } catch (err) {
      console.error('[CarromMaster] Match initialization failed:', err);
      this._showLoadingError(err.message || 'Failed to initialize Carrom match.');
    }
  }

  _runCountdown(runId, onComplete) {
    const overlay = document.getElementById('countdown-overlay');
    const textEl = document.getElementById('countdown-text');
    const steps = [
      { label: '3', duration: 1000 },
      { label: '2', duration: 1000 },
      { label: '1', duration: 1000 },
      { label: 'START!', duration: 700 },
    ];
    let idx = 0;

    overlay.classList.remove('hidden');

    const showStep = () => {
      if (this.gameState !== 'countdown' || this.countdownRunId !== runId) {
        overlay.classList.add('hidden');
        return;
      }
      if (idx >= steps.length) {
        overlay.classList.add('hidden');
        onComplete();
        return;
      }

      const step = steps[idx];
      textEl.textContent = step.label;
      textEl.classList.remove('animate');
      if (typeof textEl.animate === 'function') {
        textEl.animate(
          [
            { opacity: 0, transform: 'scale(0.5)' },
            { opacity: 1, transform: 'scale(1.12)', offset: 0.2 },
            { opacity: 1, transform: 'scale(1)', offset: 0.45 },
            { opacity: 1, transform: 'scale(1)', offset: 0.82 },
            { opacity: 0, transform: 'scale(1.25)' },
          ],
          { duration: step.duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        );
      } else {
        textEl.style.animationDuration = `${step.duration}ms`;
        void textEl.offsetWidth;
        textEl.classList.add('animate');
      }
      idx += 1;

      this.countdownTimer = setTimeout(showStep, step.duration);
    };

    showStep();
  }

  _openModeSwitch() {
    if (this.botTimer) {
      clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.countdownTimer) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdownRunId += 1;
    document.getElementById('countdown-overlay').classList.add('hidden');
    this._showScreen('screen-mode');
  }

  pauseGame() {
    if (this.mode === GAME_MODES.ONE_V_ONE || this.gameState !== 'playing') {
      return;
    }
    this.pausedFromState = this.gameState;
    this.pausedFromTurnPhase = this.turnPhase;
    this.gameState = 'paused';
    this._openModal('modal-pause');
  }

  resumeGame() {
    this._closeModal('modal-pause');
    if (this.gameState === 'paused' && this.pausedFromState) {
      this.gameState = this.pausedFromState;
      this.turnPhase = this.pausedFromTurnPhase || 'aiming';
      this.pausedFromState = null;
      this.pausedFromTurnPhase = null;
      this.lastFrameTime = performance.now();
    }
  }

  _beginTurn() {
    if (!this.rules || this.rules.winner || this.gameState !== 'playing') return;

    const player = this.rules.currentPlayer;
    const spot = this.physics.findSafeBaselineSpot(player.side, CENTER);
    this.physics.placeStriker(spot.x, spot.y);

    this._renderPlayersHUD();
    this._updateQueenHUD();
    this._resetAim();

    const sliderWrap = document.getElementById('striker-slider-wrap');
    const slider = document.getElementById('striker-slider');

    if (player.isBot) {
      sliderWrap.classList.add('disabled');
      this.turnPhase = 'bot_thinking';
      this._setTurnTimerActive(false);
      this._scheduleBotShot(player);
    } else {
      sliderWrap.classList.remove('disabled');
      slider.value = Math.round(spot.x);
      this.turnPhase = 'aiming';
      this.turnTimeRemainingMs = this.turnTimeLimitMs;
      this._setTurnTimerActive(true);
      this._updateTurnTimerBar();
      audio.playTurnChime();
    }
  }

  _setTurnTimerActive(active) {
    if (this.mode !== GAME_MODES.ONE_V_ONE) return;
    const wrap = document.getElementById('turn-timer-wrap');
    if (!wrap) return;
    wrap.classList.toggle('bot-idle', !active);
    if (!active) {
      this.turnTimeRemainingMs = this.turnTimeLimitMs;
      this._updateTurnTimerBar();
    }
  }

  _updateTurnTimerBar() {
    if (this.mode !== GAME_MODES.ONE_V_ONE) return;
    const fill = document.getElementById('turn-timer-fill');
    const secsEl = document.getElementById('turn-timer-seconds');
    if (!fill || !secsEl) return;
    const clamped = Math.max(0, Math.min(this.turnTimeLimitMs, this.turnTimeRemainingMs));
    const pct = (clamped / this.turnTimeLimitMs) * 100;
    fill.style.width = `${pct.toFixed(2)}%`;
    secsEl.textContent = `${Math.ceil(clamped / 1000)}s`;
  }

  _handleTurnTimeout() {
    if (this.gameState !== 'playing' || this.turnPhase !== 'aiming') return;
    this.dragMode = null;
    this.activePointerId = null;
    this._resetAim();
    document.getElementById('striker-slider-wrap').classList.add('disabled');
    audio.playFoul();
    this._showToast("Time's up! Turn passed.", 'foul');
    this.rules._advanceTurn();
    this._beginTurn();
  }

  _scheduleBotShot(player) {
    const thinkMs = this.ai.config.thinkTimeMs;
    const shot = this.ai.chooseShot(player, this.physics, this.rules);

    // Move striker to bot's chosen baseline spot halfway through think time
    this.botTimer = setTimeout(() => {
      if (this.gameState !== 'playing' || this.turnPhase !== 'bot_thinking') return;
      this.physics.placeStriker(shot.strikerX, shot.strikerY);

      this.botTimer = setTimeout(() => {
        if (this.gameState !== 'playing' || this.turnPhase !== 'bot_thinking') return;
        this._executeShot(shot.vx, shot.vy);
      }, thinkMs * 0.45);
    }, thinkMs * 0.55);
  }

  _executeShot(vx, vy) {
    const speed = Math.hypot(vx, vy);
    const powerRatio = Math.min(1, speed / PHYSICS_CONFIG.MAX_SHOT_SPEED);
    audio.playShoot(powerRatio);

    this.rules.startShot();
    this.physics.shootStriker(vx, vy);
    this.turnPhase = 'shooting';
    this._resetAim();
    document.getElementById('striker-slider-wrap').classList.add('disabled');
  }

  _handlePocketEvent(coin, pocket) {
    const vis = COIN_VISUALS[coin.coinType];
    this.renderer.spawnPocketAnim(pocket.x, pocket.y, vis ? vis.primary : '#ffffff');

    const isQueen = coin.coinType === 'queen';
    const isStriker = coin.coinType === 'striker';
    audio.playPocket(isQueen, isStriker);

    if (this.rules) {
      this.rules.recordPocket(coin);
      this.rules.syncCounts(this.physics.coins);
      this._renderPlayersHUD();
    }
  }

  _bindCanvasInput() {
    const toBoardCoords = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * BOARD_SIZE;
      const y = ((clientY - rect.top) / rect.height) * BOARD_SIZE;
      return { x, y };
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (
        this.gameState !== 'playing' ||
        this.turnPhase !== 'aiming' ||
        !this.rules ||
        this.rules.currentPlayer.isBot
      ) {
        return;
      }
      audio.init();
      e.preventDefault();

      const pt = toBoardCoords(e.clientX, e.clientY);
      const striker = this.physics.striker;
      if (!striker || striker.pocketed) return;

      const distToStriker = Math.hypot(pt.x - striker.x, pt.y - striker.y);
      const southY = BASELINES[SIDES.SOUTH].fixed;

      if (distToStriker <= STRIKER_RADIUS * 2.5) {
        this.dragMode = 'aim';
        this.activePointerId = e.pointerId;
        this.canvas.setPointerCapture(e.pointerId);
        this._updateAimFromPointer(pt);
      } else if (
        Math.abs(pt.y - southY) <= 56 &&
        pt.x >= BASELINES[SIDES.SOUTH].min - 25 &&
        pt.x <= BASELINES[SIDES.SOUTH].max + 25
      ) {
        this.dragMode = 'slide';
        this.activePointerId = e.pointerId;
        this.canvas.setPointerCapture(e.pointerId);
        this._slideHumanStriker(pt.x);
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (
        e.pointerId !== this.activePointerId ||
        this.gameState !== 'playing' ||
        this.turnPhase !== 'aiming'
      ) {
        return;
      }
      e.preventDefault();
      const pt = toBoardCoords(e.clientX, e.clientY);

      if (this.dragMode === 'aim') {
        this._updateAimFromPointer(pt);
      } else if (this.dragMode === 'slide') {
        this._slideHumanStriker(pt.x);
      }
    });

    const endDrag = (e) => {
      if (e.pointerId !== this.activePointerId) return;
      if (this.dragMode === 'aim' && this.gameState === 'playing' && this.turnPhase === 'aiming') {
        this._releaseAimShot();
      }
      this.dragMode = null;
      this.activePointerId = null;
      this._resetAim();
    };

    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);
  }

  _slideHumanStriker(boardX) {
    const b = BASELINES[SIDES.SOUTH];
    const clampedX = Math.max(b.min, Math.min(b.max, boardX));
    this.physics.placeStriker(clampedX, b.fixed);
    document.getElementById('striker-slider').value = Math.round(clampedX);
  }

  _updateAimFromPointer(pt) {
    const striker = this.physics.striker;
    const dx = striker.x - pt.x;
    const dy = striker.y - pt.y;
    const pullDist = Math.hypot(dx, dy);

    if (pullDist < 4) {
      this._resetAim();
      return;
    }

    const clampedPull = Math.min(PHYSICS_CONFIG.MAX_PULL_DIST, pullDist);
    const ux = dx / pullDist;
    const uy = dy / pullDist;

    const powerRatio =
      clampedPull < PHYSICS_CONFIG.MIN_PULL_DIST
        ? 0
        : (clampedPull - PHYSICS_CONFIG.MIN_PULL_DIST) /
          (PHYSICS_CONFIG.MAX_PULL_DIST - PHYSICS_CONFIG.MIN_PULL_DIST);

    this.aim = {
      active: true,
      powerRatio,
      dirX: ux,
      dirY: uy,
      pullX: striker.x - ux * clampedPull,
      pullY: striker.y - uy * clampedPull,
    };

    document.getElementById('hud-power-fill').style.width = `${Math.round(powerRatio * 100)}%`;
  }

  _releaseAimShot() {
    if (!this.aim.active || this.aim.powerRatio <= 0.01) return;
    const striker = this.physics.striker;
    if (!this.physics.isStrikerPositionValid(striker.x, striker.y)) {
      audio.playFoul();
      this._showToast('Move striker to an open spot on the baseline!', 'foul');
      return;
    }

    const speed = 4 + this.aim.powerRatio * (PHYSICS_CONFIG.MAX_SHOT_SPEED - 4);
    this._executeShot(this.aim.dirX * speed, this.aim.dirY * speed);
  }

  _resetAim() {
    this.aim = {
      active: false,
      powerRatio: 0,
      dirX: 0,
      dirY: -1,
      pullX: CENTER,
      pullY: CENTER,
    };
    const fill = document.getElementById('hud-power-fill');
    if (fill) fill.style.width = '0%';
  }

  _bindResize() {
    window.addEventListener('resize', () => this.fitBoard());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.fitBoard(), 120);
    });
    const layout = document.getElementById('game-layout');
    if (layout && typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.fitBoard());
      this._resizeObserver.observe(layout);
    }
  }

  fitBoard() {
    const layout = document.getElementById('game-layout');
    const panel = document.getElementById('players-panel');
    const slider = document.getElementById('striker-slider-wrap');
    const topRow = document.getElementById('p1v1-top-row');
    const bottomRow = document.getElementById('p1v1-bottom-row');
    if (!layout || layout.clientWidth === 0) return;

    const is1v1 = this.mode === GAME_MODES.ONE_V_ONE;
    const isStacked = window.innerWidth <= 860;
    const sliderH = slider ? slider.offsetHeight + 10 : 50;
    const topRowH =
      is1v1 && topRow && !topRow.classList.contains('hidden') ? topRow.offsetHeight + 8 : 0;
    const bottomRowH =
      is1v1 && bottomRow && !bottomRow.classList.contains('hidden') ? bottomRow.offsetHeight + 8 : 0;

    const panelW = !is1v1 && !isStacked && panel ? panel.offsetWidth + 18 : 0;
    const panelH = !is1v1 && isStacked && panel ? panel.offsetHeight + 10 : 0;

    const availW = layout.clientWidth - panelW - 8;
    const availH = layout.clientHeight - panelH - sliderH - topRowH - bottomRowH - 8;
    const size = Math.max(210, Math.floor(Math.min(availW, availH, 680)));

    this.renderer.resize(size);

    if (is1v1) {
      if (topRow) topRow.style.maxWidth = `${size}px`;
      if (bottomRow) bottomRow.style.maxWidth = `${size}px`;
    }
  }

  _createPlayerCard(p) {
    const isActive = p.id === this.rules.currentPlayer.id && this.gameState !== 'gameover';
    const vis = COIN_VISUALS[p.coinType];
    const remaining = p.totalCoins - p.pocketedCount;

    const card = document.createElement('div');
    card.className = `player-card${isActive ? ' active-turn' : ''}`;
    card.innerHTML = `
      <div class="p-avatar">${p.avatar}</div>
      <div class="p-info">
        <div class="p-name">${this._escapeHtml(p.name)}</div>
        <div class="p-meta">
          <span class="coin-swatch" style="background:${vis.primary}"></span>
          <span>${p.pocketedCount}/${p.totalCoins} (${remaining} left)</span>
        </div>
      </div>
      <div class="p-score-badge">${this.rules.getPlayerScore(p)}</div>
    `;
    return card;
  }

  _renderPlayersHUD() {
    if (!this.rules) return;

    if (this.mode === GAME_MODES.ONE_V_ONE) {
      const botSlot = document.getElementById('p1v1-bot-slot');
      const humanSlot = document.getElementById('p1v1-human-slot');
      if (botSlot && humanSlot) {
        botSlot.innerHTML = '';
        humanSlot.innerHTML = '';
        const bot = this.rules.players.find((p) => p.isBot);
        const human = this.rules.players.find((p) => !p.isBot);
        if (bot) botSlot.appendChild(this._createPlayerCard(bot));
        if (human) humanSlot.appendChild(this._createPlayerCard(human));
      }
      return;
    }

    const panel = document.getElementById('players-panel');
    panel.innerHTML = '';

    for (const p of this.rules.players) {
      panel.appendChild(this._createPlayerCard(p));
    }
  }

  _updateQueenHUD() {
    if (!this.rules) return;
    const el = document.getElementById('hud-queen-text');
    if (this.rules.queenOwner !== null) {
      const owner = this.rules.players.find((p) => p.id === this.rules.queenOwner);
      el.textContent = `Queen: ${owner ? owner.name : 'Covered'}`;
    } else if (this.rules.queenPendingPlayer !== null) {
      const pending = this.rules.players.find((p) => p.id === this.rules.queenPendingPlayer);
      el.textContent = `Queen: ${pending ? pending.name : ''} Cover!`;
    } else {
      el.textContent = 'Queen: On Board';
    }
  }

  _updateTimerHUD() {
    const totalSec = Math.floor(this.elapsedMs / 1000);
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    document.getElementById('hud-timer').textContent = `${m}:${s}`;
  }

  _showToast(msg, type = 'info') {
    if (!msg) return;
    const toast = document.getElementById('game-toast');
    toast.textContent = msg;
    toast.className = `game-toast ${type}`;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
    }, 2600);
  }

  _showEndScreen(winner) {
    this.gameState = 'gameover';

    if (this.mode === GAME_MODES.ONE_V_ONE && winner.isBot) {
      document.body.classList.add('loss-screen');
      const human = this.rules.players.find((p) => !p.isBot);
      const finalScore = human ? this.rules.getPlayerScore(human) : 0;
      document.getElementById('end-title').textContent = 'YOU LOST';
      document.getElementById('end-subtitle').textContent = `YOUR SCORE: ${finalScore}`;
      document.getElementById('end-scoreboard').innerHTML = '';
      this._openModal('modal-end');
      return;
    }

    document.body.classList.remove('loss-screen');
    this.renderer.spawnCelebration();
    audio.playFanfare();

    const isHumanWinner = !winner.isBot;
    document.getElementById('end-title').textContent = isHumanWinner
      ? 'Victory! You Win!'
      : `${winner.name} Wins!`;

    const timerText = document.getElementById('hud-timer').textContent;
    document.getElementById('end-subtitle').textContent = `Match time: ${timerText}`;

    const board = document.getElementById('end-scoreboard');
    board.innerHTML = '';

    const sorted = [...this.rules.players].sort(
      (a, b) => this.rules.getPlayerScore(b) - this.rules.getPlayerScore(a)
    );

    for (const p of sorted) {
      const row = document.createElement('div');
      row.className = `score-row${p.id === winner.id ? ' winner-row' : ''}`;
      const qText = this.rules.queenOwner === p.id ? ' • 👑 Queen (+3)' : '';
      row.innerHTML = `
        <div>
          <strong>${p.avatar} ${this._escapeHtml(p.name)}</strong>
          <div style="font-size:0.78rem;color:var(--text-muted)">
            Pocketed: ${p.pocketedCount}/${p.totalCoins} • Fouls: ${p.fouls}${qText}
          </div>
        </div>
        <strong style="color:var(--gold-bright);font-size:1.1rem">${this.rules.getPlayerScore(p)} pts</strong>
      `;
      board.appendChild(row);
    }

    this._openModal('modal-end');
  }

  _loop(now) {
    const dt = this.lastFrameTime ? now - this.lastFrameTime : 16.67;
    this.lastFrameTime = now;

    if (this.gameState === 'playing') {
      const clampedDt = Math.min(dt, 100);
      this.elapsedMs += clampedDt;
      this._updateTimerHUD();

      if (
        this.mode === GAME_MODES.ONE_V_ONE &&
        this.turnPhase === 'aiming' &&
        this.rules &&
        !this.rules.currentPlayer.isBot
      ) {
        this.turnTimeRemainingMs -= clampedDt;
        this._updateTurnTimerBar();
        if (this.turnTimeRemainingMs <= 0) {
          this._handleTurnTimeout();
        }
      }

      if (this.turnPhase === 'shooting') {
        const moving = this.physics.step(dt);
        if (!moving) {
          const result = this.rules.evaluateShot(this.physics);
          if (result.type === 'foul') audio.playFoul();
          if (result.message) this._showToast(result.message, result.type);

          this._renderPlayersHUD();
          this._updateQueenHUD();

          if (result.winner) {
            this._showEndScreen(result.winner);
          } else {
            this._beginTurn();
          }
        }
      }
    }

    if (this.gameState !== 'loading' && this.gameState !== 'initializing' && this.rules) {
      const striker = this.physics.striker;
      const strikerValid =
        striker && !striker.pocketed
          ? this.physics.isStrikerPositionValid(striker.x, striker.y)
          : true;

      this.renderer.render({
        coins: this.physics.coins,
        striker,
        showStriker: this.gameState !== 'gameover',
        strikerValid,
        isHumanTurn: !this.rules.currentPlayer.isBot,
        canShoot: this.gameState === 'playing' && this.turnPhase === 'aiming',
        activeSide: this.rules.currentPlayer.side,
        useGrayStriker: this.mode === GAME_MODES.ONE_V_ONE,
        aim: this.showAimGuide ? this.aim : { active: false },
      });
    }

    requestAnimationFrame(this._loop);
  }

  _escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }
}

function bootCarromGame() {
  try {
    window.carromGame = new CarromGame();
  } catch (err) {
    console.error('[CarromMaster] Startup failed:', err);
    const status = document.getElementById('loading-status');
    const errEl = document.getElementById('loading-error');
    if (status) status.textContent = 'Startup Failed';
    if (errEl) {
      errEl.textContent = err.message || 'Failed to start Carrom Master.';
      errEl.classList.remove('hidden');
    }
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootCarromGame);
} else {
  bootCarromGame();
}
