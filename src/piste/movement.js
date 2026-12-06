import { action } from '../match/actions.js';
import { PISTE } from '../match/rules.js';
export function move(positions, intents) {
  const ends = intents.map((i, side) => positions[side] + action(i.kind).move * (side === 0 ? 1 : -1));
  const exits = ends.map((p, side) => side === 0 ? p < 0 : p > PISTE);
  if (ends[1] - ends[0] < 1) {
    const mid = (ends[0] + ends[1]) / 2;
    ends[0] = mid - 0.5;
    ends[1] = mid + 0.5;
  }
  return { ends, exits, distance: ends[1] - ends[0] };
}
