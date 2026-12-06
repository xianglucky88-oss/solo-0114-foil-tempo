import { round } from '../match/round.js';
import { opponent } from './opponent.js';

export function advance(state, move) {
  return round(state, [move, opponent(state)]);
}
