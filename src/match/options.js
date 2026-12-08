import { action } from './actions.js';
import { normalizeBreakPlan } from './breaks.js';
export function options(raw = {}) {
  const { ticks = 36, goal = 5, seed = 31 } = raw;
  if (!Number.isInteger(ticks) || ticks < 8 || ticks > 180) throw new Error('时钟须为 8 至 180 拍');
  if (!Number.isInteger(goal) || goal < 1 || goal > 15) throw new Error('目标分须为 1 至 15');
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('种子须为无符号 32 位整数');
  const breakPlan = normalizeBreakPlan(
    raw.breakWorkOrder ?? raw.breakPlan ?? raw.breaks,
    ticks,
    {
      segment: raw.breakSegment ?? raw.segmentTicks ?? raw.segmentRange ?? raw.segment,
      maxEndDifference: raw.maxEndDifference ?? raw.endDifferenceLimit ?? raw.balanceLimit ?? raw.balance,
    },
  );
  return { ticks, goal, seed, ...(breakPlan ? { breaks: breakPlan } : {}) };
}
export function intent(raw) {
  if (!raw || !['high', 'low'].includes(raw.line)) throw new Error('须选择高线或低线');
  action(raw.kind);
  return { kind: raw.kind, line: raw.line };
}
