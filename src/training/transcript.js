import { initial } from '../match/initial.js';
import { advance, resolveIntermission } from './advance.js';
import { autoPick } from '../card/deck.js';

// 录像在原 moves 之外可携带 confirmations：按局间顺序记录训练者确认的卡编号。
// 缺失时陪练侧与训练者侧均用确定性自动确认，保证同一录像重放出完全相同的结果。
export function replay(document) {
  if (document?.version !== 1 || !Array.isArray(document.moves) || document.moves.length > 180)
    throw new Error('录像版本或回合表无效');
  const confirmations = Array.isArray(document.confirmations) ? document.confirmations : [];
  let state = initial({ ...document.config, workOrder: document.workOrder });
  const steps = [];
  const moves = [];
  const recordedConfirmations = [];
  let dealIndex = 0;
  for (const raw of document.moves) {
    state = advance(state, raw);
    moves.push(state.last.intents[0]);
    steps.push(state.last);
    if (state.phase === 'intermission') {
      const selfId = confirmations[dealIndex] ?? autoPick(state.card.hands[0]);
      state = resolveIntermission(state, selfId);
      recordedConfirmations.push(selfId);
      dealIndex += 1;
    }
  }
  return {
    state,
    steps,
    record: {
      version: 1,
      config: state.config,
      ...(document.workOrder ? { workOrder: state.card.workOrder } : {}),
      moves,
      ...(recordedConfirmations.length ? { confirmations: recordedConfirmations } : {}),
    },
  };
}
