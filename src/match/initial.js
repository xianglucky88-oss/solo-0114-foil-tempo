import { CENTER, MAX_ENERGY } from './rules.js';
import { options } from './options.js';
export function initial(raw) {
  const config = options(raw);
  return { config, tick: 0, score: [0, 0], position: [...CENTER], energy: [MAX_ENERGY, MAX_ENERGY],
    stances: ['open', 'open'], riposteUntil: [null, null], threats: [null, null], phase: 'live', last: null };
}
