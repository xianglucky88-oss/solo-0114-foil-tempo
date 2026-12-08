import { round } from '../match/round.js';
import { opponent } from './opponent.js';
import { confirmCard, commitIntermission } from '../card/state.js';
import { autoPick } from '../card/deck.js';

// 一拍交锋。若赛后进入局间，陪练按候选自动确认，训练者由 record.confirmations 或界面另行确认。
export function advance(state, move) {
  return round(state, [move, opponent(state)]);
}

// 局间确认：side 为训练者侧（0）时使用传入编号；陪练侧（1）自动确认。
// 双方齐全后一起入场；只确认一方时安全返回等待状态，不消耗比赛拍、寿命或体力。
export function resolveIntermission(state, selfCardId) {
  let next = state;
  if (next.card.picks[0] === null) next = confirmCard(next, 0, selfCardId);
  if (next.card.picks[1] === null) next = confirmCard(next, 1, autoPick(next.card.hands[1]));
  return commitIntermission(next);
}
