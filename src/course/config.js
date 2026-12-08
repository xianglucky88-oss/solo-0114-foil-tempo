import { ACTIONS } from '../match/actions.js';

// 本课可选门槛的候选网格。
// distance：允许的交锋距离（拍末间距，单位与 rules.PISTE/动作 reach 同尺）。
// beats：连续观望拍数门槛 K。
// 实际选型只允许在这两张网格中取值；网格可由校对材料随附的 limits.grid 覆盖。
export const DISTANCE_GRID = Object.freeze([2.2, 2.4, 2.6, 2.8, 3.0, 3.2, 3.4, 3.6, 4.0]);
export const BEATS_GRID = Object.freeze([2, 3, 4, 5, 6]);

export const LINE_ORDER = Object.freeze(['high', 'low']);
// 确定性的动作次序：并列选招与并列门槛排序都按此顺序，禁止随机并列决胜。
export const KIND_ORDER = Object.freeze(Object.keys(ACTIONS));

// 合限默认值。真实课程若随材料给出 limits.json，以材料为准；
// 在缺少材料的合成自检中使用这套严格门限。
export const DEFAULT_LIMITS = Object.freeze({
  maxFalseStopEvents: 0,   // 负录像上出现的误停表事件总数上限
  maxMissedLabels: 0,      // 正标签中未复现第一次消极停表的数量上限
  maxTimingErrorTicks: 0,  // 早晚偏差 |预测拍 - 允许拍| 的上限（拍）
  maxSideErrors: 0,        // 停表拍号命中但责任选手不符的数量上限
});

export function invalid(message) {
  throw new Error(`主动交锋课配置无效：${message}`);
}

export function normalizeRestrictions(raw) {
  if (raw === null || raw === undefined) return null; // 未限制时照旧
  if (typeof raw !== 'object') invalid('restrictions 须为对象或 null');
  const kinds = Array.isArray(raw.kinds) ? [...new Set(raw.kinds)] : [...KIND_ORDER];
  for (const kind of kinds) {
    if (!Object.hasOwn(ACTIONS, kind)) invalid(`限制了不可识别动作 ${kind}`);
  }
  const lines = Array.isArray(raw.lines) ? [...new Set(raw.lines)] : [...LINE_ORDER];
  if (!lines.length || lines.some(line => !LINE_ORDER.includes(line))) invalid('剑线只可取 high/low');
  // 教练可限制招式与剑线，但必须留整备（recover）。
  if (!kinds.includes('recover')) kinds.push('recover');
  return Object.freeze({ kinds: Object.freeze(kinds), lines: Object.freeze(lines) });
}

export function normalizeCourseConfig(raw = {}) {
  if (raw === null || typeof raw !== 'object') invalid('课程配置须为对象');
  const distance = raw.distance ?? 3.0;
  const beats = raw.beats ?? 3;
  if (!Number.isFinite(distance) || distance < 0 || distance > 14) invalid('交锋距离须在 0 至 14 之间');
  if (!Number.isInteger(beats) || beats < 1 || beats > 20) invalid('连续观望拍数须为 1 至 20 的整数');
  const restrictions = normalizeRestrictions(raw.restrictions ?? null);
  return Object.freeze({
    distance,
    beats,
    restrictions,
    sparring: raw.sparring ?? 'minimax-v1',
  });
}

// 某一方在当前状态下“可受理”的全部意图：动作可识别、剑线合法、体力负担得起。
// restrictions 为教练对学员的限制；陪练默认不受招式限制（null），但体力等引擎受理条件不变。
export function admissibleIntents(state, side, restrictions = null) {
  const allowedKinds = restrictions?.kinds ?? KIND_ORDER;
  const allowedLines = restrictions?.lines ?? LINE_ORDER;
  const out = [];
  for (const kind of KIND_ORDER) {
    if (!allowedKinds.includes(kind)) continue;
    const spec = ACTIONS[kind];
    if (state.energy[side] < spec.cost) continue; // energyAfter 会抛“体力不足”，这里先行剔除
    for (const line of LINE_ORDER) {
      if (!allowedLines.includes(line)) continue;
      out.push(Object.freeze({ kind, line }));
    }
  }
  if (!out.length) {
    // 整备永远在限制集合内且 cost 0；若体力槽异常仍无动作，交给上层按终局/异常处理。
    out.push(Object.freeze({ kind: 'recover', line: allowedLines[0] ?? 'high' }));
  }
  return out;
}

// 确定性总序比较：先动作固定次序，再剑线 high 先于 low。
export function compareIntent(a, b) {
  const k = KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
  if (k !== 0) return k;
  return LINE_ORDER.indexOf(a.line) - LINE_ORDER.indexOf(b.line);
}

export function minByOrder(items, keyOf) {
  let best = null;
  for (const item of items) {
    const candidate = keyOf(item);
    if (best === null || candidate.value < best.value ||
      (candidate.value === best.value && compareIntent(candidate.move, best.move) < 0)) {
      best = { item, ...candidate };
    }
  }
  return best;
}
