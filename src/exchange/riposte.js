import { RIPOSTE_TICKS } from '../match/rules.js';
export function riposteWindows(previous, blocked, intents, tick) {
  return previous.map((until, side) => blocked[1 - side] ? tick + RIPOSTE_TICKS
    : until !== null && until > tick && ['advance', 'recover'].includes(intents[side].kind) ? until : null);
}
export function hasRiposte(window, tick, attack) {
  return attack?.kind === 'riposte' && window !== null && window >= tick;
}
