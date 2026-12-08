export const showBout = { version: 1, config: { seed: 73, ticks: 32, goal: 5 }, moves: [
  { kind: 'advance', line: 'high' }, { kind: 'thrust', line: 'high' }, { kind: 'recover', line: 'low' },
  { kind: 'advance', line: 'low' }, { kind: 'lunge', line: 'low' }, { kind: 'parry', line: 'high' },
] };

export const breakBout = {
  version: 1,
  config: {
    seed: 73,
    ticks: 12,
    goal: 15,
    breaks: {
      rests: [{ allowedTicks: [4] }, { allowedTicks: [8] }],
      segment: { min: 2, max: 6 },
      maxEndDifference: 4,
    },
  },
  moves: [
    { kind: 'recover', line: 'high' },
    { kind: 'advance', line: 'high' },
    { kind: 'recover', line: 'low' },
    { kind: 'recover', line: 'high' },
  ],
  breaks: [{ index: 0, tick: 4 }],
};
