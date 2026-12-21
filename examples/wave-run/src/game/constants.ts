export const TICK_HZ = 60;
export const TICK_MS = 1000 / TICK_HZ;

export const VIEW_WIDTH_PX = 460;
export const VIEW_HEIGHT_PX = 150;
export const PLAYER_X_PX = 24;

export const START_SPEED_PX_PER_TICK = 6;
export const MAX_SPEED_PX_PER_TICK = 13;
export const ACCELERATION_PX_PER_TICK2 = 0.001;

export const GRAVITY_PX_PER_TICK2 = 0.6;
export const JUMP_VELOCITY_PX_PER_TICK = 10;
export const MIN_JUMP_HEIGHT_PX = 30;
export const MAX_JUMP_HEIGHT_PX = 63;
export const DROP_VELOCITY_PX_PER_TICK = 5;
export const DOUBLE_JUMP_VELOCITY_PX_PER_TICK = 8.5;
export const SPEED_DROP_COEFFICIENT = 3;

export const CLEAR_TICKS = Math.round(3000 / TICK_MS);
export const GAP_COEFFICIENT = 0.6;
export const MAX_GAP_COEFFICIENT = 1.5;
export const MAX_OBSTACLE_DUPLICATION = 2;
export const MAX_OBSTACLE_LENGTH = 3;

export const POINTS_PER_PX = 0.025;
export const MILESTONE_POINTS = 100;
export const BIG_MILESTONE_POINTS = 1000;
export const NIGHT_EVERY_POINTS = 700;
export const NIGHT_FADE_TICKS = 90;
