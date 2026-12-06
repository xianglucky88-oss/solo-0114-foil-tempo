import { action } from '../match/actions.js';
import { timing } from './tempo.js';
export function prepareAttacks(state, intents) {
  return intents.map((intent, side) => {
    const carries = state.threats[side] === intent.line && intent.kind === 'thrust';
    const { hit, threat } = timing(intent.kind, carries);
    if (hit === null) return null;
    return { line: intent.line, hit, threat, reach: action(intent.kind).reach, kind: intent.kind };
  });
}
