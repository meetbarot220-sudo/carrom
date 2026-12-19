/**
 * Game constants, board geometry, color palettes, and difficulty presets.
 * All spatial dimensions use a 1000x1000 virtual coordinate system.
 */

export const BOARD_SIZE = 1000;
export const FRAME_WIDTH = 62;
export const PLAY_MIN = FRAME_WIDTH;
export const PLAY_MAX = BOARD_SIZE - FRAME_WIDTH;
export const PLAY_SIZE = PLAY_MAX - PLAY_MIN; // 876
export const CENTER = BOARD_SIZE / 2; // 500

export const POCKET_OFFSET = 34;
export const POCKET_RADIUS = 30;
export const POCKET_CAPTURE_RADIUS = 26;

export const POCKETS = [
  { id: 'tl', x: PLAY_MIN + POCKET_OFFSET, y: PLAY_MIN + POCKET_OFFSET },
  { id: 'tr', x: PLAY_MAX - POCKET_OFFSET, y: PLAY_MIN + POCKET_OFFSET },
  { id: 'bl', x: PLAY_MIN + POCKET_OFFSET, y: PLAY_MAX - POCKET_OFFSET },
  { id: 'br', x: PLAY_MAX - POCKET_OFFSET, y: PLAY_MAX - POCKET_OFFSET },
];

export const COIN_RADIUS = 20;
export const STRIKER_RADIUS = 26;

// Baseline geometry
export const BASELINE_OFFSET = 133; // Distance from inner edge (62 + 133 = 195)
export const BASELINE_SPAN_MIN = 225;
export const BASELINE_SPAN_MAX = 775;

// Side indices: 0 = South (Human), 1 = East, 2 = North, 3 = West
export const SIDES = {
  SOUTH: 0,
  EAST: 1,
  NORTH: 2,
  WEST: 3,
};

export const BASELINES = {
  [SIDES.SOUTH]: {
    axis: 'x',
    fixed: PLAY_MAX - BASELINE_OFFSET, // 805
    min: BASELINE_SPAN_MIN,
    max: BASELINE_SPAN_MAX,
    aimDir: { x: 0, y: -1 },
  },
  [SIDES.EAST]: {
    axis: 'y',
    fixed: PLAY_MAX - BASELINE_OFFSET, // 805
    min: BASELINE_SPAN_MIN,
    max: BASELINE_SPAN_MAX,
    aimDir: { x: -1, y: 0 },
  },
  [SIDES.NORTH]: {
    axis: 'x',
    fixed: PLAY_MIN + BASELINE_OFFSET, // 195
    min: BASELINE_SPAN_MIN,
    max: BASELINE_SPAN_MAX,
    aimDir: { x: 0, y: 1 },
  },
  [SIDES.WEST]: {
    axis: 'y',
    fixed: PLAY_MIN + BASELINE_OFFSET, // 195
    min: BASELINE_SPAN_MIN,
    max: BASELINE_SPAN_MAX,
    aimDir: { x: 1, y: 0 },
  },
};

export const COIN_TYPES = {
  WHITE: 'white',
  BLACK: 'black',
  GOLD: 'gold',
  TEAL: 'teal',
  QUEEN: 'queen',
  STRIKER: 'striker',
};

export const COIN_VISUALS = {
  [COIN_TYPES.WHITE]: {
    label: 'White',
    primary: '#f5ecd7',
    secondary: '#d6c6a5',
    rim: '#b8a582',
    accent: '#9c8661',
    text: '#2c2219',
  },
  [COIN_TYPES.BLACK]: {
    label: 'Black',
    primary: '#2d2d34',
    secondary: '#1c1c22',
    rim: '#484854',
    accent: '#646473',
    text: '#f5ecd7',
  },
  [COIN_TYPES.GOLD]: {
    label: 'Amber',
    primary: '#e8a838',
    secondary: '#b87816',
    rim: '#f6cb6b',
    accent: '#8c5508',
    text: '#2c1803',
  },
  [COIN_TYPES.TEAL]: {
    label: 'Emerald',
    primary: '#2a9d8f',
    secondary: '#1b6e63',
    rim: '#56c7b9',
    accent: '#124a42',
    text: '#ffffff',
  },
  [COIN_TYPES.QUEEN]: {
    label: 'Queen',
    primary: '#d92b4b',
    secondary: '#9c142e',
    rim: '#ff6680',
    accent: '#ffd166',
    text: '#ffffff',
  },
  [COIN_TYPES.STRIKER]: {
    label: 'Striker',
    primary: '#fff7e6',
    secondary: '#e0c999',
    rim: '#c49a45',
    accent: '#b82e3b',
    text: '#2c2219',
  },
};

export const GAME_MODES = {
  ONE_V_ONE: '1v1',
  ONE_V_THREE: '1v3',
};

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    angleJitterDeg: 7.5,
    powerJitter: 0.14,
    thinkTimeMs: 700,
    allowBankShots: false,
    queenPriority: 0.4,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    angleJitterDeg: 2.6,
    powerJitter: 0.06,
    thinkTimeMs: 850,
    allowBankShots: true,
    queenPriority: 0.85,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    angleJitterDeg: 0.65,
    powerJitter: 0.02,
    thinkTimeMs: 950,
    allowBankShots: true,
    queenPriority: 1.25,
  },
};

export const PHYSICS_CONFIG = {
  FIXED_DT: 1000 / 60,
  MAX_ACCUMULATED_MS: 100,
  STOP_SPEED_THRESHOLD: 0.09,
  COIN_MASS: 1.0,
  STRIKER_MASS: 2.2,
  COIN_RESTITUTION: 0.84,
  STRIKER_RESTITUTION: 0.86,
  WALL_RESTITUTION: 0.78,
  AIR_FRICTION: 0.022,
  MAX_PULL_DIST: 155,
  MIN_PULL_DIST: 18,
  MAX_SHOT_SPEED: 34,
};

export const BOT_AVATARS = ['🤖', '🦊', '🦉', '🐯'];
export const HUMAN_AVATAR = '👑';
