import { drawTable } from '../common/table.js';
import { field } from '../common/dom.js';
import { action } from '../../src/match/actions.js';
import { TOUCH } from '../../src/match/rules.js';
const moveText = i => `${action(i.kind).text} · ${i.line === 'high' ? '高' : '低'}`;
const lamp = value => value ? TOUCH[value.valid ? 'valid' : 'off'] : '—';
const lampText = lights => lights.map(lamp).join(' / ');
const scoreAt = (steps, tick, fallback) => steps.find(step => step.tick === tick)?.score ?? fallback;
export function drawRecord(steps, state = null) {
  const exchangeEntries = [...steps].reverse().map(step => ({
    order: 1,
    tick: step.tick,
    className: '',
    cells: [step.tick,
      ...step.intents.map(moveText), lampText(step.lights), step.reason, step.score.join('∶')],
  }));
  const breakEntries = [];
  for (const decision of state?.breakDecisions ?? []) {
    breakEntries.push({
      order: 0,
      tick: decision.tick,
      className: 'break-event',
      cells: [decision.tick, `第 ${decision.index + 1} 次休息`, '双方换端', '—',
        '停拍已按原方向裁决；继续时只换端一次，旧威胁与还击权清除',
        scoreAt(steps, decision.tick, state.score)?.join('∶')],
    });
  }
  if (state?.activeBreak) {
    const active = state.activeBreak;
    breakEntries.push({
      order: 0,
      tick: active.tick,
      className: 'break-event',
      cells: [active.tick, `第 ${active.index + 1} 次休息`, '休息中', '—',
        '休息期间出招不推进比赛；点击“继续交锋”完成换端',
        scoreAt(steps, active.tick, state.score)?.join('∶')],
    });
  }
  const rows = [...breakEntries, ...exchangeEntries]
    .sort((a, b) => b.tick - a.tick || a.order - b.order)
    .map(entry => ({ cells: entry.cells, className: entry.className }));
  drawTable(field('log'), ['拍', '我方', '对手', '灯', '裁决', '比分'], rows);
}
