import { field, element } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { readJSON } from './common/import.js';
import { download } from './common/download.js';
import { ACTIONS } from '../src/match/actions.js';
import { advance } from '../src/training/advance.js';
import { replay } from '../src/training/transcript.js';
import { showBout, breakBout } from '../src/demo/scenarios.js';
import { beginBreak, resumeBreak, breakStatus } from '../src/match/breaks.js';
import { drawPiste } from './view/piste.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawRecord } from './view/record.js';

const fresh = () => ({ version: 1, config: { seed: 73, ticks: 36, goal: 5 }, moves: [], breaks: [], activeBreak: null });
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

function renderBreakPanel(state) {
  const takeButton = field('take-break');
  const resumeButton = field('resume-break');
  const statusNode = field('break-status');
  const status = breakStatus(state);
  const plan = state.config.breaks;

  takeButton.hidden = state.phase === 'break';
  resumeButton.hidden = state.phase !== 'break';
  takeButton.disabled = state.phase === 'finished' || !status.canTake;
  statusNode.classList.toggle('required', status.required);

  if (!status.enabled) {
    statusNode.textContent = '本局没有换端休息工单；导入含 breaks 工单的录像即可安排。';
    return;
  }

  const endName = side => (state.facing?.[side] === -1 ? '右端' : '左端');
  if (state.phase === 'break' && state.activeBreak) {
    const active = state.activeBreak;
    statusNode.textContent = `第 ${active.index + 1}/${plan.rests.length} 次休息：停于第 ${active.tick} 拍。`
      + '比分与体力随选手保留；点击继续后只换端一次，并从新端开剑位恢复。';
    return;
  }

  if (status.complete) {
    statusNode.textContent = `已完成 ${plan.rests.length} 次换端休息；当前朝向：我方在${endName(0)}，对手在${endName(1)}。`;
    return;
  }

  const allowed = plan.rests[status.index].allowedTicks.join('、');
  const progress = `休息进度 ${state.breakDecisions.length}/${plan.rests.length}；当前第 ${state.tick} 拍；`
    + `第 ${status.index + 1} 次休息允许拍号 ${allowed}`;
  if (status.required) {
    statusNode.textContent = `${progress}。跳过此停点将无法排完，须先休息才能继续交锋。`;
  } else if (status.currentAllowed) {
    statusNode.textContent = `${progress}。当前停点仍可排完余下赛程，可选择休息。`;
  } else {
    statusNode.textContent = `${progress}。当前不是本次休息的停点，可继续交锋。`;
  }
}

function render(message) {
  const { state, steps } = bout;
  const gate = breakStatus(state);
  for (const [kind, button] of Object.entries(buttons))
    button.disabled = state.phase === 'finished' || state.phase === 'break' || gate.required
      || state.energy[0] < ACTIONS[kind].cost;
  drawPiste(state);
  drawScoreboard(state);
  drawRecord(steps, state);
  renderBreakPanel(state);
  showNotice(message);
}

field('new').onclick = () => apply(fresh(), '新局已开场');
field('demo').onclick = () => apply(showBout, '已载入演示录像');
field('demo-break').onclick = () => apply(breakBout, '已载入换端休息示例：第一次休息决定已保留，可从换端后继续');
field('upload').onchange = handle(async () => { const file = await readJSON(field('upload')); if (file) apply(file, '已导入录像'); });
field('save').onclick = () => download('foil-bout.json', JSON.stringify(bout.record, null, 2), 'application/json');

field('take-break').addEventListener('click', handle(() => {
  const next = beginBreak(bout.state);
  bout.state = next;
  bout.record.activeBreak = { ...next.activeBreak };
  render('已进入换端休息；休息期间出招不会推进比赛');
}));
field('resume-break').addEventListener('click', handle(() => {
  const next = resumeBreak(bout.state);
  bout.state = next;
  bout.record.breaks = next.breakDecisions.map(decision => ({ ...decision }));
  bout.record.activeBreak = null;
  render(`已在第 ${next.tick} 拍后换端，从各自新端开剑位恢复交锋`);
}));

apply(fresh(), '选一个动作开始');
