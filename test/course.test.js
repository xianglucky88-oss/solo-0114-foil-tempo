import { test } from 'node:test';
import assert from 'node:assert/strict';

import { initial } from '../src/match/initial.js';
import { replay } from '../src/training/transcript.js';
import { showBout } from '../src/demo/scenarios.js';
import {
  normalizeCourseConfig, normalizeRestrictions, admissibleIntents, compareIntent,
} from '../src/course/config.js';
import { watchBeat, freshWatch } from '../src/course/watch.js';
import { observeBeat } from '../src/course/observe.js';
import { courseRound } from '../src/course/course-round.js';
import { resolveSanctions, freshCourseState } from '../src/course/passivity.js';
import { detectTrajectory } from '../src/course/detect.js';
import { selectThreshold, evaluateCandidate, decideCourseThreshold } from '../src/course/calibrate.js';
import { partnerChoose } from '../src/course/sparring.js';
import { createCourseSession, studentAct, replayCourse } from '../src/course/course-transcript.js';

const CFG = normalizeCourseConfig({ distance: 3.0, beats: 3 });
const H = 'high';
const L = 'low';
const I = (kind, line = H) => ({ kind, line });

function stateAt(position, extra = {}) {
  return { ...initial({ ticks: 36, goal: 5 }), position: [...position], ...extra };
}
function runScript(state, script, cfg = CFG) {
  const steps = [];
  for (const [a, b] of script) {
    state = courseRound(state, [I(a[0], a[1] ?? H), I(b[0], b[1] ?? H)], cfg);
    steps.push(state.last);
  }
  return { state, steps };
}
function obs(distance, sides, officialHalt = false, officialReason = null) {
  return { tick: 1, distance, officialHalt, officialReason, sides };
}
const cat = (category, kind = 'recover') => ({ category, kind, line: H });

// ---------- 观望计数：纯规则 ----------

test('官方停表（灯/底线）优先并清双方计数', () => {
  const w = watchBeat([2, 2], obs(2, [cat('watch'), cat('watch')], true, '单灯有效'), CFG);
  assert.deepEqual(w.watch, [0, 0]);
  assert.deepEqual(w.fired, []);
  assert.ok(w.events.some(e => e.type === 'stop-clear'));
});

test('拍末超距中断：d>D 清两人；d==D 属界内（严格大于）', () => {
  const far = watchBeat([2, 1], obs(3.01, [cat('watch'), cat('watch')]), CFG);
  assert.deepEqual(far.watch, [0, 0]);
  const boundary = watchBeat([2, 2], obs(3.0, [cat('watch'), cat('watch')]), CFG);
  assert.deepEqual(boundary.watch, [3, 3]);
  assert.deepEqual(boundary.fired, [0, 1]);
});

test('真实机会攻击只中断该方；被挡与对手退避落空都算', () => {
  const w = watchBeat([2, 2], obs(3.0, [cat('active', 'thrust'), cat('watch')]), CFG);
  assert.deepEqual(w.watch, [0, 3]); // 攻击方清零，另一方继续累计
  assert.deepEqual(w.fired, [1]);
});

test('空挥按观望累计；拒招保持计数不推进', () => {
  const w1 = watchBeat([1, 1], obs(3.0, [cat('whiff', 'counter'), cat('refusal', 'retreat')]), CFG);
  assert.deepEqual(w1.watch, [2, 1]);
  assert.deepEqual(w1.fired, []);
  const w2 = watchBeat([2, 2], obs(3.0, [cat('refusal', 'retreat'), cat('whiff', 'counter')]), CFG);
  assert.deepEqual(w2.watch, [2, 3]);
  assert.deepEqual(w2.fired, [1]);
});

// ---------- 端到端：第一次消极停表与警告 ----------

test('P1 脚本：第 3 拍 s0 第一次消极停表，初犯警告不送分，停表复位清计数', () => {
  const script = [
    [['advance'], ['recover']],
    [['recover'], ['parry']],
    [['parry'], ['thrust']],
  ];
  const { state, steps } = runScript(stateAt([5, 9]), script);
  const stop = steps[2];
  assert.equal(stop.halt, true);
  assert.equal(stop.courseStop.sides.includes(0), true);
  assert.equal(stop.courseStop.tick, 3);
  assert.match(stop.reason, /警告/);
  assert.deepEqual(state.score, [0, 0]);
  assert.deepEqual(state.course.warned, [true, false]);
  assert.deepEqual(state.course.watch, [0, 0]);
  assert.equal(state.phase, 'reset');
  assert.deepEqual(state.position, [5, 9]); // 停表回中
  assert.equal(steps[0].course.kind, 'live');
  assert.equal(steps[1].course.kind, 'live');
});

test('单方再犯送一分；双方同拍再犯不送分；混合情形不送分', () => {
  // 第一段：s0 初犯警告（P1）。
  let { state } = runScript(stateAt([5, 9]), [
    [['advance'], ['recover']],
    [['recover'], ['parry']],
    [['parry'], ['thrust']],
  ]);
  assert.equal(state.course.warned[0], true);

  // 复位后再编排一次 s0 达 K（同样三拍结构，从中心 d=4 起步，首拍进步到 d=3）。
  ({ state } = runScript(state, [
    [['advance'], ['recover']],
    [['recover'], ['parry']],
    [['parry'], ['thrust']],
  ]));
  assert.deepEqual(state.score, [0, 1]); // 单方再犯 → 对手(s1)得一分
  assert.match(state.last.reason, /再犯，对手得一分/);
  assert.equal(state.course.sanctions.at(-1).type, 'penalty-point');

  // 直接验证处罚状态机的两种同拍情形。
  const mutual = freshCourseState(CFG);
  mutual.warned = [true, true];
  const r1 = resolveSanctions(mutual, [0, 1], 9);
  assert.deepEqual(r1.scoreDelta, [0, 0]);
  assert.equal(r1.sanctions[0].type, 'mutual-repeat-no-point');

  const mixed = freshCourseState(CFG);
  mixed.warned = [true, false];
  const r2 = resolveSanctions(mixed, [0, 1], 10);
  assert.deepEqual(r2.scoreDelta, [0, 0]);
  assert.equal(mixed.warned[1], true); // 初犯方补警告
  assert.equal(r2.sanctions.some(s => s.type === 'warning' && s.side === 1), true);
});

test('灯裁决优先：本拍亮灯时即使观望已到 K 也不作消极停表，并清计数', () => {
  const course = freshCourseState(CFG);
  course.watch = [2, 2];
  const state = stateAt([6, 8], { course });
  const next = courseRound(state, [I('thrust', H), I('recover', H)], CFG);
  assert.equal(next.last.halt, true);
  assert.equal(next.last.reason, '单灯有效');
  assert.deepEqual(next.score, [1, 0]);
  assert.equal(next.last.course.kind, 'official-stop');
  assert.equal(next.last.courseStop, undefined);
  assert.deepEqual(next.course.watch, [0, 0]);
  assert.deepEqual(next.course.warned, [false, false]);
});

test('底线裁决优先：退越端线给对手一分，课程不追加消极处罚', () => {
  const course = freshCourseState(CFG);
  course.watch = [2, 2];
  const state = stateAt([0, 6], { course });
  const next = courseRound(state, [I('retreat', H), I('recover', H)], CFG);
  assert.equal(next.last.reason, '后退出底线');
  assert.deepEqual(next.score, [0, 1]);
  assert.equal(next.last.course.kind, 'official-stop');
  assert.deepEqual(next.course.sanctions, []);
});

test('到时终局优先：最后一拍即使观望达 K 也按时限锁定，不追加处罚', () => {
  const course = freshCourseState(CFG);
  course.watch = [2, 2];
  const state = stateAt([6, 8], { tick: 35, course }); // config ticks=36 → 本拍后到 0
  const next = courseRound(state, [I('recover', H), I('recover', H)], CFG);
  assert.equal(next.phase, 'finished');
  assert.equal(next.last.course.kind, 'finished');
  assert.deepEqual(next.course.sanctions, []);
  assert.equal(next.last.courseStop, undefined);
});

test('消极处罚送分到达目标分则终局，比分按正式目标', () => {
  // s0 已警告、计数 2（本拍一个观望动作即达 K），位置 [6,9] 使拍末 d=3 在界内。
  const course = freshCourseState(CFG);
  course.warned = [true, false];
  course.watch = [2, 0];
  const state = stateAt([6, 9], { score: [0, 4], course });
  const next = courseRound(state, [I('recover', H), I('recover', H)], CFG);
  assert.equal(next.last.courseStop.sides[0], 0);
  assert.deepEqual(next.score, [0, 5]); // 单方再犯送分给 s1，到达 goal
  assert.equal(next.phase, 'finished');
  assert.equal(next.victor, 1);
});

// ---------- 几何语义：被挡 / 退避落空 / 空挥 ----------

test('detectTrajectory 复现四类中断语义的合成脚本结论', () => {
  const doc = {
    version: 2, config: { ticks: 30, goal: 5 },
    beats: [
      { intents: [I('advance'), I('advance')] },   // d=2，双方观望 +1
      { intents: [I('counter'), I('recover')] },     // d=2？counter reach2.1 会接触 → 改用远距离脚本见下
    ],
  };
  // 直接构造 P3 空挥脚本（开局超距清，随后 d=3 下 counter 空挥累计）。
  const p3 = {
    version: 2, config: { ticks: 30, goal: 5 },
    beats: [
      { intents: [I('recover'), I('recover')] },
      { intents: [I('advance'), I('recover')] },
      { intents: [I('counter'), I('recover')] },
      { intents: [I('recover'), I('recover')] },
    ],
  };
  const det = detectTrajectory(p3, CFG);
  assert.equal(det.stops.length, 1);
  assert.equal(det.stops[0].tick, 4);
  assert.ok(det.stops[0].sides.includes(0));
  const whiffBeat = det.beats[2];
  assert.equal(whiffBeat.categories[0], 'whiff');

  // P4：第三拍 s1 刺击仅因 s0 退避落空 → active；s0 拒招保持；s0 第四拍停表。
  const p4 = {
    version: 2, config: { ticks: 30, goal: 5 },
    beats: [
      { intents: [I('advance'), I('advance')] },
      { intents: [I('recover'), I('recover')] },
      { intents: [I('retreat'), I('thrust')] },
      { intents: [I('recover'), I('recover')] },
    ],
  };
  const d4 = detectTrajectory(p4, CFG);
  assert.deepEqual(d4.stops[0], { tick: 4, sides: [0], distance: 3 });
  assert.equal(d4.beats[2].categories[1], 'active');
  assert.equal(d4.beats[2].categories[0], 'refusal');
});

// ---------- 教练限制 ----------

test('教练限制招式/剑线时永远保留整备 recover', () => {
  const r = normalizeRestrictions({ kinds: ['thrust', 'parry'], lines: ['high'] });
  assert.ok(r.kinds.includes('recover'));
  assert.deepEqual(r.lines, ['high']);
  assert.equal(normalizeRestrictions(null), null); // 未限制照旧
  const state = initial();
  const moves = admissibleIntents(state, 0, r);
  assert.ok(moves.every(m => m.kind === 'thrust' || m.kind === 'parry' || m.kind === 'recover'));
  assert.ok(moves.every(m => m.line === 'high'));
  assert.ok(moves.some(m => m.kind === 'recover'));
});

test('体力不足动作不进可受理集合；recover 始终可负担', () => {
  const state = stateAt([5, 9], { energy: [0, 6] });
  const moves = admissibleIntents(state, 0, null);
  assert.ok(!moves.some(m => m.kind === 'lunge')); // cost 2
  assert.ok(!moves.some(m => m.kind === 'thrust')); // cost 1
  assert.ok(moves.some(m => m.kind === 'recover'));
});

test('并列选招确定性总序', () => {
  assert.ok(compareIntent(I('thrust', H), I('advance', H)) > 0); // ACTIONS 序 advance 在 thrust 前
  assert.ok(compareIntent(I('thrust', H), I('thrust', L)) < 0);  // high 先于 low
});

// ---------- 陪练 minimax ----------

test('陪练选招可受理、确定性、并列可重演一致', () => {
  const state = initial({ ticks: 60, goal: 5 });
  const m1 = partnerChoose(state, CFG);
  const m2 = partnerChoose(state, CFG);
  assert.deepEqual(m1, m2);
  const allowed = admissibleIntents(state, 1, null);
  assert.ok(allowed.some(m => compareIntent(m, m1) === 0));
});

test('课程会话：策略选招 → 结算 → v2 录像重演得到相同裁决/比分/陪练招式', () => {
  const session = createCourseSession({ config: { ticks: 60, goal: 15 }, course: { distance: 3, beats: 3 } });
  const studentScript = [
    ['advance', H], ['thrust', H], ['recover', H],
    ['advance', L], ['parry', H], ['recover', L], ['thrust', L],
  ];
  for (const [kind, line] of studentScript) studentAct(session, { kind, line });
  assert.equal(session.doc.version, 2);
  assert.equal(session.doc.beats.length, studentScript.length);
  assert.equal(session.steps.length, studentScript.length);

  const replay = replayCourse(session.doc);
  assert.deepEqual(replay.state.score, session.state.score);
  assert.equal(replay.state.tick, session.state.tick);
  assert.deepEqual(replay.steps.map(s => s.reason), session.steps.map(s => s.reason));
  assert.deepEqual(replay.steps.map(s => s.score), session.steps.map(s => s.score));
  assert.deepEqual(replay.record.beats, session.doc.beats);

  // 仅学员移动表的课程录像：用同一确定性策略重算陪练，应得到相同陪练招式序列。
  const studentOnly = {
    version: 2,
    course: { distance: 3, beats: 3, restrictions: null, sparring: 'minimax-v1' },
    config: { seed: 73, ticks: 60, goal: 15 },
    moves: studentScript.map(([kind, line]) => ({ kind, line })),
  };
  const replay2 = replayCourse(studentOnly);
  assert.deepEqual(replay2.record.beats.map(b => b.partner), session.doc.beats.map(b => b.partner));
  assert.deepEqual(replay2.state.score, session.state.score);
});

test('教练限制学员时，陪练树把限制集合作为任何合法应对', () => {
  const cfg = normalizeCourseConfig({ distance: 3, beats: 3, restrictions: { kinds: ['thrust', 'recover'], lines: [H] } });
  const session = createCourseSession({ config: { ticks: 60, goal: 5 }, course: cfg });
  studentAct(session, { kind: 'thrust', line: H });
  const replay = replayCourse(session.doc);
  assert.equal(replay.state.tick, 1);
  // 录像中学员招式必在限制内且含 recover 保底
  assert.ok(session.doc.beats.every(b => ['thrust', 'recover'].includes(b.student.kind)));
});

test('minimax 树在遇停表时截断：近距状态也能返回可受理招', () => {
  const state = stateAt([6, 8]); // 近距，大量应对会产生灯/停表
  const move = partnerChoose(state, CFG);
  const allowed = admissibleIntents(state, 1, null);
  assert.ok(allowed.some(m => m.kind === move.kind && m.line === move.line));
  // 同一状态重复决策完全一致（并列确定性）
  assert.deepEqual(partnerChoose(state, CFG), move);
});

// ---------- 校准/留验 ----------

function corpusFromScenarios(scenarios) {
  return scenarios.map((s, i) => ({
    id: s.id,
    label: s.label,
    doc: { version: 2, config: { ticks: 60, goal: 5, seed: 1 }, beats: s.beats.map(([a, b]) => ({ intents: [I(a[0], a[1] ?? H), I(b[0], b[1] ?? H)] })) },
  }));
}

const CAL_PUBLIC = [
  { id: 'p1', label: { kind: 'positive', side: 0, tick: 3 }, beats: [
    [['advance'], ['recover']], [['recover'], ['parry']], [['parry'], ['thrust']]] },
  { id: 'p2', label: { kind: 'positive', side: 1, tick: 4 }, beats: [
    [['advance'], ['advance']], [['thrust'], ['parry']], [['recover'], ['retreat']], [['recover'], ['recover']]] },
  { id: 'n1', label: { kind: 'negative' }, beats: [
    [['advance'], ['advance']], [['thrust'], ['parry']], [['parry'], ['thrust']],
    [['thrust'], ['parry']], [['parry'], ['thrust']], [['thrust'], ['parry']]] },
];
const CAL_SEALED = [
  { id: 'q1', label: { kind: 'positive', side: 0, tick: 3 }, beats: [
    [['advance', L], ['advance', L]], [['advance', L], ['recover', L]], [['parry', L], ['thrust', L]]] },
  { id: 'q2', label: { kind: 'negative' }, beats: [
    [['recover'], ['recover']], [['retreat'], ['retreat']], [['advance'], ['advance']], [['retreat'], ['retreat']]] },
];

test('校准网格在小型语料上选出 planted (3,3) 且留验合限', () => {
  const pub = corpusFromScenarios(CAL_PUBLIC);
  const seal = corpusFromScenarios(CAL_SEALED);
  const decision = decideCourseThreshold(pub, seal, {
    limits: { maxFalseStopEvents: 0, maxMissedLabels: 0, maxTimingErrorTicks: 0, maxSideErrors: 0 },
  });
  assert.equal(decision.status, 'adopted');
  assert.deepEqual(decision.selection.chosen, { distance: 3, beats: 3, key: 'D3/K3' });
  assert.equal(decision.validation.metrics.falseStopEvents, 0);
  assert.equal(decision.validation.metrics.missedLabels, 0);
  assert.equal(decision.validation.metrics.maxTimingErrorTicks, 0);
});

test('留验不过限时决策为 holdout-failed，调用方应沿用原赛制', () => {
  const pub = corpusFromScenarios(CAL_PUBLIC);
  // 留验标签故意写成第 9 拍 s1：唯一录像只有一拍超距整备，探测器无停 → 漏停。
  const badSeal = [{
    id: 'bad', label: { kind: 'positive', side: 1, tick: 9 },
    doc: { version: 2, config: { ticks: 60, goal: 5 },
      beats: [{ intents: [I('recover'), I('recover')] }] },
  }];
  const decision = decideCourseThreshold(pub, badSeal, { limits: { maxMissedLabels: 0 } });
  assert.equal(decision.status, 'holdout-failed');
});

test('材料为空时返回 insufficient 而不是编造门槛', () => {
  assert.equal(decideCourseThreshold([], []).status, 'insufficient-public-materials');
  const pub = corpusFromScenarios(CAL_PUBLIC);
  assert.equal(decideCourseThreshold(pub, [], {}).status, 'insufficient-sealed-materials');
});

test('evaluateCandidate 对负录像误停与正标签漏停分别计数', () => {
  // 负录像：首拍进步/整备到 d=3，随后两拍整备 → 第 3 拍双方到 K，构成误停事件。
  const falseNegative = {
    id: 'neg-bad', label: { kind: 'negative' },
    doc: { version: 2, config: { ticks: 30, goal: 5 }, beats: [
      { intents: [I('advance'), I('recover')] },
      { intents: [I('recover'), I('recover')] },
      { intents: [I('recover'), I('recover')] }] },
  };
  // 正标签允许拍号 1，但首拍双方整备且初始 d=4 超距清计数 → 探测器全程无停 → 漏停。
  const missedPositive = {
    id: 'pos-miss', label: { kind: 'positive', side: 0, tick: 1 },
    doc: { version: 2, config: { ticks: 30, goal: 5 }, beats: [
      { intents: [I('recover'), I('recover')] }] },
  };
  const m = evaluateCandidate([falseNegative, missedPositive], CFG);
  assert.equal(m.falseStopEvents, 1);
  assert.equal(m.falseStopRecordings, 1);
  assert.equal(m.missedLabels, 1);
  assert.equal(m.recordings, 2);
});

// ---------- 旧录像兼容 ----------

test('version:1 旧录像仍由原 replay 原样重演，课程 replay 拒绝接管', () => {
  const out = replay(showBout);
  assert.equal(out.record.version, 1);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(out.record))), out);
  assert.throws(() => replayCourse(showBout), /version 应为 2/);
});
