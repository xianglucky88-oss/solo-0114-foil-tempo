// 判灯器核验领域基础：四块触板、四灯、百分之一拍整数刻度
// 板 = 一方的有效面或无效面；灯按同序一一对应。
export const PLATES = Object.freeze(['P0V', 'P0O', 'P1V', 'P1O']);
export const LIGHTS = Object.freeze(['L0V', 'L0O', 'L1V', 'L1O']);
export const PLATE_INDEX = Object.freeze(Object.fromEntries(PLATES.map((p, i) => [p, i])));
export const LIGHT_INDEX = Object.freeze(Object.fromEntries(LIGHTS.map((l, i) => [l, i])));

// 工装给出的非负百分之一拍刻度：延迟取值 0..DMAX_TICKS。
export const DMAX_TICKS = 100;
export const TICKS_PER_BEAT = 100;

// 原锁灯窗（拍）转百分之一拍。
export function beatsToTicks(beats) {
  return Math.round(beats * TICKS_PER_BEAT);
}

export function isPlate(value) {
  return Number.isInteger(value) ? value >= 0 && value < PLATES.length : PLATE_INDEX[value] !== undefined;
}

export function plateId(value) {
  if (Number.isInteger(value)) {
    if (value < 0 || value >= PLATES.length) throw new Error('触板编号越界');
    return value;
  }
  const id = PLATE_INDEX[value];
  if (id === undefined) throw new Error('触板不可识别');
  return id;
}

export function lightId(value) {
  if (Number.isInteger(value)) {
    if (value < 0 || value >= LIGHTS.length) throw new Error('灯编号越界');
    return value;
  }
  const id = LIGHT_INDEX[value];
  if (id === undefined) throw new Error('灯不可识别');
  return id;
}

// 触击（一方、有效/无效）映射到对应触板。
export function contactPlate(side, valid) {
  return side * 2 + (valid ? 0 : 1);
}
