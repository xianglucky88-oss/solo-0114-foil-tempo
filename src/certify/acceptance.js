// 独立验收：逐板单触、全灯、全可能时段的窗口必须齐全，且每条成立解释都要通过。
import { PLATES, DMAX_TICKS } from './model.js';
import { singlePressOf, explainsRecord } from './trial.js';

const LIGHT_COUNT = 4;

// 闭时段窗口（整数刻度）是否完整覆盖 [lo, hi]。
function coversAll(windows, lo, hi) {
  const observed = windows
    .filter(w => w.lit !== null)
    .map(w => [Math.max(lo, w.from), Math.min(hi, w.to)])
    .filter(([a, b]) => b >= a)
    .sort((a, b) => a[0] - b[0]);
  let cursor = lo;
  for (const [a, b] of observed) {
    if (a > cursor) return false;
    cursor = Math.max(cursor, b + 1);
    if (cursor > hi) return true;
  }
  return cursor > hi;
}

function windowsOf(record, light) {
  return record.windows.filter(w => w.light === light);
}

// 一条单板单触记录是否对全灯覆盖该板全部可能脉冲时刻 [pressAt, pressAt+DMAX]。
function completeSingleRecord(record, dmax) {
  const press = record.presses[0];
  const lo = press.at;
  const hi = press.at + dmax;
  const missingLights = [];
  for (let light = 0; light < LIGHT_COUNT; light++) {
    if (!coversAll(windowsOf(record, light), lo, hi)) missingLights.push(light);
  }
  return { complete: missingLights.length === 0, missingLights, pressAt: press.at };
}

export function independentAcceptance(records, explanations, dmax = DMAX_TICKS) {
  const perPlate = PLATES.map(plate => {
    const singles = records.filter(r => singlePressOf(r, plate));
    if (singles.length === 0) {
      return { plate, passed: false, reason: '缺少该板的逐板单触记录', recordId: null, missingLights: [0, 1, 2, 3] };
    }
    let complete = null;
    const attempts = [];
    for (const record of singles) {
      const check = completeSingleRecord(record, dmax);
      attempts.push({ recordId: record.id, ...check });
      if (check.complete) { complete = record; break; }
    }
    if (!complete) {
      return { plate, passed: false, reason: '全灯全可能时段窗口不齐全', attempts };
    }
    // 所有解释都必须与每条单触记录一致。
    const failures = [];
    explanations.forEach((explanation, index) => {
      for (const record of singles) {
        if (!explainsRecord(explanation, record)) failures.push({ explanation: index, recordId: record.id });
      }
    });
    if (failures.length) return { plate, passed: false, reason: '解释未通过单触验收', recordId: complete.id, failures };
    return { plate, passed: true, reason: '通过', recordId: complete.id };
  });
  const passed = perPlate.every(p => p.passed);
  return { passed, perPlate };
}
