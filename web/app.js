import { field, element } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { readJSON } from './common/import.js';
import { download } from './common/download.js';
import { ACTIONS } from '../src/match/actions.js';
import { advance } from '../src/training/advance.js';
import { replay } from '../src/training/transcript.js';
import { showBout } from '../src/demo/scenarios.js';
import { drawPiste } from './view/piste.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawRecord } from './view/record.js';
import { mountCertifiedDemo } from './cert-app.js';

const fresh = () => ({ version: 1, config: { seed: 73, ticks: 36, goal: 5 }, moves: [] });
let bout;
const buttons = Object.fromEntries(Object.entries(ACTIONS).map(([kind, spec]) => {
  const button = element('button', spec.text, { type: 'button', class: kind === 'thrust' ? 'primary' : '' });
  button.addEventListener('click', handle(() => {
    const state = advance(bout.state, { kind, line: field('line').value });
    bout.state = state;
    bout.record.moves.push(state.last.intents[0]);
    bout.steps.push(state.last);
    render('已裁决本拍');
  }));
  field('actions').append(button);
  return [kind, button];
}));
function apply(record, message) {
  bout = replay(record);
  render(message);
}
function render(message) {
  const { state, steps } = bout;
  for (const [kind, button] of Object.entries(buttons))
    button.disabled = state.phase === 'finished' || state.energy[0] < ACTIONS[kind].cost;
  drawPiste(state);
  drawScoreboard(state);
  drawRecord(steps);
  showNotice(message);
}
field('new').onclick = () => apply(fresh(), '新局已开场');
field('demo').onclick = () => apply(showBout, '已载入演示录像');
field('upload').onchange = handle(async () => { const file = await readJSON(field('upload')); if (file) apply(file, '已导入录像'); });
field('save').onclick = () => download('foil-bout.json', JSON.stringify(bout.record, null, 2), 'application/json');
apply(fresh(), '选一个动作开始');
mountCertifiedDemo();
