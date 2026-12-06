import { action } from '../match/actions.js';
export function timing(kind, carried) {
  const move = action(kind);
  if (!move.attack) return { hit: null, threat: null };
  return { hit: move.tempo, threat: carried ? 0 : kind === 'counter' ? 0.30 : kind === 'lunge' ? 0.19 : 0.12 };
}
