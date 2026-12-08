// 两份接力赛制的可观测等价性检查。
// 共同输入 = 当时在场两人各自给出一个动作意图；两场对该拍：
//   - 都拒绝：不推进任何一场（题目规定，跳过）；
//   - 受理分歧：一场受理、另一场拒绝 → 找到分歧；
//   - 都受理：比较正式队分与终局结果，不同即分歧；否则同步推进。
// BFS 保证返回拍数最少的分歧录像；联合状态全部穷尽仍无分歧则判定等价。
import { initialRelay, buildIntentTable, structuralSignature } from './config.js';
import { stepRelay } from './round.js';

const PHASE_CODE = { live: 0, reset: 1, finished: 2 };

// 紧凑状态指纹（避免热路径上的 JSON 序列化开销）。
// 队员 id 仅为命名，按题目「单纯名单不同不算分歧」不直接入指纹；
// 改为按侧记录每个队员槽位的体力序列（顺序与各队名单一致），
// 因此「重复登场接回离场体力、下场不恢复」的语义仍被完整刻画。
export function fingerprint(state) {
  const cfg = state.config;
  const p0 = cfg.teams[0].map(id => state.pool[`0:${id}`]).join(',');
  const p1 = cfg.teams[1].map(id => state.pool[`1:${id}`]).join(',');
  return [
    state.legIndex, state.legTick, state.tick,
    state.score[0], state.score[1],
    state.position[0], state.position[1],
    state.riposteUntil[0] ?? '', state.riposteUntil[1] ?? '',
    state.threats[0] ?? '', state.threats[1] ?? '',
    PHASE_CODE[state.phase], p0, '|', p1,
  ].join('|');
}

function describeTick(result) {
  if (!result.accepted) return { accepted: false, reason: result.reason };
  const s = result.state;
  return {
    accepted: true,
    leg: s.legIndex + 1,
    legTick: s.legTick,
    fencers: s.last ? s.last.fencers : s.fencers,
    intents: s.last ? s.last.intents : null,
    reason: s.last ? s.last.reason : null,
    endReason: s.last ? s.last.endReason : null,
    score: s.score,
    phase: s.phase,
    victor: s.victor,
  };
}

export function checkEquivalence(configA, configB, options = {}) {
  const maxTicks = options.maxTicks ?? Math.max(
    ...configA.legs.map(l => l.ticks),
    ...configB.legs.map(l => l.ticks),
  ) * 9 + 1;
  const maxStates = options.maxStates ?? 5_000_000;
  const maxEdges = options.maxEdges ?? 30_000_000;

  // 同构快速证明：机械结构完全相同、仅队员命名不同 ⇒ 可观测行为必然一致。
  if (structuralSignature(configA) === structuralSignature(configB)) {
    return {
      equivalent: true,
      kind: 'isomorphic',
      details: '两份赛制机械结构同构（动作集合、逐棒上限/时限、按名单序号的对阵与体力槽位均一致），仅队员命名不同；按规则名单差异不计分歧，全部共同输入行为等价',
      ticks: 0,
      exploredStates: 0,
      exploredEdges: 0,
      maxDepth: 0,
    };
  }

  // 预生成意图表：意图对象在整个搜索中复用，热路径零解析、零新对象。
  // membership 位标记：1=在 A 集合，2=在 B 集合。
  const table = buildIntentTable(configA, configB);

  const startA = initialRelay(configA);
  const startB = initialRelay(configB);
  // 联合状态只记录运行时字段；配置（含队员命名）差异本身不计入状态，
  // 只有反映到受理、队分或终局上的差异才算分歧。
  const visited = new Set([`${fingerprint(startA)}||${fingerprint(startB)}`]);
  const queue = [{ a: startA, b: startB, moves: [] }];
  let exploredStates = 1;
  let exploredEdges = 0;
  let maxDepth = 0;

  const witness = (moves, kind, details, lastPair, lastResults) => {
    // 探索阶段为省 GC 未保留 last；分歧录像走完整重演以呈现判灯原因等细节。
    const fullTrace = buildTrace(configA, configB, moves);
    const fullLast = fullTrace[fullTrace.length - 1];
    return {
      equivalent: false,
      kind,
      details,
      ticks: moves.length,
      record: {
        version: 2,
        note: '共同双人输入录像：同一份 moves 分别在两份赛制重演',
        configs: { A: configA, B: configB },
        moves: moves.map(pair => ({ left: pair[0], right: pair[1] })),
      },
      trace: fullTrace,
      lastInput: { left: lastPair[0], right: lastPair[1] },
      lastOutcome: { A: fullLast.A, B: fullLast.B },
      exploredStates,
      exploredEdges,
    };
  }

  const budgetExceeded = () => ({
    equivalent: null,
    kind: 'inconclusive',
    details: `搜索预算用尽（联合状态 ${exploredStates}、候选边 ${exploredEdges}），已探索部分未发现分歧，但未穷尽全部状态空间，不能给出等价结论`,
    ticks: 0,
    exploredStates,
    exploredEdges,
    maxDepth,
  });

  while (queue.length) {
    const node = queue.shift();
    if (node.moves.length >= maxTicks) continue;
    maxDepth = Math.max(maxDepth, node.moves.length);

    for (const [left, right] of table.pairs) {
      const allowedA = (left.membership & 1) && (right.membership & 1);
      const allowedB = (left.membership & 2) && (right.membership & 2);
      // 两场集合都不含的输入恒被双方拒绝，按题意不推进任何一场。
      if (!allowedA && !allowedB) continue;
      exploredEdges++;
      if (exploredStates > maxStates || exploredEdges > maxEdges) return budgetExceeded();
      const cleanPair = [left.intent, right.intent];
      const ra = allowedA
        ? stepRelay(node.a, cleanPair, true, false)
        : { accepted: false, reason: '动作不在赛制A集合内' };
      const rb = allowedB
        ? stepRelay(node.b, cleanPair, true, false)
        : { accepted: false, reason: '动作不在赛制B集合内' };

      // 受理分歧（含一场已终局拒入、另一场仍受理）。录像保留造成分歧的本拍输入。
      if (ra.accepted !== rb.accepted) {
        const acceptedSide = ra.accepted ? 'A' : 'B';
        return witness([...node.moves, cleanPair], 'acceptance',
          `同一拍输入仅赛制${acceptedSide}受理，另一场拒绝`, cleanPair, { a: ra, b: rb });
      }

      // 两场都受理：比较正式队分与终局结果。
      const sa = ra.state;
      const sb = rb.state;
      if (sa.score[0] !== sb.score[0] || sa.score[1] !== sb.score[1]) {
        return witness([...node.moves, cleanPair], 'score',
          '同一拍受理后正式队分出现区别', cleanPair, { a: ra, b: rb });
      }
      if (sa.phase === 'finished' || sb.phase === 'finished') {
        if (sa.phase !== sb.phase || sa.victor !== sb.victor) {
          return witness([...node.moves, cleanPair], 'finish',
            '终局状态或胜负结果出现区别', cleanPair, { a: ra, b: rb });
        }
      }

      // 两场都已完赛且结果一致：后续任何输入都被双方拒绝，无新状态可探索。
      if (sa.phase === 'finished' && sb.phase === 'finished') continue;

      const jointKey = `${fingerprint(sa)}||${fingerprint(sb)}`;
      if (!visited.has(jointKey)) {
        visited.add(jointKey);
        exploredStates++;
        queue.push({ a: sa, b: sb, moves: [...node.moves, cleanPair] });
      }
    }
  }

  return {
    equivalent: true,
    kind: 'exhaustive-equivalent',
    details: '已穷尽全部可达联合状态：动作受理、正式队分与终局结果均一致',
    ticks: 0,
    exploredStates,
    exploredEdges,
    maxDepth,
  };
}

// 逐拍重演一份共同录像，输出两场各自的完整轨迹，便于教练核对。
export function buildTrace(configA, configB, moves) {
  let a = initialRelay(configA);
  let b = initialRelay(configB);
  const rows = [];
  moves.forEach((pair, index) => {
    const ra = stepRelay(a, pair);
    const rb = stepRelay(b, pair);
    if (ra.accepted) a = ra.state;
    if (rb.accepted) b = rb.state;
    rows.push({
      tick: index + 1,
      input: { left: pair[0], right: pair[1] },
      A: describeTick(ra),
      B: describeTick(rb),
    });
  });
  return rows;
}
