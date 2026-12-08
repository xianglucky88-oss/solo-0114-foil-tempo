import { round } from '../match/round.js';
import { opponent } from './opponent.js';

export function advance(state, move) {
  // 休息不是交锋拍：此时提交的招式既不结算，也不推进 tick。
  if (state.phase === 'break') return state;
  return round(state, [move, opponent(state)]);
}
