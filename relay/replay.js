// 录像重放：
// - version 1：旧单场录像，继续按原规则（training/transcript.js 的 replay）读取。
// - version 2：九棒接力双人录像，moves 为成对的双人输入 [{left, right}]。
import { initialRelay } from './config.js';
import { stepRelay } from './round.js';
import { replay as replayLegacy } from '../src/training/transcript.js';

// side：录像内嵌两份赛制（检查器产出）时选择 'A' 或 'B'；普通录像可省略。
export function replayRelay(document, side = null) {
  if (document?.version !== 2) throw new Error('接力录像须为 version 2');
  if (!Array.isArray(document.moves) || document.moves.length > 1800)
    throw new Error('录像回合表无效');
  let config = document.config;
  if (!config && document.configs) {
    if (!['A', 'B'].includes(side)) throw new Error('该录像含两份赛制，须指定 side=A 或 B');
    config = document.configs[side];
  }
  let state = initialRelay(config);
  const steps = [];
  const moves = [];
  const rejected = [];
  for (const [index, pair] of document.moves.entries()) {
    if (!pair || !('left' in pair) || !('right' in pair))
      throw new Error('每拍须为成对双人输入 {left, right}');
    // 分歧录像的最后一拍按题意可能被本场拒绝：拒绝即停止，不推进状态。
    const result = stepRelay(state, [pair.left, pair.right]);
    if (!result.accepted) {
      rejected.push({ tick: index + 1, reason: result.reason, input: pair });
      break;
    }
    state = result.state;
    moves.push({ left: state.last.intents[0], right: state.last.intents[1] });
    steps.push(state.last);
  }
  return {
    state,
    steps,
    rejected,
    record: { version: 2, config, moves },
  };
}

export function replayAny(document, side = null) {
  if (document?.version === 2) return replayRelay(document, side);
  return replayLegacy(document);
}
