import { hasRiposte } from './riposte.js';
export function priority(state, attacks, blocked) {
  const rank = attacks.map((attack, side) => {
    if (!attack || blocked[side]) return Infinity;
    if (hasRiposte(state.riposteUntil[side], state.tick + 1, attack)) return -1;
    return attack.threat;
  });
  if (rank[0] === rank[1]) return null;
  return rank[0] < rank[1] ? 0 : 1;
}
