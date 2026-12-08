import { CENTER, SIDES } from './rules.js';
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
import { ageTick, activeCards, applyCapClamp, openIntermission } from '../card/state.js';

export function round(state, raw) {
  if (state.phase === 'finished') throw new Error('比赛已结束');
  if (state.phase === 'intermission') throw new Error('局间候选卡确认未齐');
  if (!Array.isArray(raw) || raw.length !== 2) throw new Error('交锋须有双方意图');
  const intents = raw.map(intent);

  // 每个实际交锋拍先老化全部有效卡（被压下的卡同样扣寿命），到期即移除并重选生效组合。
  let next = ageTick(state);
  next = applyCapClamp(next);
  const cardsBefore = SIDES.map(side => activeCards(next).filter(card => card.side === side));

  // 体力按当下真正的可用规则结算；不可负担的出招在 energyAfter 内抛出，不消耗比赛拍或寿命。
  const energy = SIDES.map(side => energyAfter(next.energy[side], intents[side], cardsBefore[side]));
  const movement = move(next.position, intents);
  const targets = intents.map(targetAt);
  const attacks = prepareAttacks(next, intents);
  const tick = next.tick + 1;
  const blocked = SIDES.map(side => parry(attacks[side], intents[1 - side], movement.distance));
  const rawLights = attacks.map((attack, side) => contact(attack, blocked[side], movement.distance, targets[1 - side]));
  const right = priority(next, attacks, blocked);
  const verdict = officiate(rawLights, right, movement.exits);
  const { score, finished, victor } = scoreAfter(next.config, next.score, tick, verdict);
  const scored = verdict.winner !== null;
  const position = verdict.halt ? [...CENTER] : movement.ends;
  const riposteUntil = verdict.halt ? [null, null] : riposteWindows(next.riposteUntil, blocked, intents, tick);
  const threats = attacks.map((a, side) => verdict.halt || !a || blocked[side] ? null : a.line);
  const active = SIDES.map(side => cardsBefore[side].map(card => card.id));
  const last = { tick, intents, position: movement.ends, distance: movement.distance, targets, blocked, priority: right,
    ...verdict, score, energy, victor, cards: active };

  next = { ...next, tick, position, score, energy, riposteUntil, threats,
    phase: finished ? 'finished' : verdict.halt ? 'reset' : 'live', last,
    card: { ...next.card, active } };

  // 比赛仍可继续的正式得分之后开局间；终局得分不再发卡。
  if (!finished && scored) next = openIntermission(next);
  return next;
}
