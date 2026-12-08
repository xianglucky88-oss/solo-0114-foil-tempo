import { drawTable } from '../common/table.js';
import { field } from '../common/dom.js';
import { action } from '../../src/match/actions.js';
import { TOUCH } from '../../src/match/rules.js';
const moveText = i => `${action(i.kind).text} · ${i.line === 'high' ? '高' : '低'}`;
const lamp = value => value ? TOUCH[value.valid ? 'valid' : 'off'] : '—';
function coinText(coin) {
  if (!coin) return '—';
  const events = [];
  for (const pickup of coin.pickups) {
    events.push(`拾${pickup.side === 0 ? '我' : '对'}·${pickup.cell}格`);
  }
  for (const crossing of coin.crossings) {
    events.push(`门${crossing.side === 0 ? '我' : '对'}·${crossing.cell}格`);
  }
  events.push(`累计${coin.collected[0]}∶${coin.collected[1]}`);
  return events.join(' ');
}
export function drawRecord(steps) {
  drawTable(field('log'), ['拍', '我方', '对手', '灯', '裁决', '灯分', '夺币 / 门'], [...steps].reverse().map(s => [s.tick,
    ...s.intents.map(moveText), s.lights.map(lamp).join(' / '), s.reason, s.score.join('∶'), coinText(s.coin)]));
}
