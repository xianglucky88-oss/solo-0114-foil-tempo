import { field, element } from '../common/dom.js';
import { clock } from '../../src/official/clock.js';
export function drawScoreboard(state) {
  const status = state.phase === 'frozen' ? '冻结待判·拒收新招'
    : state.phase === 'finished' ? state.last.victor === 0 ? '我方胜' : state.last.victor === 1 ? '对手胜' : '平局'
    : `余 ${clock(state.config, state.tick)} 拍`;
  field('scoreboard').replaceChildren(element('strong', `我方 ${state.score[0]} · 体力 ${state.energy[0]}`),
    element('span', status),element('strong', `对手 ${state.score[1]} · 体力 ${state.energy[1]}`));
}
