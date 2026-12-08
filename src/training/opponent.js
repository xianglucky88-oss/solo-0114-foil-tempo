import { sample } from './rng.js';
export function opponent(state) {
  const n = sample(state.config.seed, state.tick);
  const line = n < 0.5 ? 'high' : 'low';
  const distance = Math.abs(state.position[1] - state.position[0]);
  if (!state.energy[1]) return { kind: 'recover', line };
  if (state.riposteUntil[1] !== null && distance <= 3.4) return { kind: 'riposte', line };
  if (distance > 3.5) return { kind: n < 0.18 ? 'recover' : 'advance', line };
  if (state.energy[1] >= 2 && n >= 0.75) return { kind: 'lunge', line };
  if (n >= 0.44) return { kind: 'thrust', line };
  if (n >= 0.16) return { kind: 'parry', line };
  return { kind: 'retreat', line };
}
