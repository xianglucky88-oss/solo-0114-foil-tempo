import { CENTER, MAX_ENERGY } from './rules.js';
import { options } from './options.js';
import { createCoinRuntime } from './coin.js';

export function initial(raw) {
  const config = options(raw);
  const coinSpec = raw?.coin ?? (raw?.mode === 'coin' || raw?.coinMode || raw?.mode === '夺币' || raw?.['关卡'] === '夺币关' ? raw : null);
  const coin = coinSpec ? createCoinRuntime(coinSpec === true ? {} : coinSpec) : null;
  if (coin) config.coin = coin.config;
  return { config, tick: 0, score: [0, 0], position: [...CENTER], energy: [MAX_ENERGY, MAX_ENERGY],
    stances: ['open', 'open'], riposteUntil: [null, null], threats: [null, null], phase: 'live',
    coin, last: null };
}
