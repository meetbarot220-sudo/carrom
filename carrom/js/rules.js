import {
  SIDES,
  COIN_TYPES,
  GAME_MODES,
  BOT_AVATARS,
  HUMAN_AVATAR,
} from './constants.js';

export class CarromRules {
  constructor(mode, humanName = 'You') {
    this.mode = mode;
    this.players = this._createPlayers(mode, humanName);
    this.currentPlayerIdx = 0;
    this.queenOwner = null; // player id who covered the queen
    this.queenPendingPlayer = null; // player id who pocketed queen and must cover next shot
    this.winner = null;

    this.shotPocketed = [];
    this.strikerPocketed = false;
    this.scoredCoinEvents = new Map(); // 1v1 only: coin.id -> { scorerId, delta }
    this.queenScored = false;
  }

  _createPlayers(mode, humanName) {
    if (mode === GAME_MODES.ONE_V_ONE) {
      return [
        {
          id: 0,
          name: humanName || 'You',
          avatar: HUMAN_AVATAR,
          isBot: false,
          side: SIDES.SOUTH,
          coinType: COIN_TYPES.WHITE,
          totalCoins: 9,
          pocketedCount: 0,
          fouls: 0,
          score: 0,
        },
        {
          id: 1,
          name: 'Bot Vikram',
          avatar: BOT_AVATARS[0],
          isBot: true,
          side: SIDES.NORTH,
          coinType: COIN_TYPES.BLACK,
          totalCoins: 9,
          pocketedCount: 0,
          fouls: 0,
          score: 0,
        },
      ];
    }

    // 1v3 Mode: 4 players counter-clockwise (South -> East -> North -> West)
    return [
      {
        id: 0,
        name: humanName || 'You',
        avatar: HUMAN_AVATAR,
        isBot: false,
        side: SIDES.SOUTH,
        coinType: COIN_TYPES.WHITE,
        totalCoins: 4,
        pocketedCount: 0,
        fouls: 0,
      },
      {
        id: 1,
        name: 'Bot Aria',
        avatar: BOT_AVATARS[1],
        isBot: true,
        side: SIDES.EAST,
        coinType: COIN_TYPES.GOLD,
        totalCoins: 4,
        pocketedCount: 0,
        fouls: 0,
      },
      {
        id: 2,
        name: 'Bot Vikram',
        avatar: BOT_AVATARS[0],
        isBot: true,
        side: SIDES.NORTH,
        coinType: COIN_TYPES.BLACK,
        totalCoins: 4,
        pocketedCount: 0,
        fouls: 0,
      },
      {
        id: 3,
        name: 'Bot Kabir',
        avatar: BOT_AVATARS[2],
        isBot: true,
        side: SIDES.WEST,
        coinType: COIN_TYPES.TEAL,
        totalCoins: 4,
        pocketedCount: 0,
        fouls: 0,
      },
    ];
  }

  get currentPlayer() {
    return this.players[this.currentPlayerIdx];
  }

  startShot() {
    this.shotPocketed = [];
    this.strikerPocketed = false;
  }

  recordPocket(coin) {
    if (coin.coinType === COIN_TYPES.STRIKER) {
      this.strikerPocketed = true;
    } else {
      this.shotPocketed.push(coin);
      if (
        this.mode === GAME_MODES.ONE_V_ONE &&
        coin.coinType !== COIN_TYPES.QUEEN &&
        !this.scoredCoinEvents.has(coin.id)
      ) {
        const shooter = this.currentPlayer;
        const delta = coin.coinType === shooter.coinType ? 20 : -10;
        shooter.score += delta;
        this.scoredCoinEvents.set(coin.id, { scorerId: shooter.id, delta });
      }
    }
  }

  _reverseCoinScore(coin) {
    if (this.mode !== GAME_MODES.ONE_V_ONE || !coin) return;
    const entry = this.scoredCoinEvents.get(coin.id);
    if (entry) {
      const scorer = this.players.find((p) => p.id === entry.scorerId);
      if (scorer) scorer.score -= entry.delta;
      this.scoredCoinEvents.delete(coin.id);
    }
  }

  syncCounts(coins) {
    for (const p of this.players) {
      const remaining = coins.filter((c) => !c.pocketed && c.coinType === p.coinType).length;
      p.pocketedCount = p.totalCoins - remaining;
    }
  }

  /**
   * Evaluates the completed shot, applies fouls/queen rules, updates turn & winner.
   * Returns { keepTurn, message, type, winner }.
   */
  evaluateShot(physics) {
    const player = this.currentPlayer;
    const ownPocketed = this.shotPocketed.filter((c) => c.coinType === player.coinType);
    const queenCoin = physics.coins.find((c) => c.coinType === COIN_TYPES.QUEEN);
    const queenPocketedThisShot = this.shotPocketed.some((c) => c.coinType === COIN_TYPES.QUEEN);

    let message = '';
    let msgType = 'info';
    let keepTurn = false;

    this.syncCounts(physics.coins);

    // 1. Striker Foul
    if (this.strikerPocketed) {
      player.fouls += 1;
      msgType = 'foul';
      message = `${player.name} pocketed the striker! Foul.`;

      if (queenPocketedThisShot || this.queenPendingPlayer === player.id) {
        if (queenCoin && queenCoin.pocketed) {
          physics.returnCoinToCenter(queenCoin);
        }
        this.queenPendingPlayer = null;
        message = `${player.name} fouled! Queen returned to center.`;
      }

      // Return 1 pocketed coin of the fouling player if available
      const returnable = physics.coins.find(
        (c) => c.pocketed && c.coinType === player.coinType
      );
      if (returnable) {
        physics.returnCoinToCenter(returnable);
        this._reverseCoinScore(returnable);
        message += ' Penalty coin returned.';
      }

      this.syncCounts(physics.coins);
      this._advanceTurn();
      return { keepTurn: false, message, type: msgType, winner: null };
    }

    // 2. Queen handling (no striker foul)
    const queenPtsLabel = this.mode === GAME_MODES.ONE_V_ONE ? '+50 pts' : '+3 pts';
    if (queenPocketedThisShot) {
      if (ownPocketed.length > 0) {
        this.queenOwner = player.id;
        this.queenPendingPlayer = null;
        keepTurn = true;
        msgType = 'queen';
        message = `${player.name} pocketed & covered the Queen! (${queenPtsLabel})`;
      } else {
        this.queenPendingPlayer = player.id;
        keepTurn = true;
        msgType = 'queen';
        message = `${player.name} pocketed the Queen! Cover it with an assigned coin.`;
      }
    } else if (this.queenPendingPlayer === player.id) {
      if (ownPocketed.length > 0) {
        this.queenOwner = player.id;
        this.queenPendingPlayer = null;
        keepTurn = true;
        msgType = 'queen';
        message = `${player.name} covered the Queen! (${queenPtsLabel})`;
      } else {
        if (queenCoin && queenCoin.pocketed) {
          physics.returnCoinToCenter(queenCoin);
        }
        this.queenPendingPlayer = null;
        keepTurn = false;
        msgType = 'foul';
        message = `${player.name} failed to cover the Queen. Returned to center.`;
      }
    } else if (ownPocketed.length > 0) {
      keepTurn = true;
      msgType = 'good';
      message =
        ownPocketed.length > 1
          ? `${player.name} pocketed ${ownPocketed.length} coins! Shoot again.`
          : `${player.name} pocketed a coin! Shoot again.`;
    } else if (this.shotPocketed.length > 0) {
      msgType = 'info';
      message = `${player.name} pocketed an opponent's coin. Turn passes.`;
    }

    if (this.mode === GAME_MODES.ONE_V_ONE && this.queenOwner !== null && !this.queenScored) {
      const qOwner = this.players.find((p) => p.id === this.queenOwner);
      if (qOwner) qOwner.score += 50;
      this.queenScored = true;
    }

    this.syncCounts(physics.coins);

    // 3. Guard against clearing last coin while Queen is still on board
    if (this.queenOwner === null && this.queenPendingPlayer === null) {
      for (const p of this.players) {
        if (p.pocketedCount >= p.totalCoins) {
          const lastCoin = physics.coins.find((c) => c.pocketed && c.coinType === p.coinType);
          if (lastCoin) {
            physics.returnCoinToCenter(lastCoin);
            this._reverseCoinScore(lastCoin);
          }
          if (p.id === player.id) {
            keepTurn = false;
            msgType = 'foul';
            message = `Cover the Queen before clearing your last coin!`;
          }
        }
      }
      this.syncCounts(physics.coins);
    }

    // 4. Win Detection (only when Queen is covered or not pending)
    if (this.queenPendingPlayer === null) {
      for (const p of this.players) {
        if (p.pocketedCount >= p.totalCoins) {
          this.winner = p;
          return {
            keepTurn: false,
            message: `${p.name} wins the match!`,
            type: 'win',
            winner: p,
          };
        }
      }
    }

    if (!keepTurn) {
      this._advanceTurn();
    }

    return { keepTurn, message, type: msgType, winner: null };
  }

  _advanceTurn() {
    this.currentPlayerIdx = (this.currentPlayerIdx + 1) % this.players.length;
  }

  getPlayerScore(player) {
    if (this.mode === GAME_MODES.ONE_V_ONE) {
      return player.score;
    }
    const base = player.pocketedCount;
    const queenBonus = this.queenOwner === player.id ? 3 : 0;
    return base + queenBonus;
  }
}
