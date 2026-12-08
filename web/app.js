import { field, element } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { readJSON } from './common/import.js';
import { download } from './common/download.js';
import { ACTIONS } from '../src/match/actions.js';
import { advance, resolveIntermission } from '../src/training/advance.js';
import { replay } from '../src/training/transcript.js';
import { showBout } from '../src/demo/scenarios.js';
import { actionCost } from '../src/card/effects.js';
import { activeCards } from '../src/card/state.js';
import { drawPiste } from './view/piste.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawRecord } from './view/record.js';
import { drawCards } from './view/cards.js';

const fresh = () => ({ version: 1, config: { seed: 73, ticks: 36, goal: 5 }, moves: [] });
let bout;
const buttons = Object.fromEntries(Object.entries(ACTIONS).map(([kind, spec]) => {
  const button = element('button', spec.text, { type: 'button', class: kind === 'thrust' ? 'primary' : '' });
  button.addEventListener('click', handle(() => {
    const state = advance(bout.state, { kind, line: field('line').value });
    bout.state = state;
    bout.record.moves.push(state.last.intents[0]);
    bout.steps.push(state.last);
    if (state.phase === 'intermission') render('得分停表：请在候选卡中确认一张');
    else render('已裁决本拍');
  }));
  field('actions').append(button);
  return [kind, button];
}));

// 局间候选卡按钮（事件委托）：我方确认后陪练自动确认，两张齐全一起入场。
field('cards').addEventListener('click', handle(event => {
  const button = event.target.closest('button.card');
  if (!button || bout.state.phase !== 'intermission') return;
  const side = Number(button.dataset.side);
  const cardId = Number(button.dataset.card);
  if (side !== 0) return;
  bout.state = resolveIntermission(bout.state, cardId);
  bout.record.confirmations = bout.record.confirmations ?? [];
  bout.record.confirmations.push(cardId);
  render('两张确认齐全，效果卡已入场');
}));

function apply(record, message) {
  bout = replay(record);
  render(message);
}
function render(message) {
  const { state, steps } = bout;
  const selfCards = activeCards(state).filter(card => card.side === 0);
  for (const [kind, button] of Object.entries(buttons))
    button.disabled = state.phase !== 'live' || state.energy[0] < actionCost(selfCards, kind);
  drawPiste(state);
  drawScoreboard(state);
  drawRecord(steps);
  drawCards(state);
  showNotice(message);
}
field('new').onclick = () => apply(fresh(), '新局已开场');
field('demo').onclick = () => apply(showBout, '已载入演示录像');
field('upload').onchange = handle(async () => { const file = await readJSON(field('upload')); if (file) apply(file, '已导入录像'); });
field('save').onclick = () => download('foil-bout.json', JSON.stringify(bout.record, null, 2), 'application/json');
apply(fresh(), '选一个动作开始');
