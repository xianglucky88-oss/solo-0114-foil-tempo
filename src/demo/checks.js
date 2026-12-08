import { initial } from '../match/initial.js';
import { round } from '../match/round.js';
import { showBout } from './scenarios.js';
import { replay } from '../training/transcript.js';
import { bestSet } from '../card/select.js';
import { workOrder } from '../card/rules.js';
import { dealHands, autoPick } from '../card/deck.js';
import {
  activeCards, ageTick, applyCapClamp, confirmCard, commitIntermission, openIntermission,
} from '../card/state.js';
import { actionCost, effectiveCap, recoveryGain } from '../card/effects.js';

const a = (kind, line = 'high') => ({ kind, line });
const start = (raw = {}) => ({ ...initial(), position: [6, 8], ...raw });
const run = (state, left, right) => round(state, [left, right]);
const result = (state, ok) => { ok.ok(state.last); return { tick: state.tick, reason: state.last.reason, score: state.score }; };
const clone = state => JSON.parse(JSON.stringify(state));
const withCards = (state, entries, conflicts = state.card.workOrder.conflicts) => {
  const next = clone(state);
  next.card.workOrder.conflicts = conflicts;
  next.card.holding = entries.map(([card, life]) => ({ card, life }));
  return next;
};

export const cases = {
  approach(ok) { const s = run(initial(), a('advance'), a('advance')); ok.deepEqual(s.position, [6, 8]); return result(s, ok); },
  distance(ok) { const s = run(initial(), a('thrust'), a('recover')); ok.equal(s.last.halt, false); return result(s, ok); },
  single(ok) { const s = run(start(), a('thrust'), a('recover')); ok.deepEqual(s.score, [1, 0]); return result(s, ok); },
  invalid(ok) { const s = run(start(), a('thrust', 'low'), a('thrust')); ok.equal(s.last.halt, true); ok.equal(s.last.lights[0].valid, false); return result(s, ok); },
  double(ok) { const s = run(start(), a('counter'), a('thrust')); ok.equal(s.last.winner, 1); return result(s, ok); },
  parry(ok) { const s = run(start(), a('parry'), a('thrust')); ok.deepEqual(s.last.blocked, [false, true]); ok.equal(s.riposteUntil[0], 3); return result(s, ok); },
  riposte(ok) { const s = run(run(start(), a('parry'), a('thrust')), a('riposte'), a('thrust')); ok.equal(s.last.winner, 0); return result(s, ok); },
  boundary(ok) { const s = run(start({ position: [0, 6] }), a('retreat'), a('recover')); ok.equal(s.last.winner, 1); return result(s, ok); },
  stamina(ok) { const s = start({ energy: [0, 0] }); ok.throws(() => run(s, a('lunge'), a('recover')), /体力/); const r = run(s, a('recover'), a('recover')); ok.deepEqual(r.energy,[2,2]); return result(r, ok); },
  finish(ok) { const s = run(start({ tick: 35 }), a('recover'), a('recover')); ok.equal(s.phase, 'finished'); ok.throws(() => run(s,a('recover'),a('recover')),/结束/); return result(s, ok); },
  replay(ok) { const out = replay(showBout); ok.deepEqual(replay(JSON.parse(JSON.stringify(out.record))), out); return { steps: out.steps.length, score: out.state.score }; },

  // 每次发卡或到期后选总效力分最高的可并存组合；同分按最小编号字典序保留。
  cardselect(ok) {
    const order = workOrder();
    const find = id => order.cards.find(card => card.id === id);
    ok.deepEqual(bestSet(order.cards, order.conflicts), [1, 2, 3, 4, 5, 6, 7, 11, 12]);
    // 冲突 (2,9)：2 效力 5 高于 9 效力 4，排除 9。
    ok.deepEqual(bestSet([find(2), find(9), find(8)], [[2, 9]]), [2, 8]);
    // 同分冲突 (1,7) 各 3 分：保留编号更小的 1。
    ok.deepEqual(bestSet([find(1), find(7)], [[1, 7]]), [1]);
    // 两组总权相同（6+2 = 8+2 = 9）：字典序 [6,11] 小于 [8,11]，保留前者。
    ok.deepEqual(bestSet([find(6), find(8), find(11)], [[6, 8]]), [6, 11]);
    return { chosen: bestSet(order.cards, order.conflicts) };
  },

  // 正式得分且比赛继续后双方各确认一张候选，齐全后一起入场；确认未齐不消耗拍、寿命、体力。
  intermission(ok) {
    let s = run(start(), a('thrust'), a('recover'));
    ok.equal(s.phase, 'intermission');
    ok.deepEqual(s.score, [1, 0]);
    ok.equal(s.card.hands[0].length, 3);
    ok.equal(s.card.hands[1].length, 3);
    const frozenTick = s.tick;
    const frozenEnergy = [...s.energy];
    s = confirmCard(s, 0, s.card.hands[0][0].id);
    ok.throws(() => commitIntermission(s), /未齐/);
    ok.equal(s.tick, frozenTick);
    ok.deepEqual(s.energy, frozenEnergy);
    ok.throws(() => round(s, [a('advance'), a('advance')]), /确认未齐/);
    s = confirmCard(s, 1, autoPick(s.card.hands[1]));
    s = commitIntermission(s);
    ok.equal(s.phase, 'live');
    ok.equal(s.card.holding.length, 2);
    ok.deepEqual(s.card.picks, [null, null]);
    // 候选由种子确定性派生，同一局间重发一致。
    const order = workOrder();
    ok.deepEqual(dealHands(order, s.config.seed, 0), dealHands(order, s.config.seed, 0));
    return { phase: s.phase, holding: s.card.holding.map(entry => entry.card.id) };
  },

  // 被压下的卡照样老化；冲突解除且仍有余期即可重新生效；到期即从有效池移除。
  suppression(ok) {
    const order = workOrder();
    const find = id => order.cards.find(card => card.id === id);
    let s = withCards(initial(), [[find(2), 3], [find(9), 1]], [[2, 9]]);
    ok.deepEqual(activeCards(s).map(card => card.id), [2]);
    s = ageTick(s);
    ok.deepEqual(s.card.holding.map(entry => entry.card.id), [2]);
    ok.deepEqual(activeCards(s).map(card => card.id), [2]);
    // 寿命耗尽的卡不再入场。
    let t = withCards(initial(), [[find(6), 1]]);
    t = ageTick(t);
    ok.equal(t.card.holding.length, 0);
    return { active: activeCards(s).map(card => card.id) };
  },

  // 上限取最低并立即截断超额体力，回升不返还；恢复与支出增量叠加、不为负，整备支出为零。
  cardenergy(ok) {
    const order = workOrder();
    const find = id => order.cards.find(card => card.id === id);
    let s = withCards(initial(), [[find(4), 2]]);
    s.energy = [3, 6];
    s = applyCapClamp(s);
    ok.equal(s.energy[0], 3);
    s.energy = [6, 6];
    s = applyCapClamp(s);
    ok.deepEqual(s.energy, [4, 6]);
    s = ageTick(ageTick(s));
    s = applyCapClamp(s);
    ok.equal(s.energy[0], 4);
    ok.equal(effectiveCap([find(4), find(1)]), 4);
    ok.equal(actionCost([find(3)], 'lunge'), 3);
    ok.equal(actionCost([find(3), find(6)], 'thrust'), 4);
    ok.equal(actionCost([find(3)], 'recover'), 0);
    ok.equal(recoveryGain([find(2)], 'recover'), 4);
    ok.equal(recoveryGain([find(2), find(5)], 'retreat'), 4);
    return { energy: s.energy, cap: effectiveCap([find(4)]) };
  },

  // 录像复现实际生效的卡、体力变化与确认；同一记录重放完全一致。
  cardreplay(ok) {
    const doc = {
      version: 1,
      config: { seed: 73, ticks: 36, goal: 5 },
      moves: [
        a('thrust'), a('advance'), a('lunge', 'low'), a('parry', 'high'),
        a('thrust'), a('recover', 'low'), a('advance'), a('lunge', 'low'),
      ],
    };
    const out = replay(doc);
    ok.ok(out.record.confirmations.length > 0);
    const again = replay(JSON.parse(JSON.stringify(out.record)));
    ok.deepEqual(again.state, out.state);
    ok.deepEqual(again.steps.map(step => step.cards), out.steps.map(step => step.cards));
    ok.deepEqual(again.steps.map(step => step.energy), out.steps.map(step => step.energy));
    return { deals: out.record.confirmations.length, score: out.state.score, cards: out.steps.map(step => step.cards) };
  },
};
