import { action } from './actions.js';
import { actionCost, effectiveCap, recoveryGain } from '../card/effects.js';

export function afford(energy, intent, activeCards = []) {
  if (energy < actionCost(activeCards, intent.kind)) throw new Error('体力不足');
}

export function energyAfter(energy, intent, activeCards = []) {
  afford(energy, intent, activeCards);
  // 整备动作的支出保持为零；实际支出与恢复量均不低于零。
  const cost = actionCost(activeCards, intent.kind);
  const gain = recoveryGain(activeCards, intent.kind);
  return Math.min(effectiveCap(activeCards), energy - cost + gain);
}

// 无动作的纯结算：用于上限变化时立即截掉超额体力（上限回升不返还）。
export function clampToCap(energy, activeCards) {
  return Math.min(energy, effectiveCap(activeCards));
}

// 兼容旧调用点的基础动作支出查询。
export function baseCost(intent) {
  return action(intent.kind).cost;
}
