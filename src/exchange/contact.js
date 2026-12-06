import { onTarget } from '../piste/target.js';
export function contact(attack, blocked, distance, target) {
  if (!attack || blocked || distance > attack.reach) return null;
  return { time: attack.hit, line: attack.line, valid: onTarget(attack.line, target) };
}
