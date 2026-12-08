// 同版试验记录与解释（接线 + 每板固定延迟）。
// 记录可同触/错时多块触板；只记录各灯在指定闭时段内是否亮过；未观测处未知；同灯可多次脉冲。
import { PLATES, LIGHTS, plateId, lightId, DMAX_TICKS } from './model.js';

// 规范记录：
// { id, presses: [{plate, at}], windows: [{light, from, to, lit: true|false}] }
// lit 仅在有观测时给出；缺省视为未观测（未知）。
export function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('试验记录无效');
  const presses = (raw.presses ?? []).map(p => ({ plate: plateId(p.plate), at: toTick(p.at) }));
  const seenPress = new Set();
  for (const p of presses) {
    if (p.at < 0) throw new Error('触板时刻须非负');
    if (seenPress.has(p.plate)) throw new Error('同记录内一块触板只登记一次触发');
    seenPress.add(p.plate);
  }
  const windows = (raw.windows ?? []).map(w => {
    const from = toTick(w.from);
    const to = toTick(w.to);
    if (to < from) throw new Error('闭时段起点不得晚于终点');
    return { light: lightId(w.light), from, to, lit: w.lit === undefined ? null : Boolean(w.lit) };
  });
  return { id: raw.id ?? null, presses, windows };
}

export function normalizeTrial(rawRecords) {
  if (!Array.isArray(rawRecords) || rawRecords.length === 0) throw new Error('同版试验至少一条记录');
  return rawRecords.map(normalizeRecord);
}

// 非负百分之一拍刻度；输入数字按拍换算，整数直接视为刻度。
function toTick(value) {
  if (Number.isInteger(value)) {
    if (value < 0) throw new Error('刻度须非负');
    return value;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return Math.round(value * 100);
  throw new Error('时刻须为非负数字');
}

// 规范解释：edges 为 [plate, light] 边数组；delays[plate] 为该板固定延迟刻度。
export function normalizeExplanation(raw) {
  const adjacency = PLATES.map(() => []);
  for (const edge of raw.edges ?? []) {
    const plate = plateId(edge[0]);
    const light = lightId(edge[1]);
    if (!adjacency[plate].includes(light)) adjacency[plate].push(light);
  }
  const delays = PLATES.map((_, plate) => {
    const d = raw.delays?.[plate];
    if (!Number.isInteger(d) || d < 0 || d > DMAX_TICKS) throw new Error('延迟须为 0..DMAX 的整数刻度');
    return d;
  });
  return { adjacency: adjacency.map(row => row.sort((a, b) => a - b)), delays };
}

// 某板触发在某灯上产生的脉冲时刻（无接线则无脉冲）。
export function pulseTimes(explanation, plate, pressAt) {
  return explanation.adjacency[plate].map(light => ({ light, at: pressAt + explanation.delays[plate] }));
}

// 预测某灯在闭时段 [from,to] 内是否亮过（窗末计入）。同灯多次脉冲取并集。
export function lightLitInWindow(explanation, record, light, from, to) {
  for (const press of record.presses) {
    for (const pulse of pulseTimes(explanation, press.plate, press.at)) {
      if (pulse.light === light && pulse.at >= from && pulse.at <= to) return true;
    }
  }
  return false;
}

// 一条解释须与记录中所有已观测窗口一致；未观测窗口不约束。
export function explainsRecord(explanation, record) {
  for (const w of record.windows) {
    if (w.lit === null) continue;
    if (lightLitInWindow(explanation, record, w.light, w.from, w.to) !== w.lit) return false;
  }
  return true;
}

export function explainsAll(explanation, records) {
  return records.every(record => explainsRecord(explanation, record));
}

// 单板单触记录（独立验收用）。
export function singlePressOf(record, plate) {
  const id = plateId(plate);
  return record.presses.length === 1 && record.presses[0].plate === id;
}

export function observedLights(record) {
  return new Set(record.windows.filter(w => w.lit !== null).map(w => w.light));
}

export { LIGHTS };
