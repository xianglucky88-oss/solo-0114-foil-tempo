import { action } from '../match/actions.js';
export function parry(attack, defense, distance) {
  if (!attack || !action(defense.kind).guard || defense.line !== attack.line) return false;
  return distance <= attack.reach + 0.4 && action(defense.kind).tempo <= attack.hit;
}
