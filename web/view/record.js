import { drawTable } from '../common/table.js';
import { field } from '../common/dom.js';
import { action } from '../../src/match/actions.js';
import { TOUCH } from '../../src/match/rules.js';

const moveText = i => `${action(i.kind).text} · ${i.line === 'high' ? '高' : '低'}`;
const lamp = value => value ? TOUCH[value.valid ? 'valid' : 'off'] : '—';

// 判灯器灯窗：必入窗与可能入窗区分展示。
const windowText = step => {
  if (!step.window) return step.lights.map(lamp).join(' / ');
  return step.window.lights.map((entry, i) => {
    const base = step.lights[i] ? TOUCH[step.lights[i].valid ? 'valid' : 'off'] : '灭';
    if (entry.entry === 'must') return `${base}·必入`;
    if (entry.entry === 'possible') return `${base}·可能入窗`;
    if (entry.entry === 'possible-lit') return `${base}·可能亮`;
    if (entry.entry === 'never-window') return `${base}·窗外`;
    return base;
  }).join(' / ');
};

export function drawRecord(steps) {
  drawTable(field('log'), ['拍', '我方', '对手', '灯窗', '裁决', '比分'], [...steps].reverse().map(s => {
    if (s.outcomes && s.intents) {
      // 冻结待判拍：列出各解释的分歧裁决。
      return [
        `待判 ${s.tick}`,
        moveText(s.intents[0]),
        moveText(s.intents[1]),
        s.outcomes.map(o => `胜${o.winner === null ? '无' : o.winner}`).join(' / '),
        '冻结·拒收新招',
        '—',
      ];
    }
    return [s.tick, ...s.intents.map(moveText), windowText(s), s.reason, s.score.join('∶')];
  }));
}
