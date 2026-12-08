import { initial } from '../match/initial.js';
import { round } from '../match/round.js';
import { showBout } from './scenarios.js';
import { replay } from '../training/transcript.js';
import { mirrorCoinState, resolveCoinBeat } from '../match/coin.js';
const a = (kind, line = 'high') => ({ kind, line });
const start = (raw = {}) => ({ ...initial(), position: [6, 8], ...raw });
const run = (state, left, right) => round(state, [left, right]);
const coinState = (coin = {}, outer = {}) => initial({
  ticks: 12, goal: 5, seed: 31, ...outer,
  coin: {
    cells: 4, priority: 0, wallets: [1, 1], target: 99,
    gates: [{ id: 'mid', at: 7, openCells: [1, 2, 3, 4] }],
    coins: [{ id: 'gold', at: 7 }],
    ...coin,
  },
});
const result = (state, ok) => { ok.ok(state.last); return { tick: state.tick, reason: state.last.reason, score: state.score }; };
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
  coin(ok) {
    let s = coinState({ target: 1 });
    s = run(s, a('lunge'), a('recover'));
    ok.equal(s.phase, 'finished');
    ok.equal(s.last.victor, 0);
    ok.deepEqual(s.coin.collected, [1, 0]);
    ok.equal(s.last.coin.pickups[0].cell, 4);
    ok.equal(s.last.coin.crossings.length, 0);
    ok.equal(s.last.winner, 0);
    ok.deepEqual(s.score, [1, 0]);

    let paid = coinState({ cells: 2, wallets: [1, 1] });
    paid.position = [6.5, 9];
    paid = run(paid, a('advance'), a('recover'));
    ok.equal(paid.last.coin.crossings.length, 1);
    ok.equal(paid.last.coin.crossings[0].cell, 2);
    ok.deepEqual(paid.coin.wallets, [1, 1]);

    let newCoin = coinState({ cells: 2, wallets: [0, 0] });
    newCoin.position = [6.5, 9];
    newCoin = run(newCoin, a('advance'), a('recover'));
    ok.equal(newCoin.last.coin.crossings.length, 0);
    ok.equal(newCoin.last.coin.pickups.length, 1);
    ok.deepEqual(newCoin.coin.wallets, [1, 0]);

    const record = { version: 2, config: coinState().config, moves: [a('advance'), a('recover')] };
    const out = replay(record);
    ok.deepEqual(replay(JSON.parse(JSON.stringify(out.record))), out);
    return { pickup: s.coin.collected, light: s.score, crossings: paid.last.coin.crossings.length, replaySteps: out.steps.length };
  },
  coinMirror(ok) {
    const state = coinState({ cells: 4, priority: 0, wallets: [3, 3] });
    const intents = [a('advance'), a('advance')];
    const original = resolveCoinBeat(state.coin, state.position, intents, state.tick);
    const mirrored = mirrorCoinState(state);
    const reflected = resolveCoinBeat(mirrored.coin, mirrored.position, [intents[1], intents[0]], state.tick);
    ok.deepEqual(reflected.plan.ratios, [...original.plan.ratios].reverse());
    ok.deepEqual(reflected.movement.ends, [14 - original.movement.ends[1], 14 - original.movement.ends[0]]);
    ok.deepEqual(reflected.plan.activityBySide, [original.plan.activityBySide[1], original.plan.activityBySide[0]]);
    return { candidates: original.candidateCount, ends: original.movement.ends, priority: original.plan.priority };
  },
};
