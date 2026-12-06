import { drawTable } from '../common/table.js';
import { field } from '../common/dom.js';
import { action } from '../../src/match/actions.js';
import { TOUCH } from '../../src/match/rules.js';
const moveText = i => `${action(i.kind).text} · ${i.line === 'high' ? '高' : '低'}`;
const lamp = value => value ? TOUCH[value.valid ? 'valid' : 'off'] : '—';
export function drawRecord(steps) {
  drawTable(field('log'), ['拍', '我方', '对手', '灯', '裁决', '比分'], [...steps].reverse().map(s => [s.tick,
    ...s.intents.map(moveText), s.lights.map(lamp).join(' / '), s.reason, s.score.join('∶')]));
}
