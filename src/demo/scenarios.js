export const showBout = { version: 1, config: { seed: 73, ticks: 32, goal: 5 }, moves: [
  { kind: 'advance', line: 'high' }, { kind: 'thrust', line: 'high' }, { kind: 'recover', line: 'low' },
  { kind: 'advance', line: 'low' }, { kind: 'lunge', line: 'low' }, { kind: 'parry', line: 'high' },
] };

export const coinShowBout = {
  version: 2,
  config: {
    seed: 7, ticks: 12, goal: 5,
    coin: {
      cells: 4, priority: 0, wallets: [2, 2], target: 1,
      gates: [{ id: 'mid', at: 7, openCells: [1, 2, 3, 4] }],
      coins: [{ id: 'gold', at: 7 }],
    },
  },
  moves: [{ kind: 'lunge', line: 'high' }],
};
