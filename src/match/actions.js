export const ACTIONS = Object.freeze({
  advance: { text: '进步', move: 1, cost: 1, tempo: 0 },
  retreat: { text: '退步', move: -1, cost: 0, tempo: 0 },
  thrust: { text: '直刺', move: 0, cost: 1, tempo: 0.46, reach: 2.6, attack: true },
  lunge: { text: '弓步刺', move: 2, cost: 2, tempo: 0.66, reach: 2.4, attack: true },
  counter: { text: '抢刺', move: 0, cost: 1, tempo: 0.38, reach: 2.1, attack: true },
  parry: { text: '格挡', move: 0, cost: 0, tempo: 0.35, guard: true },
  riposte: { text: '还击', move: 1, cost: 1, tempo: 0.42, reach: 2.4, attack: true },
  recover: { text: '整备', move: 0, cost: 0, tempo: 0 },
});
export function action(kind) {
  if (!Object.hasOwn(ACTIONS, kind)) throw new Error('动作不可识别');
  return ACTIONS[kind];
}
