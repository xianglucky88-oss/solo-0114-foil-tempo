import { CENTER, MAX_ENERGY } from './rules.js';
import { options } from './options.js';
import { assertBreakSchedule } from './breaks.js';
export function initial(raw) {
  const config = options(raw);
  // 开局前必须能把工单中的全部休息和首末段排进打满全场的拍数。
  assertBreakSchedule(config);
  return { config, tick: 0, score: [0, 0], position: [...CENTER], energy: [MAX_ENERGY, MAX_ENERGY],
    stances: ['open', 'open'], riposteUntil: [null, null], threats: [null, null],
    facing: [1, -1], breakDecisions: [], activeBreak: null, phase: 'live', last: null };
}
