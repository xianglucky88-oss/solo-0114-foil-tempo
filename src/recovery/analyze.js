import { cloneState } from './state.js';
import { validateBundle } from './evidence.js';
import { solve } from './solver.js';

function uniqueBy(items, keyOf) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = keyOf(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const boundaryKey = state => JSON.stringify([state.tick, state.score, state.clockStopped]);
const terminalKey = state => JSON.stringify([state.tick, state.score, state.phase]);

export function analyze(rawBundle, options = {}) {
  const bundle = validateBundle(rawBundle);
  const { worlds, truncated, contradiction } = solve(bundle, options);
  if (contradiction) return { kind: 'contradiction', reason: contradiction, bundle, worlds };

  const terminal = worlds.terminal;
  const continuation = worlds.continuation;
  if (truncated) return { kind: 'truncated', reason: '可行经过过多，已触发行进上限', bundle, worlds };
  if (terminal.length === 0 && continuation.length === 0)
    return { kind: 'contradiction', reason: '全无解：见证相互矛盾或越过首次终局', bundle, worlds };

  const terminalEnds = uniqueBy(terminal.map(item => item.endState), terminalKey);
  if (terminal.length && continuation.length)
    return {
      kind: 'conflict',
      reason: '终局与继续并存：同一份证据既可能已首次终局，也可能仍可复赛，待补证冲突',
      bundle,
      worlds,
    };
  if (terminal.length) {
    if (terminalEnds.length > 1)
      return { kind: 'conflict', reason: '续场状态分歧：多个首次终局的拍号或比分不一致', bundle, worlds };
    return { kind: 'terminal', terminal: terminalEnds[0], bundle, worlds };
  }

  // 全部为可继续经过：复赛拍界比分与停表状态必须一致。
  const boundaries = uniqueBy(continuation.map(item => item.endState), boundaryKey);
  if (boundaries.length > 1)
    return { kind: 'conflict', reason: '复赛拍界比分或停表状态分歧，禁止续场，待补证冲突', bundle, worlds };

  const boundary = cloneState(boundaries[0]);
  if (!bundle.resume)
    return { kind: 'needs_resume', reason: '证据允许复赛，但尚未提交复赛确认的站位与余力', boundary, bundle, worlds };

  const resume = bundle.resume;
  if (resume.tick !== boundary.tick
    || resume.score[0] !== boundary.score[0] || resume.score[1] !== boundary.score[1]
    || resume.clockStopped !== boundary.clockStopped)
    return { kind: 'conflict', reason: '复赛确认与所有可行经过的拍界/比分/停表状态不一致', bundle, worlds };
  if (resume.seed !== boundary.seed)
    return { kind: 'conflict', reason: '复赛种子与原种子不一致，禁止沿原种子续打', bundle, worlds };
  if (resume.energy.some((value, side) => value > boundary.energy[side]))
    return { kind: 'conflict', reason: '确认余力超过可行经过可保留的余力', bundle, worlds };

  return { kind: 'resumable', boundary, resume, bundle, worlds };
}
