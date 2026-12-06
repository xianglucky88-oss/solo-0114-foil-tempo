import { initial } from '../match/initial.js';
import { round } from '../match/round.js';
import { showBout } from './scenarios.js';
import { replay } from '../training/transcript.js';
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
};
