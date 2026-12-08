import { element, field } from '../common/dom.js';

const EFFECT_TEXT = {
  cap: value => `上限 ${value}`,
  recover: value => `恢复 +${value}`,
  cost: value => `支出 +${value}`,
};

function cardLine(card) {
  const [key] = Object.keys(card.effect);
  return `#${card.id} · 效力 ${card.power} · 寿命 ${card.life} · ${EFFECT_TEXT[key](card.effect[key])}`;
}

// 局间展示双方候选与确认；交锋中展示仍在有效期的卡及本拍生效组合。
export function drawCards(state) {
  const host = field('cards');
  host.replaceChildren();
  if (state.phase === 'intermission') {
    host.append(element('h2', '局间确认：双方各选一张，齐全后一起入场'));
    for (const side of [0, 1]) {
      const row = element('div', { class: 'card-row' });
      row.append(element('strong', side === 0 ? '我方候选' : '对手候选'));
      for (const card of state.card.hands[side]) {
        const picked = state.card.picks[side] === card.id;
        const button = element('button', cardLine(card), {
          type: 'button',
          class: picked ? 'card chosen' : 'card',
          'data-side': String(side),
          'data-card': String(card.id),
        });
        row.append(button);
      }
      host.append(row);
    }
    return;
  }
  if (state.card.holding.length === 0) {
    host.append(element('p', '当前没有生效中的效果卡。'));
    return;
  }
  const active = new Set(state.card.active.flat());
  const row = element('div', { class: 'card-row' });
  for (const entry of state.card.holding) {
    const tag = element('span', `${cardLine(entry.card)} · 余 ${entry.life} 拍`, {
      class: active.has(entry.card.id) ? 'card chosen' : 'card suppressed',
    });
    row.append(tag);
  }
  host.append(element('h2', '效果卡（灰签为被冲突压下，仍照常老化）'), row);
}
