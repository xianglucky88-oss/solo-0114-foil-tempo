// 已签发判灯器上的实战回合：多解释裁决，计分与停表一致才结算，分歧冻结拍前状态、拒收新招。
// 灯归触击原拍；已结算按当时签发与结算证据重演，未结算用开剑版接线。
import { SIDES, CENTER } from '../match/rules.js';
import { intent } from '../match/options.js';
import { energyAfter } from '../match/energy.js';
import { move } from '../piste/movement.js';
import { targetAt } from '../piste/target.js';
import { prepareAttacks } from '../exchange/attack.js';
import { parry } from '../exchange/parry.js';
import { contact } from '../exchange/contact.js';
import { priority } from '../exchange/priority.js';
import { riposteWindows } from '../exchange/riposte.js';
import { officiate } from '../official/officiate.js';
import { scoreAfter } from '../official/score.js';
import { lightWindowReport, lockedContactsUnder } from './adjudicate.js';

function baseOutcome(state, raw) {
  const intents = raw.map(intent);
  const energy = SIDES.map(side => energyAfter(state.energy[side], intents[side]));
  const movement = move(state.position, intents);
  const targets = intents.map(targetAt);
  const attacks = prepareAttacks(state, intents);
  const tick = state.tick + 1;
  const blocked = SIDES.map(side => parry(attacks[side], intents[1 - side], movement.distance));
  const hits = attacks.map((attack, side) =>
    contact(attack, blocked[side], movement.distance, targets[1 - side]));
  const right = priority(state, attacks, blocked);
  return { intents, energy, movement, targets, attacks, tick, blocked, hits, right };
}

function sameVerdict(a, b) {
  return a.halt === b.halt && a.winner === b.winner;
}

// 认证签发结论在某拍的全部解释裁决。
export function certifiedBeat(state, raw, certification) {
  if (!certification?.certified) throw new Error('判灯器未签发，拒绝开剑');
  if (state.phase === 'frozen') throw new Error('拍前状态已冻结，拒收新招');
  if (state.phase === 'finished') throw new Error('比赛已结束');
  const base = baseOutcome(state, raw);
  const contacts = base.hits.map((hit, side) => hit ? { ...hit, side } : null);
  const report = lightWindowReport(certification, contacts);

  const outcomes = certification.explanations.map(explanation => {
    // contacts 已带 side，用于映射触板；已按绝对脉冲时刻与锁灯窗判定，直接作为最终灯。
    const lockedHits = lockedContactsUnder(explanation, contacts.map(h => (h ? { ...h } : null)));
    const verdict = officiate(lockedHits, base.right, base.movement.exits, lockedHits);
    const scored = scoreAfter(state.config, state.score, base.tick, verdict);
    return { explanation, verdict, scored };
  });

  const reference = outcomes[0];
  const consistent = outcomes.every(o =>
    sameVerdict(o.verdict, reference.verdict) &&
    o.scored.score[0] === reference.scored.score[0] &&
    o.scored.score[1] === reference.scored.score[1] &&
    o.scored.finished === reference.scored.finished);

  // 保留双方原招：冻结时不消耗、不位移，仅登记待判。
  if (!consistent) {
    return {
      ...state,
      phase: 'frozen',
      frozen: {
        tick: base.tick,
        intents: base.intents,
        contacts,
        report,
        outcomes: outcomes.map(o => ({
          halt: o.verdict.halt,
          winner: o.verdict.winner,
          reason: o.verdict.reason,
          score: o.scored.score,
        })),
      },
      last: state.last,
    };
  }

  const verdict = reference.verdict;
  const { score, finished, victor } = reference.scored;
  const tick = base.tick;
  const position = verdict.halt ? [...CENTER] : base.movement.ends;
  const riposteUntil = verdict.halt
    ? [null, null]
    : riposteWindows(state.riposteUntil, base.blocked, base.intents, tick);
  const threats = base.attacks.map((a, side) =>
    verdict.halt || !a || base.blocked[side] ? null : a.line);
  const last = {
    tick, intents: base.intents, position: base.movement.ends, distance: base.movement.distance,
    targets: base.targets, blocked: base.blocked, priority: base.right,
    ...verdict, lights: verdict.lights, score, energy: base.energy, victor,
    window: report,
    settledWith: {
      certificationId: certification.id ?? null,
      explanationCount: certification.explanations.length,
      delayOptions: certification.classification.delays,
    },
  };
  return {
    ...state,
    tick, position, score, energy: base.energy, riposteUntil, threats,
    phase: finished ? 'finished' : verdict.halt ? 'reset' : 'live',
    last,
  };
}

// 待判拍补证后解冻：证据更正并通过核验及独立验收后，原拍只能结算一次。
export function resolveFrozen(state, raw, reissued) {
  if (state.phase !== 'frozen') throw new Error('当前无待判拍');
  if (!reissued?.certified) return { ...state, phase: 'frozen', pending: true };
  const preFreeze = { ...state, phase: 'live', frozen: null };
  const next = certifiedBeat(preFreeze, state.frozen.intents.map(i => ({ ...i })), reissued);
  if (next.phase === 'frozen') return { ...state, phase: 'frozen', pending: true };
  return { ...next, phase: next.phase, resolvedTick: state.frozen.tick };
}
