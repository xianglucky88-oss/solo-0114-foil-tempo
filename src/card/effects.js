import { MAX_ENERGY } from '../match/rules.js';
import { action } from '../match/actions.js';

// 当前适用的体力上限：基础上限与所有生效上限卡取最低值。
export function effectiveCap(activeCards) {
  let cap = MAX_ENERGY;
  for (const card of activeCards) {
    if (card.effect.cap !== undefined) cap = Math.min(cap, card.effect.cap);
  }
  return cap;
}

// 恢复量增量叠加，实际恢复量不低于零。
export function recoveryDelta(activeCards) {
  return activeCards.reduce((sum, card) => sum + (card.effect.recover ?? 0), 0);
}

// 招式支出增量叠加，实际支出不低于零。
export function effectiveCost(activeCards, kind) {
  const base = action(kind).cost;
  const delta = activeCards.reduce((sum, card) => sum + (card.effect.cost ?? 0), 0);
  return Math.max(0, base + delta);
}

// 整备动作的支出始终为零（即使有支出增量卡）。
export function actionCost(activeCards, kind) {
  return kind === 'recover' ? 0 : effectiveCost(activeCards, kind);
}

// 基础恢复量：整备 +2，退步 +1，其余为 0；再叠加恢复增量，不低于零。
export function recoveryGain(activeCards, kind) {
  const base = kind === 'recover' ? 2 : kind === 'retreat' ? 1 : 0;
  return Math.max(0, base + recoveryDelta(activeCards));
}
