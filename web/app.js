import { field, element } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { readJSON } from './common/import.js';
import { download } from './common/download.js';
import { ACTIONS } from '../src/match/actions.js';
import { advance } from '../src/training/advance.js';
import { replay } from '../src/training/transcript.js';
import { showBout } from '../src/demo/scenarios.js';
import { DISTANCE_GRID, BEATS_GRID, normalizeCourseConfig } from '../src/course/config.js';
import { createCourseSession, studentAct, replayCourse } from '../src/course/course-transcript.js';
import { drawPiste } from './view/piste.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawRecord } from './view/record.js';

const fresh = () => ({ version: 1, config: { seed: 73, ticks: 36, goal: 5 }, moves: [] });
let bout;                 // 原赛制模式：{state, steps, record}
let course = null;        // 主动交锋课模式：{state, steps, doc, cfg}
let courseMode = false;

// ---- 课程控制面板初始化（确定性网格，无随机项）----
const distanceSelect = field('course-distance');
for (const d of DISTANCE_GRID) {
  const option = element('option', d.toFixed(1), { value: String(d) });
  if (d === 3.0) option.selected = true;
  distanceSelect.append(option);
}
const beatsSelect = field('course-beats');
for (const k of BEATS_GRID) {
  const option = element('option', String(k), { value: String(k) });
  if (k === 3) option.selected = true;
  beatsSelect.append(option);
}
const kindChecks = {};
for (const [kind, spec] of Object.entries(ACTIONS)) {
  const label = element('label');
  const checkbox = element('input', undefined, { type: 'checkbox' });
  checkbox.checked = kind !== 'recover';
  if (kind === 'recover') { checkbox.checked = true; checkbox.disabled = true; } // 须留整备
  kindChecks[kind] = checkbox;
  label.append(checkbox, document.createTextNode(spec.text));
  field('course-kinds').append(label);
}

function readCourseConfig() {
  const distance = Number(distanceSelect.value);
  const beats = Number(beatsSelect.value);
  const kinds = Object.entries(kindChecks).filter(([, cb]) => cb.checked).map(([kind]) => kind);
  const lines = [];
  if (field('course-line-high').checked) lines.push('high');
  if (field('course-line-low').checked) lines.push('low');
  if (!lines.length) throw new Error('教练限制至少保留一条剑线');
  const unrestricted = kinds.length === Object.keys(ACTIONS).length && lines.length === 2;
  return normalizeCourseConfig({ distance, beats, restrictions: unrestricted ? null : { kinds, lines } });
}

function syncCourseControls(cfg) {
  distanceSelect.value = String(cfg.distance);
  beatsSelect.value = String(cfg.beats);
  for (const [kind, cb] of Object.entries(kindChecks)) cb.checked = cfg.restrictions?.kinds.includes(kind) ?? true;
  field('course-line-high').checked = cfg.restrictions?.lines.includes('high') ?? true;
  field('course-line-low').checked = cfg.restrictions?.lines.includes('low') ?? true;
}

function startCourse(message = '已按当前设置开主动交锋课：消极停表由课程门槛裁决，陪练按确定性 minimax 选招') {
  const cfg = readCourseConfig();
  course = createCourseSession({ config: { seed: 73, ticks: 36, goal: 5 }, course: cfg });
  courseMode = true;
  field('course-mode').checked = true;
  render(message);
}

function stopCourse() {
  courseMode = false;
  course = null;
  field('course-mode').checked = false;
  applyClassic(fresh(), '已回到原赛制（旧规则与旧录像不变）');
}

// ---- 动作按钮：两种模式共用 ----
const buttons = Object.fromEntries(Object.entries(ACTIONS).map(([kind, spec]) => {
  const button = element('button', spec.text, { type: 'button', class: kind === 'thrust' ? 'primary' : '' });
  button.addEventListener('click', handle(() => {
    const line = field('line').value;
    if (courseMode && course) {
      const allowedKinds = course.cfg.restrictions?.kinds;
      const allowedLines = course.cfg.restrictions?.lines;
      if (allowedKinds && !allowedKinds.includes(kind)) throw new Error('教练已限制该招式');
      if (allowedLines && !allowedLines.includes(line)) throw new Error('教练已限制该剑线');
      studentAct(course, { kind, line });
      render('已裁决本拍（主动交锋课）');
    } else {
      const state = advance(bout.state, { kind, line });
      bout.state = state;
      bout.record.moves.push(state.last.intents[0]);
      bout.steps.push(state.last);
      render('已裁决本拍');
    }
  }));
  field('actions').append(button);
  return [kind, button];
}));

function applyClassic(record, message) {
  bout = replay(record);
  render(message);
}

function updateCourseHud() {
  const hud = field('course-hud');
  if (!course) { hud.textContent = '课程未启用：当前为原赛制。'; return; }
  // 新开课程尚未结算第一拍时，state.course 由 courseRound 首次挂接，这里给初始值。
  const c = course.state.course ?? { watch: [0, 0], warned: [false, false], sanctions: [] };
  hud.textContent =
    `门槛 D=${course.cfg.distance} / K=${course.cfg.beats}｜` +
    `观望计数 我 ${c.watch[0]} · 陪练 ${c.watch[1]}｜` +
    `警告 我${c.warned[0] ? '已发' : '无'} · 陪练${c.warned[1] ? '已发' : '无'}｜` +
    `处罚流水 ${c.sanctions.length} 条`;
}

function renderClassicView() {
  const { state, steps } = bout;
  for (const [kind, button] of Object.entries(buttons))
    button.disabled = state.phase === 'finished' || state.energy[0] < ACTIONS[kind].cost;
  field('line').querySelector('option[value="high"]').disabled = false;
  field('line').querySelector('option[value="low"]').disabled = false;
  drawPiste(state);
  drawScoreboard(state);
  drawRecord(steps);
  updateCourseHud();
}

function renderCourseView() {
  const { state, steps, cfg } = course;
  const selectedLine = field('line').value;
  const lineOptions = field('line').querySelectorAll('option');
  for (const option of lineOptions)
    option.disabled = cfg.restrictions && !cfg.restrictions.lines.includes(option.value);
  if (cfg.restrictions && !cfg.restrictions.lines.includes(selectedLine))
    field('line').value = cfg.restrictions.lines[0];
  for (const [kind, button] of Object.entries(buttons)) {
    const restrictedKind = cfg.restrictions && !cfg.restrictions.kinds.includes(kind);
    button.disabled = state.phase === 'finished' || state.energy[0] < ACTIONS[kind].cost || Boolean(restrictedKind);
  }
  drawPiste(state);
  drawScoreboard(state);
  drawRecord(steps);
  updateCourseHud();
}

function render(message) {
  if (courseMode && course) renderCourseView();
  else renderClassicView();
  showNotice(message);
}

// ---- 顶部与记录区控件 ----
field('course-mode').addEventListener('change', handle(() => {
  if (field('course-mode').checked) startCourse();
  else stopCourse();
}));
field('course-restart').addEventListener('click', handle(() => startCourse('已按当前设置重开主动交锋课')));

field('new').onclick = handle(() => {
  if (courseMode && course) startCourse('已重开主动交锋课');
  else applyClassic(fresh(), '新局已开场');
});
field('demo').onclick = () => {
  courseMode = false; course = null; field('course-mode').checked = false;
  applyClassic(showBout, '已载入演示录像（version:1，按原赛制重演）');
};
field('upload').onchange = handle(async () => {
  const file = await readJSON(field('upload'));
  if (!file) return;
  if (file.version === 2) {
    const replayed = replayCourse(file);
    const cfg = normalizeCourseConfig(replayed.record.course);
    course = { state: replayed.state, steps: replayed.steps, doc: replayed.record, cfg };
    courseMode = true;
    field('course-mode').checked = true;
    syncCourseControls(cfg);
    render('已导入主动交锋课录像：裁决、比分与陪练招式按当局规则重演');
  } else {
    courseMode = false; course = null; field('course-mode').checked = false;
    applyClassic(file, '已导入旧版录像（按原赛制重演）');
  }
});
field('save').onclick = () => {
  if (courseMode && course) download('foil-course.json', JSON.stringify(course.doc, null, 2), 'application/json');
  else download('foil-bout.json', JSON.stringify(bout.record, null, 2), 'application/json');
};

applyClassic(fresh(), '选一个动作开始');
