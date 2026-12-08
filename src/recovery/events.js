import { RECOVERY_SIDES, cloneState } from './state.js';

export const EVENT_KINDS = Object.freeze(['exchange', 'stop', 'start']);

export function makeEvent(raw = {}) {
  const event = { kind: raw.kind };
  if (!EVENT_KINDS.includes(event.kind)) throw new Error('事件类型不可识别');
  if (event.kind === 'exchange') {
    if (raw.winner !== null && !RECOVERY_SIDES.includes(raw.winner)) throw new Error('取分方无效');
    event.winner = raw.winner ?? null;
    event.costs = Array.isArray(raw.costs) ? [...raw.costs] : [0, 0];
    event.positions = Array.isArray(raw.positions) ? [...raw.positions] : null;
  }
  return event;
}

export function isScored(event) {
  return event.kind === 'exchange' && event.winner !== null;
}

function finishAfter(state) {
  const reachedGoal = state.score.some(n => n >= state.goal);
  const timeUp = state.tick >= state.ticks;
  return reachedGoal || timeUp;
}

// 正式交锋：必须在跑表中，且每拍至多一次裁决（由调用方保证逐拍）。
export function applyExchange(before, raw) {
  const state = cloneState(before);
  if (state.phase === 'finished') throw new Error('终局后不得交锋');
  if (state.clockStopped) throw new Error('停表时不得交锋');
  const event = makeEvent({ kind: 'exchange', ...raw });
  state.tick += 1;
  for (const side of RECOVERY_SIDES) {
    state.energy[side] -= event.costs[side];
    if (state.energy[side] < 0) throw new Error('余力不足以支持该交锋');
  }
  if (event.winner !== null) state.score[event.winner] += 1;
  if (isScored(event)) {
    state.clockStopped = true;
    state.haltEpoch = (state.haltEpoch ?? 0) + 1;
    state.threats = [null, null];
    state.riposteUntil = [null, null];
    state.positions = [5, 9];
  } else if (event.positions) {
    state.positions = [...event.positions];
  }
  if (finishAfter(state)) {
    state.phase = 'finished';
    state.clockStopped = true;
  }
  return { state, event };
}

// 有分或无分的停表：不耗拍。
export function applyStop(before) {
  const state = cloneState(before);
  if (state.phase === 'finished') throw new Error('终局后不得停表');
  if (state.clockStopped) throw new Error('重复停表不构成事件');
  state.clockStopped = true;
  state.phase = 'reset';
  state.haltEpoch = (state.haltEpoch ?? 0) + 1;
  return { state, event: { kind: 'stop' } };
}

// 开剑：不耗拍；只允许在停表后发生，因此两次开剑之间必有停表。
export function applyStart(before) {
  const state = cloneState(before);
  if (state.phase === 'finished') throw new Error('终局后不得开剑');
  if (!state.clockStopped) throw new Error('跑表中重复开剑不耗拍且不构成事件');
  state.clockStopped = false;
  state.phase = 'live';
  // 开剑后旧威胁及还击权失效。
  state.threats = [null, null];
  state.riposteUntil = [null, null];
  state.threatEpoch = (state.threatEpoch ?? 0) + 1;
  return { state, event: { kind: 'start' } };
}

export function applyEvent(state, raw) {
  if (raw?.kind === 'exchange') return applyExchange(state, raw);
  if (raw?.kind === 'stop') return applyStop(state);
  if (raw?.kind === 'start') return applyStart(state);
  throw new Error('事件类型不可识别');
}
