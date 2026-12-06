import { element, field } from '../common/dom.js';
import { PISTE } from '../../src/match/rules.js';
export function drawPiste(state) {
  const positions = state.last?.position.every(x => x >= 0 && x <= PISTE) ? state.last.position : state.position;
  const nodes = positions.map((point, side) => {
    const token = element('span', side === 0 ? '我' : '对', { class: `fencer ${side === 0 ? 'self' : 'rival'}` });
    token.style.left = `${point / PISTE * 100}%`;
    token.title = `剑道位置 ${point}`;
    return token;
  });
  field('piste').replaceChildren(...nodes);
  field('verdict').textContent = state.last?.reason ?? '准备交锋';
}
