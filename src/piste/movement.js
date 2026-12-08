import { action } from '../match/actions.js';
import { PISTE } from '../match/rules.js';
export function move(positions, intents, facing = [1, -1]) {
  const directions = facing.map(direction => (direction === -1 ? -1 : 1));
  const ends = intents.map((i, side) => positions[side] + action(i.kind).move * directions[side]);
  // 出界事实按换端后的实际朝向裁决；先于最小站距截断保留。
  const exits = ends.map((p, side) => directions[side] === 1 ? p < 0 : p > PISTE);
  if (Math.abs(ends[1] - ends[0]) < 1) {
    const mid = (ends[0] + ends[1]) / 2;
    // 相对朝向决定谁在低坐标端：朝 +x 的选手位于左侧，朝 -x 的选手位于右侧。
    const lowSide = directions[0] === 1 ? 0 : 1;
    const highSide = 1 - lowSide;
    ends[lowSide] = mid - 0.5;
    ends[highSide] = mid + 0.5;
  }
  return { ends, exits, distance: Math.abs(ends[1] - ends[0]) };
}
