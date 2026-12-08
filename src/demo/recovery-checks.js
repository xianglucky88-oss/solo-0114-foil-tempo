import assert from 'node:assert/strict';
import {
  analyze,
  openSession,
  signStart,
  submit,
  archiveSession,
  reconsider,
  replayComplete,
  verifyReplay,
  replay,
  solve,
  validateBundle,
} from '../recovery/index.js';

const base = {
  seed: 73,
  ticks: 12,
  goal: 5,
  tick: 4,
  score: [2, 1],
  clockStopped: false,
  positions: [6, 8],
  energy: [4, 4],
  threats: [null, 'high'],
  riposteUntil: [null, 5],
  phase: 'live',
};
const att = (id, kind, low, high, extra = {}) => ({ id, kind, low, high, ...extra });

export const recoveryCases = {
  resumable(ok) {
    const bundle = validateBundle({
      base,
      lastCompleteTick: 4,
      upperTick: 7,
      attestations: [
        att(1, 'unscored', 5, 5),
        att(2, 'scored', 6, 6, { winner: 0 }),
        // 开剑发生在第 6 拍的拍后间隔；签认只给范围即可。
        att(3, 'start', 6, 7),
        att(4, 'unscored', 7, 7),
      ],
      checkpoints: [{ tick: 6, score: [3, 1] }],
      resume: { tick: 7, score: [3, 1], clockStopped: false, positions: [5, 9], energy: [4, 4], seed: 73 },
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'resumable');
    ok.equal(verdict.worlds.continuation.length, 1);
    ok.equal(verdict.boundary.tick, 7);
    ok.equal(verdict.boundary.clockStopped, false);

    const session = openSession(verdict);
    // 该证据在复赛点已经开剑；直接交锋耗拍，旧威胁不延续。
    const first = submit(session, { kind: 'exchange', winner: 1, costs: [0, 0] });
    ok.equal(first.advanced, true);
    ok.equal(session.state.tick, 8);
    ok.deepEqual(session.state.score, [3, 2]);
    ok.deepEqual(session.state.threats, [null, null]);
    return { verdict: verdict.kind, tick: session.state.tick, score: session.state.score };
  },

  stopped_resume(ok) {
    const bundle = validateBundle({
      base: { ...base, tick: 6, score: [3, 1], clockStopped: true, phase: 'reset' },
      lastCompleteTick: 6,
      upperTick: 6,
      attestations: [],
      resume: { tick: 6, score: [3, 1], clockStopped: true, positions: [5, 9], energy: [3, 2], seed: 73 },
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'resumable');
    const session = openSession(verdict);
    ok.throws(() => submit(session, { kind: 'exchange', winner: 0 }), /签前拒招/);
    const signed = signStart(session);
    ok.equal(signed.advanced, false);
    ok.equal(session.state.tick, 6); // 开剑不耗拍
    ok.equal(session.state.clockStopped, false);
    ok.deepEqual(session.state.riposteUntil, [null, null]);
    const repeated = signStart(session); // 重复开剑也不耗拍
    ok.equal(repeated.advanced, false);
    const hit = submit(session, { kind: 'exchange', winner: 0 });
    ok.equal(hit.advanced, true);
    ok.equal(session.state.tick, 7);
    return { tick: session.state.tick, score: session.state.score };
  },

  terminal(ok) {
    const bundle = validateBundle({
      base: { ...base, tick: 9, score: [4, 1], phase: 'live', clockStopped: false },
      lastCompleteTick: 9,
      upperTick: 11,
      attestations: [att(1, 'scored', 10, 11, { winner: 0 })],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'terminal');
    ok.equal(verdict.terminal.tick, 10);
    ok.deepEqual(verdict.terminal.score, [5, 1]);
    ok.equal(verdict.worlds.continuation.length, 0);
    ok.throws(() => openSession(verdict), /resumable/);
    return { tick: verdict.terminal.tick, score: verdict.terminal.score };
  },

  terminal_continue_conflict(ok) {
    const bundle = validateBundle({
      // 上界在时限前：无分经过仍可继续；左方得分则提前达到制胜分而终局。
      base: { ...base, tick: 10, score: [4, 1], phase: 'live', clockStopped: false },
      lastCompleteTick: 10,
      upperTick: 11,
      attestations: [],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'conflict');
    ok.match(verdict.reason, /终局与继续并存/);
    ok.ok(verdict.worlds.terminal.length > 0);
    ok.ok(verdict.worlds.continuation.length > 0);
    return { kind: verdict.kind };
  },

  no_solution(ok) {
    const bundle = validateBundle({
      base: { ...base, tick: 5, phase: 'live', clockStopped: false },
      lastCompleteTick: 5,
      upperTick: 7,
      // 完整区之后没有跑表开剑，却要求停表，且无拍可补开剑后再停。
      attestations: [att(1, 'stop', 5, 5)],
    });
    const result = solve(bundle);
    ok.equal(result.worlds.terminal.length + result.worlds.continuation.length, 0);
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'contradiction');
    ok.match(verdict.reason, /全无解/);
    return { kind: verdict.kind };
  },

  complete_zone(ok) {
    // 最后完整拍是 5；若第 5 拍真有隐藏裁决，其比分必须高于完整状态。
    // 检查点锁死第 5 拍比分后，任何在完整区补拍的经过都应被剪枝。
    const bundle = validateBundle({
      base: { ...base, tick: 4, score: [2, 1], phase: 'live', clockStopped: false },
      lastCompleteTick: 4,
      upperTick: 5,
      attestations: [],
      checkpoints: [{ tick: 5, score: [2, 1] }],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'needs_resume');
    ok.equal(verdict.worlds.continuation.length, 1);
    ok.deepEqual(verdict.boundary.score, [2, 1]);
    return { worlds: verdict.worlds.continuation.length, score: verdict.boundary.score };
  },

  checkpoint_contradiction(ok) {
    const bundle = validateBundle({
      base: { ...base, tick: 4, score: [2, 1], phase: 'live', clockStopped: false },
      lastCompleteTick: 4,
      upperTick: 5,
      attestations: [],
      checkpoints: [{ tick: 4, score: [3, 3] }],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'contradiction');
    ok.match(verdict.reason, /检查点矛盾/);
    return { kind: verdict.kind };
  },

  one_attestation_one_event(ok) {
    // 两条同拍范围的无分签认：一拍只能裁决一次，因此第二条无法落实。
    const bundle = validateBundle({
      base: { ...base, tick: 5, phase: 'live', clockStopped: false },
      lastCompleteTick: 5,
      upperTick: 6,
      attestations: [
        att(1, 'unscored', 6, 6),
        att(2, 'unscored', 6, 6),
      ],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'contradiction');
    return { kind: verdict.kind };
  },

  same_terminal_collapses(ok) {
    // 无论隐藏路径如何，只要在同一拍界以同一比分首次终局，就交同一个终局。
    const bundle = validateBundle({
      base: { ...base, ticks: 20, tick: 9, score: [4, 4], phase: 'live', clockStopped: false },
      lastCompleteTick: 9,
      upperTick: 10,
      attestations: [att(1, 'scored', 10, 10, { winner: 0 })],
    });
    const verdict = analyze(bundle);
    ok.equal(verdict.kind, 'terminal');
    ok.equal(verdict.terminal.tick, 10);
    ok.deepEqual(verdict.terminal.score, [5, 4]);
    return { tick: verdict.terminal.tick, score: verdict.terminal.score };
  },

  boundary_divergence(ok) {
    const bundle = validateBundle({
      base: { ...base, tick: 5, score: [2, 1], phase: 'live', clockStopped: false },
      lastCompleteTick: 5,
      upperTick: 6,
      attestations: [],
    });
    const verdict = analyze(bundle);
    // 隐藏交锋可能无分、左得分或右得分，拍界比分不一致。
    ok.equal(verdict.kind, 'conflict');
    ok.match(verdict.reason, /复赛拍界/);
    return { kind: verdict.kind, worlds: verdict.worlds.continuation.length };
  },

  sealed_archive(ok) {
    const good = validateBundle({
      base: { ...base, tick: 6, score: [3, 1], clockStopped: true, phase: 'reset' },
      lastCompleteTick: 6,
      upperTick: 6,
      attestations: [],
      resume: { tick: 6, score: [3, 1], clockStopped: true, positions: [5, 9], energy: [3, 3], seed: 73 },
    });
    const session = openSession(analyze(good));
    signStart(session);
    // 连续两次取分达到制胜分；得分交锋自动停表，第二次开剑仍须馆员签认。
    submit(session, { kind: 'exchange', winner: 0 });
    assert.throws(() => submit(session, { kind: 'exchange', winner: 0 }), /签前拒招/);
    signStart(session);
    submit(session, { kind: 'exchange', winner: 0 });
    ok.equal(session.state.phase, 'finished');
    assert.throws(() => submit(session, { kind: 'exchange', winner: 1 }), /终局/);

    const archive = archiveSession(session);
    const inspectable = archive.inspect();
    ok.equal(inspectable.closed, true);
    ok.throws(() => submit(session, { kind: 'exchange', winner: 0 }), /封档/);

    const negating = validateBundle({
      base: { ...base, tick: 8, score: [4, 4], phase: 'live', clockStopped: false },
      lastCompleteTick: 8,
      upperTick: 10,
      attestations: [att(9, 'scored', 9, 9, { winner: 0 })],
    });
    const reviewed = reconsider(archive, negating);
    ok.equal(reviewed.verdict.kind, 'terminal');
    ok.equal(reviewed.resumable, false);
    ok.ok(reviewed.oldRecord);
    return { sealed: inspectable.closed, newVerdict: reviewed.verdict.kind };
  },

  replay_consistency(ok) {
    const start = { ...base, tick: 0, score: [0, 0], clockStopped: false, phase: 'live' };
    const prefix = [
      { kind: 'exchange', winner: null },
      { kind: 'stop' },
      { kind: 'start' },
    ];
    const continuation = [
      { kind: 'exchange', winner: 1 },
      { kind: 'start' },
      { kind: 'exchange', winner: null },
      { kind: 'stop' },
      { kind: 'start' },
    ];
    const checked = verifyReplay(start, prefix, continuation);
    ok.equal(checked.consistent, true);

    const complete = {
      version: 1,
      initial: start,
      events: [...prefix, ...continuation, { kind: 'exchange', winner: null }],
    };
    const out = replayComplete(complete);
    ok.equal(out.state.tick, 4);
    ok.deepEqual(out.state.score, [0, 1]);

    // 首次终局后继续提交事件必须被拒绝。
    const ending = replay(start, [
      { kind: 'exchange', winner: 0 }, { kind: 'start' },
      { kind: 'exchange', winner: 0 }, { kind: 'start' },
      { kind: 'exchange', winner: 0 }, { kind: 'start' },
      { kind: 'exchange', winner: 0 }, { kind: 'start' },
      { kind: 'exchange', winner: 0 },
    ]);
    ok.equal(ending.state.phase, 'finished');
    const finishedState = { ...start, tick: 12, phase: 'finished', clockStopped: true };
    assert.throws(
      () => replay(finishedState, [{ kind: 'exchange', winner: 0 }]),
      /终局/,
    );
    return { tick: out.state.tick, score: out.state.score };
  },
};
