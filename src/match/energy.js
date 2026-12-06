import { action } from './actions.js';
import { MAX_ENERGY } from './rules.js';
export function afford(energy, intent) {
  if (energy < action(intent.kind).cost) throw new Error('体力不足');
}
export function energyAfter(energy, intent) {
  afford(energy, intent);
  const gain = intent.kind === 'recover' ? 2 : intent.kind === 'retreat' ? 1 : 0;
  return Math.min(MAX_ENERGY, energy - action(intent.kind).cost + gain);
}
