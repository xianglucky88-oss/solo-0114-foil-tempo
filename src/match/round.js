import { SIDES } from './rules.js';
import { intent } from './options.js';
import { energyAfter } from './energy.js';
import { move } from '../piste/movement.js';
import { targetAt } from '../piste/target.js';
import { prepareAttacks } from '../exchange/attack.js';
import { parry } from '../exchange/parry.js';
import { contact } from '../exchange/contact.js';
import { priority } from '../exchange/priority.js';
import { riposteWindows } from '../exchange/riposte.js';
import { officiate } from '../official/officiate.js';
import { scoreAfter } from '../official/score.js';
import { assertExchangeAllowed, openingPositions } from './breaks.js';

export function round(state, raw) {
  if (state.phase === 'finished') throw new Error('比赛已结束');
  if (!Array.isArray(raw) || raw.length !== 2) throw new Error('交锋须有双方意图');
  const intents = raw.map(intent);
  assertExchangeAllowed(state);
  const energy = SIDES.map(side => energyAfter(state.energy[side], intents[side]));
  const facing = Array.isArray(state.facing) && state.facing.length === 2 ? state.facing : [1, -1];
  const movement = move(state.position, intents, facing);
  const targets = intents.map(targetAt);
  const attacks = prepareAttacks(state, intents);
  const tick = state.tick + 1;
  const blocked = SIDES.map(side => parry(attacks[side], intents[1 - side], movement.distance));
  const rawLights = attacks.map((attack, side) => contact(attack, blocked[side], movement.distance, targets[1 - side]));
  const right = priority(state, attacks, blocked);
  const verdict = officiate(rawLights, right, movement.exits);
  const { score, finished, victor } = scoreAfter(state.config, state.score, tick, verdict);
  const position = verdict.halt ? openingPositions(facing) : movement.ends;
  const riposteUntil = verdict.halt ? [null, null] : riposteWindows(state.riposteUntil, blocked, intents, tick);
  const threats = attacks.map((a, side) => verdict.halt || !a || blocked[side] ? null : a.line);
  const last = { tick, intents, position: movement.ends, distance: movement.distance, targets, blocked, priority: right,
    ...verdict, score, energy, victor };
  return { ...state, tick, position, score, energy, riposteUntil, threats, facing,
    breakDecisions: state.breakDecisions ?? [], activeBreak: state.activeBreak ?? null,
    phase: finished ? 'finished' : verdict.halt ? 'reset' : 'live', last };
}
