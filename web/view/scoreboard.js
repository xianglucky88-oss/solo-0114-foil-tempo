import { field, element } from '../common/dom.js';
import { clock } from '../../src/official/clock.js';
export function drawScoreboard(state) {
  const status = state.phase === 'finished' ? state.last.victor === 0 ? '我方胜' : state.last.victor === 1 ? '对手胜' : '平局'
    : `余 ${clock(state.config, state.tick)} 拍`;
  const statusNode = element('span', status);
  if (state.coin) {
    const coin = state.coin;
    const priority = state.last?.coin?.priority ?? coin.config.priority;
    statusNode.append(element('small',
      `夺币 ${coin.collected[0]}∶${coin.collected[1]} · 目标 ${coin.config.target} · 钱包 ${coin.wallets[0]}∶${coin.wallets[1]} · 本拍优先权 ${priority === 0 ? '我方' : '对手'}`));
  }
  field('scoreboard').replaceChildren(
    element('strong', `我方灯分 ${state.score[0]} · 体力 ${state.energy[0]}`),
    statusNode,
    element('strong', `对手灯分 ${state.score[1]} · 体力 ${state.energy[1]}`)
  );
}
