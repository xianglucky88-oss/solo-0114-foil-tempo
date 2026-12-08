import { element, field } from '../common/dom.js';
import { PISTE } from '../../src/match/rules.js';
export function drawPiste(state) {
  const positions = state.last?.position.every(x => x >= 0 && x <= PISTE) ? state.last.position : state.position;
  const nodes = positions.map((point, side) => {
    const token = element('span', side === 0 ? '我' : '对', { class: `fencer ${side === 0 ? 'self' : 'rival'}` });
    token.style.left = `${point / PISTE * 100}%`;
    const direction = state.facing?.[side] === -1 ? '朝左（新端方向）' : '朝右';
    token.title = `剑道位置 ${point}，${side === 0 ? '我方' : '对手'}${direction}`;
    return token;
  });
  field('piste').replaceChildren(...nodes);
  const orientation = state.facing ? `我方${state.facing[0] === -1 ? '在右端、朝左' : '在左端、朝右'}；对手相反` : '';
  field('verdict').textContent = state.last?.reason ?? '准备交锋';
  if (orientation) field('verdict').title = orientation;
}
