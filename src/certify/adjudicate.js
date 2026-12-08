// 实战裁决：触击经对应触板和签发线路点灯；灯归触击的原拍，迟到不计后拍。
// 各解释按首灯后的原锁灯窗判定，窗末亮灯计入；界面区分必入与可能入窗的灯。
import { PLATES, LIGHTS, contactPlate, beatsToTicks } from './model.js';
import { LOCK_TICKS } from '../match/rules.js';

// contacts: [{ side, valid, time }]（time 为拍内时刻，拍号由调用方固定）。
// 输出每块触板的触发时刻（一拍内同一触板至多一次触击）。
function pressesFromContacts(contacts) {
  const at = PLATES.map(() => null);
  for (const hit of contacts.filter(Boolean)) {
    const plate = contactPlate(hit.side, hit.valid);
    const tick = beatsToTicks(hit.time);
    if (at[plate] === null || tick < at[plate]) at[plate] = tick;
  }
  return at.map((t, plate) => (t === null ? null : { plate, at: t })).filter(Boolean);
}

// 单条解释下每个灯的脉冲时刻（同灯多次脉冲取并集）。
function pulsesUnder(explanation, presses) {
  const pulses = LIGHTS.map(() => []);
  for (const press of presses) {
    for (const light of explanation.adjacency[press.plate]) {
      pulses[light].push(press.at + explanation.delays[press.plate]);
    }
  }
  return pulses.map(row => [...new Set(row)].sort((a, b) => a - b));
}

// 由签发结论得到逐板灯窗判定。
// 必入窗：在全部成立解释下都落入锁灯窗；可能入窗：仅部分解释落入。
export function lightWindowReport(certification, contacts) {
  const presses = pressesFromContacts(contacts);
  const lockWidth = beatsToTicks(LOCK_TICKS);
  const perExplanation = certification.explanations.map(explanation => {
    const pulses = pulsesUnder(explanation, presses);
    const lit = pulses.map(row => row.length > 0);
    const first = lit.some(Boolean)
      ? Math.min(...pulses.filter(row => row.length).map(row => row[0]))
      : null;
    const locked = first === null
      ? LIGHTS.map(() => false)
      : pulses.map(row => row.some(t => t - first <= lockWidth));
    return { explanation, pulses, lit, locked, first };
  });

  const lights = LIGHTS.map((_, light) => {
    const anyLit = perExplanation.some(p => p.lit[light]);
    const allLit = perExplanation.every(p => p.lit[light]);
    const anyLocked = perExplanation.some(p => p.locked[light]);
    const allLocked = perExplanation.every(p => p.locked[light]);
    let entry;
    if (allLocked) entry = 'must';
    else if (anyLocked) entry = 'possible';
    else if (allLit) entry = 'never-window'; // 灯亮但所有解释下都在窗外
    else if (anyLit) entry = 'possible-lit';
    else entry = 'off';
    return {
      light,
      entry,
      lit: anyLit,
      must: allLocked,
      possible: anyLocked,
      pulseTicks: [...new Set(perExplanation.flatMap(p => p.pulses[light]))].sort((a, b) => a - b),
    };
  });
  return { lights, perExplanation, presses, lockWidth };
}

// 单条解释下锁窗内的触击（灯归原拍，迟到不补入）。
export function lockedContactsUnder(explanation, contacts) {
  const presses = pressesFromContacts(contacts);
  const pulses = pulsesUnder(explanation, presses);
  const first = pulses.some(row => row.length)
    ? Math.min(...pulses.filter(row => row.length).map(row => row[0]))
    : null;
  if (first === null) return contacts.map(() => null);
  const lockEnd = first + beatsToTicks(LOCK_TICKS);
  return contacts.map(hit => {
    if (!hit) return null;
    const plate = contactPlate(hit.side, hit.valid);
    const tick = beatsToTicks(hit.time);
    // 该触击经其板接线在任一灯上的绝对脉冲时刻落入闭区间 [first, lockEnd]（窗末计入）。
    const arrived = explanation.adjacency[plate].some(light =>
      pulses[light].includes(tick + explanation.delays[plate]) &&
      tick + explanation.delays[plate] >= first &&
      tick + explanation.delays[plate] <= lockEnd);
    return arrived ? hit : null;
  });
}
