import { sample } from './rng.js';
import { activeCards } from '../card/state.js';
import { actionCost } from '../card/effects.js';

// 陪练须按当下真正的可用体力规则选招：先按既有策略给候选，
// 支出超出当前体力时依次退到可负担动作，整备支出恒为零，保证出招始终可受理。
export function opponent(state) {
  const n = sample(state.config.seed, state.tick);
  const line = n < 0.5 ? 'high' : 'low';
  const distance = state.position[1] - state.position[0];
  let kind;
  if (!state.energy[1]) kind = 'recover';
  else if (state.riposteUntil[1] !== null && distance <= 3.4) kind = 'riposte';
  else if (distance > 3.5) kind = n < 0.18 ? 'recover' : 'advance';
  else if (state.energy[1] >= 2 && n >= 0.75) kind = 'lunge';
  else if (n >= 0.44) kind = 'thrust';
  else if (n >= 0.16) kind = 'parry';
  else kind = 'retreat';

  const cards = activeCards(state).filter(card => card.side === 1);
  const affordable = candidate => actionCost(cards, candidate) <= state.energy[1];
  if (!affordable(kind)) {
    const fallback = ['retreat', 'parry', 'advance', 'recover'].find(affordable);
    kind = fallback ?? 'recover';
  }
  return { kind, line };
}
