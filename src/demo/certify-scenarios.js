// 判灯器核验与待判/结算的随仓场景。时间一律用百分之一拍整数刻度。
import { DMAX_TICKS } from '../certify/model.js';

// 生成逐板单触、全灯、全可能时段的独立验收记录：只在唯一期望灯、唯一期望时刻亮。
function acceptanceRecords(delays) {
  return delays.map((delay, plate) => {
    const pressAt = 10;
    const pulseAt = pressAt + delay;
    const windows = [];
    for (let light = 0; light < 4; light++) {
      if (light === plate) {
        if (pulseAt > pressAt) windows.push({ light, from: pressAt, to: pulseAt - 1, lit: false });
        windows.push({ light, from: pulseAt, to: pulseAt, lit: true });
        if (pulseAt < pressAt + DMAX_TICKS) windows.push({ light, from: pulseAt + 1, to: pressAt + DMAX_TICKS, lit: false });
      } else {
        windows.push({ light, from: pressAt, to: pressAt + DMAX_TICKS, lit: false });
      }
    }
    return { id: `acc-${plate}`, presses: [{ plate, at: pressAt }], windows };
  });
}

// 合规且无串灯：板 i -> 灯 i，固定延迟（可有两解）。
export function cleanTrial(delays = [5, 12, 7, 9]) {
  const records = acceptanceRecords(delays);
  // 补一条错时双触的同版记录，证明多板共用各自固定延迟。
  records.push({
    id: 'multi',
    presses: [{ plate: 0, at: 20 }, { plate: 3, at: 30 }],
    windows: [
      { light: 0, from: 20 + delays[0], to: 20 + delays[0], lit: true },
      { light: 3, from: 30 + delays[3], to: 30 + delays[3], lit: true },
      { light: 1, from: 0, to: 200, lit: false },
      { light: 2, from: 0, to: 200, lit: false },
    ],
  });
  return records;
}

// 断路：0 号板在所有记录里从未点亮任何灯。
export function openCircuitTrial() {
  return acceptanceRecords([5, 12, 7, 9]).slice(1);
}

// 串灯：0 号板除对应灯外，还在某一时刻点亮 1 号灯（保留其余时刻的假窗，使该串灯线可接可不接）。
export function crossTalkTrial() {
  const records = acceptanceRecords([5, 12, 7, 9]);
  // 把灯 1 的整段假窗拆成：[10,14] 假、[15,15] 真、[16,110] 假。
  records[0].windows = records[0].windows.flatMap(w => {
    if (w.light !== 1) return [w];
    return [
      { light: 1, from: 10, to: 14, lit: false },
      { light: 1, from: 15, to: 15, lit: true },
      { light: 1, from: 16, to: 110, lit: false },
    ];
  });
  return records;
}

// 窗口只证延迟落在区间内 -> 延迟多解：0 号板延迟在 [4,6] 均成立。
export function ambiguousDelayTrial() {
  const records = acceptanceRecords([5, 12, 7, 9]);
  records[0].windows = records[0].windows.flatMap(w => {
    if (w.light !== 0) return [w];
    return [
      { light: 0, from: 10, to: 13, lit: false },
      { light: 0, from: 14, to: 16, lit: true },
      { light: 0, from: 17, to: 110, lit: false },
    ];
  });
  return records;
}

// 独立验收缺窗：0 号板单触记录未覆盖全时段。
export function incompleteAcceptanceTrial() {
  const records = acceptanceRecords([5, 12, 7, 9]);
  records[0].windows = records[0].windows.filter(w => !(w.light === 0 && w.to >= 20));
  return records;
}

// 未观测窗口不约束：另加一条带未观测窗的补充记录（验收记录仍保持全灯全时段覆盖）。
export function unobservedTrial() {
  const records = acceptanceRecords([5, 12, 7, 9]);
  records.push({
    id: 'unknown-window',
    presses: [{ plate: 2, at: 40 }],
    windows: [
      { light: 2, from: 47, to: 47, lit: true },
      // 灯 3 在该记录完全未观测（未知），不产生约束。
    ],
  });
  return records;
}
