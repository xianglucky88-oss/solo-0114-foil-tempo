// 断录复赛的领域状态。
// clockStopped 对应停表；phase 只取 live / reset / finished。
export const RECOVERY_SIDES = [0, 1];

export function freshState(raw = {}) {
  const state = {
    seed: Number.isInteger(raw.seed) ? raw.seed : 31,
    ticks: Number.isInteger(raw.ticks) ? raw.ticks : 36,
    goal: Number.isInteger(raw.goal) ? raw.goal : 5,
    tick: Number.isInteger(raw.tick) ? raw.tick : 0,
    score: Array.isArray(raw.score) ? [...raw.score] : [0, 0],
    clockStopped: Boolean(raw.clockStopped),
    positions: Array.isArray(raw.positions) ? [...raw.positions] : [5, 9],
    energy: Array.isArray(raw.energy) ? [...raw.energy] : [6, 6],
    threats: Array.isArray(raw.threats) ? [...raw.threats] : [null, null],
    riposteUntil: Array.isArray(raw.riposteUntil) ? [...raw.riposteUntil] : [null, null],
    phase: raw.phase ?? 'live',
    threatEpoch: raw.threatEpoch ?? 0,
    haltEpoch: raw.haltEpoch ?? 0,
  };
  return normalizeState(state);
}

export function cloneState(state) {
  return {
    ...state,
    score: [...state.score],
    positions: [...state.positions],
    energy: [...state.energy],
    threats: [...state.threats],
    riposteUntil: [...state.riposteUntil],
  };
}

export function normalizeState(state) {
  if (!Number.isInteger(state.seed) || state.seed < 0 || state.seed > 0xffffffff)
    throw new Error('种子须为无符号 32 位整数');
  if (!Number.isInteger(state.ticks) || state.ticks < 1) throw new Error('时限拍数无效');
  if (!Number.isInteger(state.goal) || state.goal < 1) throw new Error('制胜分无效');
  if (!Number.isInteger(state.tick) || state.tick < 0 || state.tick > state.ticks)
    throw new Error('拍号超出时限');
  for (const side of RECOVERY_SIDES) {
    if (!Number.isInteger(state.score[side]) || state.score[side] < 0) throw new Error('比分无效');
    if (typeof state.positions[side] !== 'number') throw new Error('站位无效');
    if (!Number.isInteger(state.energy[side]) || state.energy[side] < 0) throw new Error('余力无效');
  }
  if (!['live', 'reset', 'finished'].includes(state.phase)) throw new Error('赛局阶段无效');
  state.clockStopped = Boolean(state.clockStopped);
  if (state.phase === 'finished') state.clockStopped = true;
  if (state.phase === 'live' && state.clockStopped) throw new Error('跑表阶段不得带停表标记');
  if (state.phase === 'reset' && !state.clockStopped) throw new Error('复位阶段必须处于停表');
  return state;
}

// 去掉威胁纪元，只比较可继续比赛的竞技状态。
export function competitiveKey(state) {
  return JSON.stringify([
    state.tick,
    state.score,
    state.clockStopped,
    state.positions,
    state.energy,
    state.phase,
  ]);
}

export function stateKey(state, used, adjudicated) {
  return JSON.stringify([
    state.tick,
    state.score,
    state.clockStopped,
    state.positions,
    state.energy,
    state.phase,
    state.threats,
    state.riposteUntil,
    state.threatEpoch,
    state.haltEpoch,
    [...used].sort((a, b) => a - b),
    [...adjudicated].sort((a, b) => a - b),
  ]);
}
