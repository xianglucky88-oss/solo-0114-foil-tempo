import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initial } from '../src/match/initial.js';
import { round } from '../src/match/round.js';
import { initialRelay } from './config.js';
import { relayRound, stepRelay } from './round.js';
import { checkEquivalence } from './equivalence.js';
import { replayRelay, replayAny } from './replay.js';
import { showBout } from '../src/demo/scenarios.js';

const KINDS = ['advance', 'retreat', 'thrust', 'lunge', 'counter', 'parry', 'riposte', 'recover'];
const pick = n => {
  const a = KINDS[n % KINDS.length];
  const b = KINDS[(n * 7 + 3) % KINDS.length];
  return [{ kind: a, line: n % 2 ? 'high' : 'low' }, { kind: b, line: n % 3 ? 'low' : 'high' }];
};

// 1) 单棒接力赛与基础引擎在同样输入下机械结果完全一致（换棒/计分之外不引入分歧）。
{
  const single = {
    teams: { 0: ['A'], 1: ['B'] },
    actions: { 0: KINDS, 1: KINDS },
    legs: Array.from({ length: 9 }, (_, i) => ({ pair: ['A', 'B'], cap: i + 7, ticks: 36 })),
  };
  let base = initial({ seed: 1, ticks: 36, goal: 15 });
  let relay = initialRelay(single);
  for (let i = 0; i < 36; i++) {
    const pair = pick(i);
    let base2 = null;
    const baseThrew = (() => { try { base2 = round(base, pair); return false; } catch { return true; } })();
    const relayThrew = (() => { try { relayRound(relay, pair); return false; } catch { return true; } })();
    assert.equal(baseThrew, relayThrew, `第${i + 1}拍受理结果不一致`);
    if (baseThrew) continue;
    base = base2;
    relay = relayRound(relay, pair);
    assert.deepEqual(relay.position, base.position);
    assert.deepEqual(relay.score, base.score);
    assert.deepEqual(relay.riposteUntil, base.riposteUntil);
    assert.deepEqual(relay.threats, base.threats);
    assert.deepEqual(relay.pool, { '0:A': base.energy[0], '1:B': base.energy[1] });
    assert.equal(relay.last.reason, base.last.reason);
    // 基础引擎到 goal 即完赛；接力到达首棒 cap 仅换棒（同一对队员、开剑位复位）。
    if (base.phase !== 'finished') {
      assert.equal(relay.phase, base.phase);
    } else {
      assert.equal(relay.legIndex, 1);
      assert.deepEqual(relay.position, [5, 9]);
      break;
    }
  }
  console.log('ok 1 单棒接力与基础引擎机械一致');
}

// 2) 换棒：达到上限后开剑位复位、清空剑权/还击、个人体力随人走且下场不恢复。
{
  const cfg = {
    teams: { 0: ['A0', 'A1'], 1: ['B0', 'B1'] },
    actions: { 0: ['lunge', 'recover', 'thrust', 'parry', 'retreat', 'advance'], 1: ['recover'] },
    legs: [
      { pair: ['A0', 'B0'], cap: 1, ticks: 20 },
      { pair: ['A1', 'B1'], cap: 2, ticks: 20 },
    ].concat(Array.from({ length: 7 }, (_, i) => ({ pair: ['A0', 'B0'], cap: i + 3, ticks: 20 }))),
  };
  let s = initialRelay(cfg);
  // 弓步刺：初始距离 4，lunge 移动 2 → 距离 2，reach 2.4 命中；B 整备无防守 → 单灯有效。
  s = relayRound(s, [{ kind: 'lunge', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.deepEqual(s.score, [1, 0]);
  assert.equal(s.legIndex, 1, '应换到第二棒');
  assert.deepEqual(s.position, [5, 9], '开剑位复位');
  assert.deepEqual(s.riposteUntil, [null, null]);
  assert.deepEqual(s.threats, [null, null]);
  assert.deepEqual(s.fencers, ['A1', 'B1']);
  assert.equal(s.pool['0:A0'], 4, 'A0 用掉 2 点体力');
  assert.equal(s.pool['1:B0'], 6, '整备回补封顶 6');
  // 第二棒 A1 满体力。
  assert.equal(s.pool['0:A1'], 6);
  // A0 下场期间不恢复：重新安排 A0 登场的棒次核对槽位不变（这里直接检查槽位冻结）。
  assert.equal(s.pool['0:A0'], 4);
  console.log('ok 2 换棒复位与体力随人走');
}

// 3) 动作集合外输入被拒绝且不推进；双方都拒绝不推进任何一场。
{
  const cfg = {
    teams: { 0: ['A0'], 1: ['B0'] },
    actions: { 0: ['thrust'], 1: ['recover'] },
    legs: Array.from({ length: 9 }, (_, i) => ({ pair: ['A0', 'B0'], cap: i + 1, ticks: 40 })),
  };
  let s = initialRelay(cfg);
  const r = stepRelay(s, [{ kind: 'lunge', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.equal(r.accepted, false);
  assert.match(r.reason, /不在本场核对集合内/);
  assert.equal(r.state, s, '拒绝时返回原状态');
  const r2 = stepRelay(s, [{ kind: 'thrust', line: 'high' }, { kind: 'thrust', line: 'high' }]);
  assert.equal(r2.accepted, false);
  assert.match(r2.reason, /不在本场核对集合内/);
  console.log('ok 3 动作集合拒绝且不推进');
}

// 4) 末棒和局：分数相同 victor 为 null；时限用完也停局。
{
  const cfg = {
    teams: { 0: ['A0'], 1: ['B0'] },
    actions: { 0: ['recover'], 1: ['recover'] },
    legs: Array.from({ length: 9 }, (_, i) => ({ pair: ['A0', 'B0'], cap: i + 100, ticks: 1 })),
  };
  let s = initialRelay(cfg);
  for (let i = 0; i < 9; i++) s = relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.equal(s.phase, 'finished');
  assert.equal(s.last.victor, null);
  assert.deepEqual(s.score, [0, 0]);
  assert.throws(() => relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]), /结束/);
  console.log('ok 4 末棒和局与终局拒入');
}

// 5) 赛制对照。
// 5a 大夹具仅名单不同且结构同构：快速证明，零状态展开。
const iso = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/equiv-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/equiv-b.json'))),
);
assert.equal(iso.equivalent, true, '仅名单不同应判定等价');
assert.equal(iso.kind, 'isomorphic');
assert.equal(iso.exploredStates, 0);
console.log('ok 5a 结构同构快速证明（仅命名不同）');

// 5a' 小夹具完整穷尽：无攻击动作、无分歧，验证 BFS 能穷尽并给等价结论。
const exhaustive = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/mini-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/mini-b.json'))),
);
assert.equal(exhaustive.equivalent, true);
assert.equal(exhaustive.kind, 'exhaustive-equivalent');
assert.ok(exhaustive.exploredStates > 0);
console.log(`ok 5a' 完整穷尽等价（访问 ${exhaustive.exploredStates} 联合状态，最深 ${exhaustive.maxDepth} 拍）`);

const actionDiv = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/actions-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/actions-b.json'))),
);
assert.equal(actionDiv.equivalent, false);
assert.equal(actionDiv.kind, 'acceptance');
assert.equal(actionDiv.ticks, 1, '动作集合差异首拍即可区分');
console.log(`ok 5b 动作集合分歧（${actionDiv.ticks} 拍）：`, JSON.stringify(actionDiv.lastInput));

const capDiv = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/cap-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/cap-b.json'))),
);
assert.equal(capDiv.equivalent, false);
console.log(`ok 5c 队分上限分歧（${capDiv.kind}，${capDiv.ticks} 拍）`);

// 5d 预算保护：极小预算下返回 inconclusive 而非错误结论。
const bounded = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/cap-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/cap-b.json'))),
  { maxStates: 5, maxEdges: 5 },
);
assert.equal(bounded.equivalent, null);
assert.equal(bounded.kind, 'inconclusive');
console.log('ok 5d 预算用尽返回无法定论');

// 5e 末棒时限不同：同一拍都受理，但一场已完赛另一场未完赛（终局分歧）。
const finishDiv = checkEquivalence(
  JSON.parse(JSON.stringify(requireJson('../fixtures/finish-a.json'))),
  JSON.parse(JSON.stringify(requireJson('../fixtures/finish-b.json'))),
);
assert.equal(finishDiv.equivalent, false);
assert.equal(finishDiv.kind, 'finish');
assert.notEqual(finishDiv.lastOutcome.A.phase, finishDiv.lastOutcome.B.phase);
console.log(`ok 5e 末棒时限终局分歧（${finishDiv.ticks} 拍）`);

// 5f 正式队分分歧（两场均受理）：仅首棒 cap 不同，换棒拍点不同导致同拍队分不同。
{
  const mk = firstCap => ({
    teams: { 0: ['L'], 1: ['R'] },
    actions: { 0: ['advance', 'thrust', 'recover'], 1: ['advance', 'thrust', 'recover'] },
    legs: [
      { pair: ['L', 'R'], cap: firstCap, ticks: 4 },
      ...Array.from({ length: 8 }, (_, i) => ({ pair: ['L', 'R'], cap: firstCap + i + 1, ticks: 4 })),
    ],
  });
  const scoreDiv = checkEquivalence(mk(1), mk(2), { maxStates: 300000 });
  assert.equal(scoreDiv.equivalent, false);
  assert.equal(scoreDiv.kind, 'score');
  assert.notDeepEqual(scoreDiv.lastOutcome.A.score, scoreDiv.lastOutcome.B.score);
  assert.equal(scoreDiv.lastOutcome.A.accepted, true);
  assert.equal(scoreDiv.lastOutcome.B.accepted, true);
  console.log(`ok 5f 正式队分分歧（${scoreDiv.ticks} 拍）：A ${scoreDiv.lastOutcome.A.score} vs B ${scoreDiv.lastOutcome.B.score}`);
}

// 6) 产出的分歧录像可分别在两份赛制重演：受理方走完，拒绝方停在最后一拍之前。
{
  const replayA = replayRelay(capDiv.record, 'A');
  const replayB = replayRelay(capDiv.record, 'B');
  const acceptedCount = [replayA, replayB].filter(r => r.rejected.length === 0).length;
  const rejectedCount = [replayA, replayB].filter(r => r.rejected.length === 1).length;
  assert.equal(acceptedCount, 1, '恰有一场受理全部输入');
  assert.equal(rejectedCount, 1, '另一场在最后一拍拒绝');
  const trace = capDiv.trace[capDiv.trace.length - 1];
  assert.notEqual(trace.A.accepted, trace.B.accepted);
  // 动作集合分歧录像同理，且分歧就在首拍。
  const ar = replayRelay(actionDiv.record, 'A');
  const br = replayRelay(actionDiv.record, 'B');
  assert.equal(ar.steps.length, 1);
  assert.equal(br.steps.length, 0);
  assert.equal(br.rejected[0].tick, 1);
  console.log('ok 6 分歧录像重演保留最后一次输入，拒绝方按规停局');
}

// 7) 旧单场录像继续按原规则读取。
{
  const legacy = replayAny(showBout);
  assert.equal(legacy.record.version, 1);
  assert.equal(legacy.steps.length, 6);
  const again = replayAny(JSON.parse(JSON.stringify(legacy.record)));
  assert.deepEqual(again.state.score, legacy.state.score);
  console.log('ok 7 旧 v1 录像按原规则读取');
}

// 8) 时限用完即换棒（未达 cap），最后一拍完整裁决；末棒时限用完按队分决胜。
{
  const cfg = {
    teams: { 0: ['A0', 'A1'], 1: ['B0', 'B1'] },
    actions: { 0: ['recover'], 1: ['recover'] },
    legs: [
      { pair: ['A0', 'B0'], cap: 20, ticks: 2 },
      ...Array.from({ length: 8 }, (_, i) => ({ pair: ['A1', 'B1'], cap: i + 21, ticks: 2 })),
    ],
  };
  let s = initialRelay(cfg);
  s = relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]);
  s = relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.equal(s.legIndex, 1, '时限用完换棒');
  assert.equal(s.last.endReason, '本棒时限用完，换棒');
  assert.deepEqual(s.position, [5, 9]);
  // 跑完余下 8 棒（每棒 2 拍，还需 16 拍），末棒 0:0 和局。
  for (let i = 0; i < 16; i++) {
    s = relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]);
  }
  assert.equal(s.tick, 18);
  assert.equal(s.phase, 'finished');
  assert.equal(s.victor, null);
  assert.equal(s.last.endReason, '末棒时限用完');
  console.log('ok 8 时限换棒与末棒时限决胜');
}

// 9) 同一队员重复登场：离场期间体力冻结，再上场接回离场值。
{
  const cfg = {
    teams: { 0: ['A0', 'A1'], 1: ['B0'] },
    actions: { 0: ['lunge', 'recover', 'advance'], 1: ['recover'] },
    legs: [
      { pair: ['A0', 'B0'], cap: 1, ticks: 20 },
      { pair: ['A1', 'B0'], cap: 2, ticks: 20 },
      { pair: ['A0', 'B0'], cap: 3, ticks: 20 },
      ...Array.from({ length: 6 }, (_, i) => ({ pair: ['A1', 'B0'], cap: i + 4, ticks: 20 })),
    ],
  };
  let s = initialRelay(cfg);
  s = relayRound(s, [{ kind: 'lunge', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.deepEqual(s.score, [1, 0]);
  assert.equal(s.pool['0:A0'], 4, 'A0 离场时体力 4');
  // 第二棒 A1 整备，不影响 A0 的槽位。
  s = relayRound(s, [{ kind: 'recover', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.equal(s.pool['0:A0'], 4, 'A0 下场期间不恢复');
  s = relayRound(s, [{ kind: 'lunge', line: 'high' }, { kind: 'recover', line: 'high' }]);
  assert.equal(s.legIndex, 2);
  assert.deepEqual(s.fencers, ['A0', 'B0'], 'A0 重复登场');
  assert.equal(s.pool['0:A0'], 4, '再上场接回离场体力');
  console.log('ok 9 重复登场体力冻结与接回');
}

// 10) cap 递增校验与非法配置拒绝。
{
  const base = {
    teams: { 0: ['A0'], 1: ['B0'] },
    actions: { 0: ['recover'], 1: ['recover'] },
    legs: Array.from({ length: 9 }, (_, i) => ({ pair: ['A0', 'B0'], cap: i + 1, ticks: 2 })),
  };
  assert.throws(() => initialRelay({ ...base, legs: base.legs.map((l, i) => ({ ...l, cap: i === 3 ? 2 : l.cap })) }), /递增/);
  assert.throws(() => initialRelay({ ...base, actions: { 0: ['nope'], 1: ['recover'] } }), /动作不可识别/);
  assert.throws(() => initialRelay({ ...base, teams: { 0: ['X'], 1: ['B0'] } }), /不在名单内/);
  console.log('ok 10 非法赛制配置拒绝');
}

function requireJson(relative) {
  return JSON.parse(readFileSync(new URL(relative, import.meta.url), 'utf8'));
}
console.log('全部自检通过');
