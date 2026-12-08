import { bestSet } from './select.js';
import { dealHands } from './deck.js';
import { effectiveCap } from './effects.js';

export const CARD_PHASES = Object.freeze({
  live: 'live',
  reset: 'reset',
  intermission: 'intermission',
  finished: 'finished',
});

// 从持有的有效卡中按工单冲突选出本拍生效的一组（编号数组）。
export function activeIds(state) {
  const cards = state.card.holding.map(entry => entry.card);
  return bestSet(cards, state.card.workOrder.conflicts);
}

export function activeCards(state) {
  const ids = new Set(activeIds(state));
  return state.card.holding.filter(entry => ids.has(entry.card.id)).map(entry => entry.card);
}

// 每个实际交锋拍前调用：所有仍在有效期的卡（含被压下的卡）寿命减一，到期移除，
// 然后按新的有效卡重选生效组合。被压下的卡照样老化，冲突解除且仍有余期即可重新生效。
export function ageTick(state) {
  const holding = state.card.holding
    .map(entry => ({ ...entry, life: entry.life - 1 }))
    .filter(entry => entry.life > 0);
  return { ...state, card: { ...state.card, holding } };
}

// 依据当前生效组合重算并截取体力：上限降低立即截掉超额体力，上限回升不返还。
export function applyCapClamp(state) {
  const caps = state.energy.map((energy, side) => {
    const cards = activeCards(state).filter(card => card.side === side);
    return Math.min(energy, effectiveCap(cards));
  });
  return { ...state, energy: caps };
}

// 非终局正式得分后开局间：从开赛种子为本局间发出候选卡，等待双方各确认一张。
export function openIntermission(state) {
  const deal = state.card.deals;
  const hands = dealHands(state.card.workOrder, state.config.seed, deal);
  return {
    ...state,
    phase: CARD_PHASES.intermission,
    card: {
      ...state.card,
      deals: deal + 1,
      hands,
      picks: [null, null],
    },
  };
}

// 一方确认候选卡（按卡编号）。确认未齐不消耗比赛拍、卡的寿命或选手体力。
export function confirmCard(state, side, cardId) {
  if (state.phase !== CARD_PHASES.intermission) throw new Error('当前不在局间确认阶段');
  if (![0, 1].includes(side)) throw new Error('选手侧别无效');
  const hand = state.card.hands[side];
  if (!hand.some(card => card.id === cardId)) throw new Error('只能确认本局间发出的候选卡');
  const picks = [...state.card.picks];
  picks[side] = cardId;
  return { ...state, card: { ...state.card, picks } };
}

// 两张确认齐全后一起入场，按同一结果调整体力并回到交锋。
export function commitIntermission(state) {
  if (state.phase !== CARD_PHASES.intermission) throw new Error('当前不在局间确认阶段');
  if (state.card.picks.some(pick => pick === null)) throw new Error('双方确认未齐');
  const byId = new Map(state.card.workOrder.cards.map(card => [card.id, card]));
  const holding = [...state.card.holding];
  for (const [side, id] of state.card.picks.entries()) {
    const card = byId.get(id);
    if (!card || card.side !== side) throw new Error('确认卡归属无效');
    const index = holding.findIndex(entry => entry.card.id === id);
    const snapshot = { card, life: card.life };
    if (index >= 0) holding[index] = snapshot;
    else holding.push(snapshot);
  }
  let next = {
    ...state,
    phase: CARD_PHASES.live,
    card: { ...state.card, holding, hands: [[], []], picks: [null, null] },
  };
  // 到期与非终局得分同拍时，新卡确认后按同一个结果重算上限并截取体力。
  next = applyCapClamp(next);
  return next;
}
