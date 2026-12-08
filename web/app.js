import { field, element } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { readJSON } from './common/import.js';
import { download } from './common/download.js';
import { ACTIONS } from '../src/match/actions.js';
import { advance } from '../src/training/advance.js';
import { replay } from '../src/training/transcript.js';
import { showBout, coinShowBout } from '../src/demo/scenarios.js';
import { drawPiste } from './view/piste.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawRecord } from './view/record.js';

const classicRecord = () => ({ version: 1, config: { seed: 73, ticks: 36, goal: 5 }, moves: [] });

function coinRecordFromForm() {
  const cells = Number(field('coinCells').value);
  const openRaw = field('coinOpen').value.split(/[,\s、]+/u).filter(Boolean).map(Number);
  const openCells = openRaw.length > 0
    ? openRaw
    : Array.from({ length: cells }, (_, index) => index + 1);
  return {
    version: 2,
    config: {
      seed: 7,
      ticks: Number(field('coinTicks').value),
      goal: 5,
      coin: {
        cells,
        priority: Number(field('coinPriority').value),
        wallets: [Number(field('wallet0').value), Number(field('wallet1').value)],
        target: Number(field('coinTarget').value),
        gates: [{ id: 'mid', at: 7, openCells }],
        coins: [{ id: 'gold', at: 7 }],
      },
    },
    moves: [],
  };
}

const freshRecord = () => field('mode').value === 'coin' ? coinRecordFromForm() : classicRecord();
let bout;
const modeSelect = field('mode');
const coinSettings = field('coinSettings');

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

function syncModeControls() {
  const { state } = bout;
  const isCoin = Boolean(state.coin);
  modeSelect.value = isCoin ? 'coin' : 'classic';
  coinSettings.hidden = !isCoin;
  if (!isCoin) return;
  const coin = state.coin.config;
  field('coinCells').value = coin.cells;
  field('coinOpen').value = coin.gates.map(gate => gate.openCells.join(',')).join(';');
  field('coinTicks').value = state.config.ticks;
  field('wallet0').value = coin.wallets[0];
  field('wallet1').value = coin.wallets[1];
  field('coinTarget').value = coin.target;
  field('coinPriority').value = coin.priority;
}

function apply(record, message) {
  bout = replay(record);
  syncModeControls();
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
modeSelect.addEventListener('change', () => {
  coinSettings.hidden = modeSelect.value !== 'coin';
});
field('new').onclick = handle(() => apply(freshRecord(), modeSelect.value === 'coin' ? '夺币关已开场' : '新局已开场'));
field('demo').onclick = () => apply(showBout, '已载入普通演示录像');
field('coinDemo').onclick = handle(() => apply(coinShowBout, '已载入夺币演示录像'));
field('upload').onchange = handle(async () => { const file = await readJSON(field('upload')); if (file) apply(file, '已导入录像'); });
field('save').onclick = () => download('foil-bout.json', JSON.stringify(bout.record, null, 2), 'application/json');
apply(classicRecord(), '选一个动作开始');
