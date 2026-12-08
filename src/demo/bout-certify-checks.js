import { initial } from '../match/initial.js';
import { certify } from '../certify/certify.js';
import { certifiedBeat, resolveFrozen } from '../certify/bout.js';
import { lightWindowReport } from '../certify/adjudicate.js';
import { createCertifiedBout, playBeat, settlePending, replayCertified } from '../certify/replay.js';
import { cleanTrial, ambiguousDelayTrial } from './certify-scenarios.js';

const a = (kind, line = 'high') => ({ kind, line });
const start = (raw = {}) => ({ ...initial(), position: [6, 8], ...raw });
const cert = () => ({ ...certify(cleanTrial()), id: 'opening' });
const ambiguous = () => ({ ...certify(ambiguousDelayTrial()), id: 'ambiguous' });

// 构造一版自洽证据：板 0 延迟可取 0 或 60（锁窗宽 35），其余板延迟固定。
function splitCertification() {
  const trial = cleanTrial([5, 12, 7, 9]);
  // 板 0 验收记录：真窗 [10,70] 同时覆盖延迟 0 与 60 的脉冲，点前/点后假窗钉边界。
  trial[0].windows = trial[0].windows.flatMap(w => {
    if (w.light !== 0) return [w];
    return [
      { light: 0, from: 11, to: 69, lit: false },
      { light: 0, from: 10, to: 70, lit: true },
      { light: 0, from: 71, to: 110, lit: false },
    ];
  });
  // multi 记录里板 0（at=20）灯窗放宽到同时容纳延迟 0（脉冲 20）与 60（脉冲 80）。
  const multi = trial.find(r => r.id === 'multi');
  multi.windows = multi.windows.map(w =>
    w.light === 0 ? { light: 0, from: 20, to: 80, lit: true } : w);
  return { ...certify(trial), id: 'split' };
}

export const boutCertifyCases = {
  // 未签发拒绝开剑。
  boutRejectUncertified(ok) {
    const unsigned = certify(cleanTrial());
    unsigned.certified = false;
    ok.throws(() => certifiedBeat(start(), [a('thrust'), a('recover')], unsigned), /未签发/);
    return { rejected: true };
  },

  // 签发后正常结算：有效刺击给命中方一分，灯窗报告标必入。
  boutCertifiedScore(ok) {
    const state = certifiedBeat(start(), [a('thrust'), a('recover')], cert());
    ok.deepEqual(state.score, [1, 0]);
    ok.equal(state.phase, 'reset');
    const entries = state.last.window.lights.map(l => l.entry);
    ok.ok(entries.includes('must'));
    return { score: state.score, entries, reason: state.last.reason };
  },

  // 延迟多解但所有解释的计分与停表一致 -> 正常结算。
  boutAmbiguousConsistent(ok) {
    const state = certifiedBeat(start(), [a('thrust'), a('recover')], ambiguous());
    ok.deepEqual(state.score, [1, 0]);
    ok.equal(state.last.settledWith.explanationCount, 3);
    return { score: state.score, explanations: state.last.settledWith.explanationCount };
  },

  // 分歧冻结：板 0 延迟 0/40 两解，双方同拍刺击时我方灯相对对方首灯落入/落出锁窗，裁决分歧。
  // 我方抢刺命中时刻 0.38（脉冲 38 或 78）；对手直刺时刻 0.46（板2 延迟 7 -> 脉冲 53）。
  boutFreezeOnDisagree(ok) {
    const split = splitCertification();
    ok.equal(split.certified, true);
    ok.ok(split.classification.delays[0].includes(0));
    ok.ok(split.classification.delays[0].includes(60));
    const before = start();
    const frozen = certifiedBeat(before, [a('counter'), a('counter')], split);
    ok.equal(frozen.phase, 'frozen');
    ok.deepEqual(frozen.score, [0, 0]);
    const winners = frozen.frozen.outcomes.map(o => o.winner);
    ok.ok(new Set(winners).size > 1);
    // 冻结后拒收新招，原招保留。
    ok.throws(() => certifiedBeat(frozen, [a('counter'), a('counter')], split), /冻结/);
    ok.equal(frozen.frozen.intents[0].kind, 'counter');
    return {
      phase: frozen.phase,
      outcomes: frozen.frozen.outcomes.map(o => ({ winner: o.winner, halt: o.halt })),
    };
  },

  // 补证通过后解冻，原拍只结算一次（双灯无优先时无人得分也是合法结算）。
  boutResolveFrozen(ok) {
    const split = splitCertification();
    const frozen = certifiedBeat(start(), [a('counter'), a('counter')], split);
    ok.equal(frozen.phase, 'frozen');
    const reissued = cert();
    const resolved = resolveFrozen(frozen, null, reissued);
    ok.notEqual(resolved.phase, 'frozen');
    ok.equal(resolved.phase, 'reset');
    ok.deepEqual(resolved.score, [0, 0]);
    ok.equal(resolved.resolvedTick, frozen.frozen.tick);
    // 再次解冻无待判拍，报错。
    ok.throws(() => resolveFrozen(resolved, null, reissued), /无待判拍/);
    return { phase: resolved.phase, score: resolved.score, tick: resolved.tick };
  },

  // 灯归原拍：迟到的灯不补入后拍（窗口报告保留脉冲时刻与可能入窗标记）。
  boutLightOwnership(ok) {
    const certification = cert();
    const contacts = [{ side: 0, valid: true, time: 0.46 }];
    const report = lightWindowReport(certification, contacts);
    const light0 = report.lights[0];
    ok.equal(light0.lit, true);
    // 单解释下延迟 5 刻度，脉冲 51，首灯即自身，必入窗。
    ok.equal(light0.entry, 'must');
    ok.deepEqual(light0.pulseTicks, [51]);
    return { light: light0.light, entry: light0.entry, pulses: light0.pulseTicks };
  },

  // 录像复现待判：冻结录像重放停在同一冻结态，且冻结后不接受后续招。
  boutReplayPending(ok) {
    const split = splitCertification();
    const bout = createCertifiedBout(
      { ticks: 36, goal: 5, seed: 31 }, split, { position: [6, 8] });
    playBeat(bout, { kind: 'counter', line: 'high' }, { kind: 'counter', line: 'high' });
    ok.equal(bout.state.phase, 'frozen');
    ok.throws(() => playBeat(bout, { kind: 'thrust', line: 'high' }, { kind: 'recover', line: 'high' }), /冻结/);
    const document = JSON.parse(JSON.stringify({
      version: 2,
      config: bout.state.config,
      openingCertification: bout.openingCertification,
      initialState: { position: [6, 8] },
      moves: bout.moves,
    }));
    const replayed = replayCertified(document);
    ok.equal(replayed.state.phase, 'frozen');
    ok.equal(replayed.state.frozen.tick, 1);
    ok.deepEqual(replayed.state.frozen.outcomes.map(o => o.winner), bout.state.frozen.outcomes.map(o => o.winner));
    return { phase: replayed.state.phase, journal: bout.journal };
  },

  // 补证结算后本 bout 原拍只结算一次；开剑版重放仍复现待判（已结算需凭当时补证签发另行重演）。
  boutReplaySettled(ok) {
    const split = splitCertification();
    const bout = createCertifiedBout(
      { ticks: 36, goal: 5, seed: 31 }, split, { position: [6, 8] });
    playBeat(bout, { kind: 'counter', line: 'high' }, { kind: 'counter', line: 'high' });
    const reissued = cert();
    settlePending(bout, reissued);
    ok.notEqual(bout.state.phase, 'frozen');
    ok.equal(bout.journal[0].status, 'settled');
    ok.equal(bout.journal[0].certificationId, reissued.id);
    // 开剑版证据仍歧义，重放复现待判态。
    const document = JSON.parse(JSON.stringify({
      version: 2,
      config: bout.state.config,
      openingCertification: bout.openingCertification,
      initialState: { position: [6, 8] },
      moves: bout.moves,
    }));
    const replayed = replayCertified(document);
    ok.equal(replayed.state.phase, 'frozen');
    ok.equal(replayed.journal[0].status, 'pending');
    return { settledPhase: bout.state.phase, replayPhase: replayed.state.phase };
  },

  // 凭当时补证签发可对已结算拍单独重演，结论与结算一致且只结算一次。
  boutReplayWithReissued(ok) {
    const split = splitCertification();
    const bout = createCertifiedBout(
      { ticks: 36, goal: 5, seed: 31 }, split, { position: [6, 8] });
    playBeat(bout, { kind: 'counter', line: 'high' }, { kind: 'counter', line: 'high' });
    const reissued = cert();
    settlePending(bout, reissued);
    const frozen = certifiedBeat(
      { ...initial(bout.state.config), position: [6, 8] },
      [bout.moves[0].left, bout.moves[0].right],
      split);
    // 用补证签发重演同一拍，结论须与已结算一致。
    const resolved = resolveFrozen(frozen, null, reissued);
    ok.equal(resolved.phase, bout.state.phase);
    ok.deepEqual(resolved.score, bout.state.score);
    return { phase: resolved.phase, score: resolved.score };
  },
};
