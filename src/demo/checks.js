import { initial } from '../match/initial.js';
import { round } from '../match/round.js';
import { advance } from '../training/advance.js';
import { showBout } from './scenarios.js';
import { replay } from '../training/transcript.js';
import { findBreakSchedule, breakStatus, beginBreak, resumeBreak } from '../match/breaks.js';
import { move } from '../piste/movement.js';
const a = (kind, line = 'high') => ({ kind, line });
const start = (raw = {}) => ({ ...initial(), position: [6, 8], ...raw });
const run = (state, left, right) => round(state, [left, right]);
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
  breaks(ok) {
    const config = { seed: 1, ticks: 12, goal: 15, breaks: {
      rests: [{ allowedTicks: [4] }, { allowedTicks: [8] }],
      segment: { min: 2, max: 6 }, maxEndDifference: 4,
    } };
    const planned = findBreakSchedule(config);
    ok.equal(planned.feasible, true);
    ok.deepEqual(planned.schedule.stops, [4, 8]);
    ok.deepEqual(planned.schedule.segments, [4, 4, 4]);
    ok.equal(planned.schedule.difference, 4);
    ok.throws(() => initial({ ...config, breaks: { ...config.breaks, rests: [{ allowedTicks: [1] }, { allowedTicks: [8] }] } }), /无法排完整场/);

    let state = initial(config);
    for (let i = 0; i < 4; i += 1) state = round(state, [a('recover'), a('recover')]);
    ok.equal(state.tick, 4);
    ok.equal(breakStatus(state).required, true);
    const score = [...state.score];
    const energy = [...state.energy];
    const resting = beginBreak(state);
    ok.equal(resting.phase, 'break');
    ok.equal(advance(resting, a('thrust')), resting);
    ok.throws(() => round(resting, [a('recover'), a('recover')]), /休息/);
    const resumed = resumeBreak(resting);
    ok.deepEqual(resumed.facing, [-1, 1]);
    ok.deepEqual(resumed.position, [9, 5]);
    ok.deepEqual(resumed.score, score);
    ok.deepEqual(resumed.energy, energy);
    ok.deepEqual(resumed.threats, [null, null]);
    ok.deepEqual(resumed.riposteUntil, [null, null]);
    const approach = move(resumed.position, [a('advance'), a('advance')], resumed.facing);
    ok.deepEqual(approach.ends, [8, 6]);
    ok.equal(approach.distance, 2);
    ok.deepEqual(move([14, 5], [a('retreat'), a('recover')], [-1, 1]).exits, [true, false]);
    const swappedBoundary = round({ ...resumed, position: [14, 5] }, [a('retreat'), a('recover')]);
    ok.equal(swappedBoundary.tick, 5);
    ok.equal(swappedBoundary.last.reason, '后退出底线');
    ok.equal(swappedBoundary.last.winner, 1);
    ok.deepEqual(swappedBoundary.score, [0, 1]);

    state = resumed;
    for (let i = 0; i < 4; i += 1) state = round(state, [a('recover'), a('recover')]);
    ok.equal(breakStatus(state).required, true);
    state = resumeBreak(beginBreak(state));
    ok.deepEqual(state.facing, [1, -1]);
    ok.deepEqual(state.position, [5, 9]);
    ok.equal(state.breakDecisions.length, 2);
    return { schedule: planned.schedule.stops, firstFacing: [-1, 1], secondFacing: [1, -1], decisions: state.breakDecisions.length };
  },
  breakReplay(ok) {
    const config = { seed: 73, ticks: 12, goal: 15, breaks: {
      rests: [{ allowedTicks: [4] }, { allowedTicks: [8] }],
      segment: { min: 2, max: 6 }, maxEndDifference: 4,
    } };
    const record = { version: 1, config,
      moves: [a('recover', 'high'), a('advance', 'high'), a('recover', 'low'), a('recover', 'high')],
      breaks: [{ index: 0, tick: 4 }] };
    const out = replay(record);
    ok.deepEqual(out.state.facing, [-1, 1]);
    ok.deepEqual(out.state.position, [9, 5]);
    ok.deepEqual(replay(JSON.parse(JSON.stringify(out.record))), out);
    const continued = advance(out.state, a('advance', 'high'));
    ok.equal(continued.tick, 5);
    ok.equal(continued.phase, 'live');
    const skipped = { ...record, moves: [...record.moves, a('recover', 'high')], breaks: [] };
    ok.throws(() => replay(skipped), /最后可行停点/);
    return { tick: continued.tick, decisions: out.state.breakDecisions.length, score: out.state.score };
  },
  breakSettlement(ok) {
    const workOrder = { rests: [{ allowedTicks: [1] }], segment: { min: 1, max: 10 } };
    const boundaryConfig = { seed: 1, ticks: 10, goal: 15, breaks: workOrder };
    const boundaryState = { ...initial(boundaryConfig), position: [0, 6] };
    const stopped = round(boundaryState, [a('retreat'), a('recover')]);
    ok.equal(stopped.tick, 1);
    ok.equal(stopped.last.reason, '后退出底线');
    ok.deepEqual(stopped.score, [0, 1]);
    ok.equal(stopped.phase, 'reset');
    ok.equal(breakStatus(stopped).required, true);
    const afterRest = resumeBreak(beginBreak(stopped));
    ok.deepEqual(afterRest.score, [0, 1]);
    ok.deepEqual(afterRest.facing, [-1, 1]);
    ok.deepEqual(afterRest.position, [9, 5]);

    const finishConfig = { seed: 1, ticks: 10, goal: 1, breaks: workOrder };
    const finishingState = { ...initial(finishConfig), position: [0, 6] };
    const finished = round(finishingState, [a('retreat'), a('recover')]);
    ok.equal(finished.phase, 'finished');
    ok.equal(finished.last.victor, 1);
    ok.throws(() => beginBreak(finished), /比赛已结束/);
    return { boundaryScore: stopped.score, finishedVictor: finished.last.victor };
  },
  break: (ok) => cases.breaks(ok),
};
