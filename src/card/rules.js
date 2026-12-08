// 局间效果卡的内置工单：卡表与跨选手冲突卡对。
// 每张卡有唯一编号 id、归属 side、正的效力分 power、按实际交锋拍计算的寿命 life，
// 以及至多一类体力效果：cap（体力上限绝对值）、recover（恢复量增量）、cost（招式支出增量）。
export const DEFAULT_WORK_ORDER = Object.freeze({
  cards: [
    { id: 1, side: 0, power: 3, life: 3, effect: { cap: 5 } },
    { id: 2, side: 0, power: 5, life: 2, effect: { recover: 2 } },
    { id: 3, side: 0, power: 4, life: 4, effect: { cost: 1 } },
    { id: 4, side: 0, power: 6, life: 2, effect: { cap: 4 } },
    { id: 5, side: 0, power: 2, life: 5, effect: { recover: 1 } },
    { id: 6, side: 0, power: 7, life: 1, effect: { cost: 2 } },
    { id: 7, side: 1, power: 3, life: 3, effect: { cap: 5 } },
    { id: 8, side: 1, power: 5, life: 2, effect: { recover: 2 } },
    { id: 9, side: 1, power: 4, life: 4, effect: { cost: 1 } },
    { id: 10, side: 1, power: 6, life: 2, effect: { cap: 4 } },
    { id: 11, side: 1, power: 2, life: 5, effect: { recover: 1 } },
    { id: 12, side: 1, power: 7, life: 1, effect: { cost: 2 } },
  ],
  // 同一对卡不能同时生效（跨选手）。
  conflicts: [
    [2, 9],
    [4, 10],
    [6, 8],
  ],
});

export const HAND_SIZE = 3;

// 校验工单：编号唯一、效力分为正、寿命为正整数，冲突双方都是已登记的卡且分属两侧。
export function workOrder(raw = DEFAULT_WORK_ORDER) {
  if (!raw || !Array.isArray(raw.cards) || raw.cards.length === 0) throw new Error('工单须含卡表');
  if (!Array.isArray(raw.conflicts)) throw new Error('工单冲突表无效');
  const ids = new Set();
  const byId = new Map();
  for (const card of raw.cards) {
    if (!Number.isInteger(card.id) || ids.has(card.id)) throw new Error('卡编号须唯一');
    if (!Number.isInteger(card.power) || card.power <= 0) throw new Error('效力分须为正整数');
    if (!Number.isInteger(card.life) || card.life <= 0) throw new Error('寿命须为正整数');
    if (![0, 1].includes(card.side)) throw new Error('卡须归属一方选手');
    const keys = Object.keys(card.effect ?? {});
    if (keys.length !== 1 || !['cap', 'recover', 'cost'].includes(keys[0])) throw new Error('卡效果类型无效');
    const [key] = keys;
    if (!Number.isInteger(card.effect[key]) || card.effect[key] < 0) throw new Error('卡效果数值无效');
    if (key === 'cap' && card.effect.cap <= 0) throw new Error('体力上限须为正');
    ids.add(card.id);
    byId.set(card.id, card);
  }
  for (const pair of raw.conflicts) {
    if (!Array.isArray(pair) || pair.length !== 2 || !byId.has(pair[0]) || !byId.has(pair[1]))
      throw new Error('冲突卡对须引用已登记卡');
    if (byId.get(pair[0]).side === byId.get(pair[1]).side) throw new Error('冲突卡对须跨选手');
  }
  return { cards: raw.cards.map(card => ({ ...card, effect: { ...card.effect } })), conflicts: raw.conflicts.map(pair => [...pair]) };
}
