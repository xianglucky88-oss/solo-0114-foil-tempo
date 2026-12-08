import { CENTER, MAX_ENERGY } from './rules.js';
import { options } from './options.js';
import { workOrder as normalizeWorkOrder, DEFAULT_WORK_ORDER } from '../card/rules.js';

export function initial(raw = {}) {
  const config = options(raw);
  const order = normalizeWorkOrder(raw.workOrder ?? DEFAULT_WORK_ORDER);
  return {
    config,
    tick: 0,
    score: [0, 0],
    position: [...CENTER],
    energy: [MAX_ENERGY, MAX_ENERGY],
    stances: ['open', 'open'],
    riposteUntil: [null, null],
    threats: [null, null],
    phase: 'live',
    last: null,
    card: {
      workOrder: order,
      holding: [],
      hands: [[], []],
      picks: [null, null],
      deals: 0,
      active: [],
    },
  };
}
