import { initial } from '../match/initial.js';
import { advance } from './advance.js';
export function replay(document) {
  if (document?.version !== 1 || !Array.isArray(document.moves) || document.moves.length > 180)
    throw new Error('录像版本或回合表无效');
  let state = initial(document.config);
  const steps = [];
  const moves = [];
  for (const raw of document.moves) {
    state = advance(state, raw);
    moves.push(state.last.intents[0]);
    steps.push(state.last);
  }
  return { state, steps, record: { version: 1, config: state.config, moves } };
}
