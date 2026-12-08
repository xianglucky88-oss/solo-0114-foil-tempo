import { action } from './actions.js';
import { CENTER, PISTE, SIDES } from './rules.js';

export const COIN_HALF_UNITS = 2;
export const COIN_MIN_GAP = 1;
const MIN_GAP_HALVES = COIN_MIN_GAP * COIN_HALF_UNITS;
const DEFAULT_GATE_AT = (CENTER[0] + CENTER[1]) / 2;

export const toCoinHalf = value => Math.round(Number(value) * COIN_HALF_UNITS);
export const fromCoinHalf = value => value / COIN_HALF_UNITS;

const firstDefined = (...values) => values.find(value => value !== undefined && value !== null);
const asArray = value => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

function integerInRange(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label}须为 ${min} 至 ${max} 的整数`);
  }
  return value;
}

function normalizeOpenCells(raw, cells) {
  if (raw === undefined || raw === null) {
    return Array.from({ length: cells }, (_, index) => index + 1);
  }
  if (typeof raw === 'string') {
    raw = raw.split(/[,\s、]+/u).filter(Boolean).map(Number);
  }
  if (Array.isArray(raw)) {
    if (raw.length > 0 && raw.every(item => typeof item === 'boolean')) {
      return raw.map((open, index) => (open ? index + 1 : null)).filter(Boolean);
    }
    const numbers = raw.map(Number);
    const zeroBased = raw.some(item => Number(item) === 0);
    return numbers
      .map(number => (zeroBased ? number + 1 : number))
      .filter(number => Number.isInteger(number) && number >= 1 && number <= cells)
      .sort((a, b) => a - b);
  }
  if (typeof raw === 'object') {
    return Object.entries(raw)
      .filter(([, open]) => Boolean(open))
      .map(([key]) => {
        const number = Number(key);
        return Number.isInteger(number) && number === 0 ? 1 : number;
      })
      .filter(number => Number.isInteger(number) && number >= 1 && number <= cells)
      .sort((a, b) => a - b);
  }
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw >= 1 && raw <= cells ? [raw] : [];
  return [];
}

export function normalizeCoinConfig(input = {}) {
  if (input === true) input = {};
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new Error('夺币配置必须是对象');
  }

  const cells = integerInRange(
    Number(firstDefined(input.cells, input.timeCells, input.timeGrid, input.ticksPerBeat,
      input.ticksPerCell, input.cellCount, input.gridCells, input.timeSlots, input.subTicks,
      input.slots, input.steps, input.stepCount, input['每拍时格数'], input['时格数'], input['时格']) ?? 4),
    1, 24, '每拍时格数'
  );
  const priority = integerInRange(
    Number(firstDefined(input.priority, input.initialPriority, input.firstPriority,
      input.prioritySide, input['开局优先权'], input['优先权']) ?? 0),
    0, 1, '开局优先权'
  );

  let gateSpecs = asArray(firstDefined(input.gates, input.gate, input.gateSpecs,
    input['门线'], input['双向门线'], input['门']));
  if (input.gateAt !== undefined) gateSpecs = [{ at: input.gateAt, open: input.open }];
  if (input['门线位置'] !== undefined) gateSpecs = [{ at: input['门线位置'], open: input['开放时格'] }];
  if (gateSpecs.length === 0) gateSpecs = [{ at: DEFAULT_GATE_AT, open: input.open }];

  const gates = gateSpecs.map((spec, index) => {
    const gate = typeof spec === 'number' ? { at: spec } : spec;
    const at = Number(firstDefined(gate.at, gate.position, gate.x, gate.coordinate, gate.line, gate.pos,
      gate['位置'], gate['坐标'], gate['门线位置']) ?? DEFAULT_GATE_AT);
    if (!Number.isFinite(at)) throw new Error('门线位置无效');
    const openCells = normalizeOpenCells(
      firstDefined(gate.open, gate.openCells, gate.openTicks, gate.openGridCells, gate.openSlots,
        gate.windows, gate.schedule, gate['开放时格'], gate['开放时间格'], input.open,
        input['各门开放时格'], input['开放时格']),
      cells
    );
    return {
      id: String(gate.id ?? `gate-${index + 1}`),
      at,
      atHalf: toCoinHalf(at),
      openCells,
    };
  });

  let coinSpecs = asArray(firstDefined(input.coins, input.coin, input.coinSpecs, input['金币'], input['一次性金币']));
  if (input.coinAt !== undefined) coinSpecs = [{ at: input.coinAt }];
  if (input['金币位置'] !== undefined) coinSpecs = [{ at: input['金币位置'] }];
  if (coinSpecs.length === 0) coinSpecs = [{ at: gates[0].at }];

  const coins = coinSpecs.map((spec, index) => {
    const coin = typeof spec === 'number' ? { at: spec } : spec;
    const at = Number(firstDefined(coin.at, coin.position, coin.x, coin.coordinate, coin.pos,
      coin['位置'], coin['坐标']) ?? gates[0].at);
    if (!Number.isFinite(at)) throw new Error('金币位置无效');
    return { id: String(coin.id ?? `coin-${index + 1}`), at, atHalf: toCoinHalf(at) };
  });

  const walletRaw = firstDefined(input.wallets, input.wallet, input.initialWallets,
    input.initialCoins, input.purses, input.walletCoins, input['初始钱包'], input['钱包']);
  let wallets;
  if (Array.isArray(walletRaw)) wallets = walletRaw.map(Number);
  else if (walletRaw === undefined || walletRaw === null) wallets = [1, 1];
  else wallets = [Number(walletRaw), Number(walletRaw)];
  if (wallets.length !== SIDES.length || wallets.some(wallet => !Number.isInteger(wallet) || wallet < 0)) {
    throw new Error('初始钱包须包含双方非负整数');
  }

  const target = integerInRange(
    Number(firstDefined(input.coinTarget, input.coinGoal, input.coinQuota, input.winTarget,
      input.target, input.quota, input.collectGoal, input['拾币目标'], input['拾币达标'],
      input['达标数']) ?? coins.length),
    1, 1_000_000, '累计拾币达标数'
  );

  return { cells, priority, wallets: [...wallets], target, gates, coins };
}

export function createCoinRuntime(configInput) {
  const config = normalizeCoinConfig(configInput);
  return {
    config,
    wallets: [...config.wallets],
    collected: [0, 0],
    lineOrigins: [null, null],
    coins: config.coins.map(coin => ({ ...coin, takenBy: null, tick: null, cell: null })),
    events: [],
  };
}

export function priorityForBeat(coinConfig, completedTicks) {
  return (coinConfig.priority + completedTicks) % SIDES.length;
}

function directionFor(intent, side) {
  const move = action(intent.kind).move;
  if (move === 0) return 0;
  return Math.sign(move) * (side === 0 ? 1 : -1);
}

function budgetFor(intent) {
  return Math.abs(action(intent.kind).move) * COIN_HALF_UNITS;
}

function compareEarlyActivity(a, b) {
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) return b.charCodeAt(index) - a.charCodeAt(index);
  }
  return a.length - b.length;
}

function makeCandidate(accumulator, context, id) {
  const ratios = context.budgets.map((budget, side) =>
    budget === 0 ? 1 : accumulator.used[side] / budget);
  const activityBySide = SIDES.map(side =>
    accumulator.cells.map(cell => (cell.steps[side].active ? '1' : '0')).join(''));
  const pickupCounts = SIDES.map(side => accumulator.pickups.filter(pickup => pickup.side === side).length);
  const ends = accumulator.pos.map(fromCoinHalf);
  return {
    id,
    ratios,
    minRatio: Math.min(...ratios),
    sumRatio: ratios.reduce((sum, ratio) => sum + ratio, 0),
    activityBySide,
    cells: accumulator.cells,
    steps: accumulator.cells.flatMap(cell => cell.steps),
    crossings: accumulator.crossings,
    pickups: accumulator.pickups,
    lineOrigins: [...accumulator.origins],
    spent: [...accumulator.spent],
    pickupCounts,
    collectedAfter: [context.coin.collected[0] + pickupCounts[0], context.coin.collected[1] + pickupCounts[1]],
    walletsAfter: [
      context.coin.wallets[0] - accumulator.spent[0] + pickupCounts[0],
      context.coin.wallets[1] - accumulator.spent[1] + pickupCounts[1],
    ],
    ends,
    exits: ends.map((position, side) => (side === 0 ? position < 0 : position > PISTE)),
    distance: ends[1] - ends[0],
  };
}

function transitionCell(cell, accumulator, choices, context) {
  const { dirs, gateByAt, coinByAt, openSets, coin } = context;
  const deltas = choices.map((move, side) => dirs[side] * move);
  const pos = accumulator.pos.map((position, side) => position + deltas[side]);

  if (Math.abs(pos[0] - pos[1]) < MIN_GAP_HALVES) return null;

  const origins = [...accumulator.origins];
  const used = [...accumulator.used];
  const spent = [...accumulator.spent];
  const taken = new Set(accumulator.taken);
  const steps = [];
  const crossingRequests = [];
  const cellCrossings = [];
  const cellPickups = [];

  for (const side of SIDES) {
    const from = accumulator.pos[side];
    const to = pos[side];
    steps.push({
      side,
      active: choices[side] === 1,
      halfDelta: deltas[side] === 0 ? 0 : deltas[side],
      from: fromCoinHalf(from),
      to: fromCoinHalf(to),
    });

    const gateAtStart = gateByAt.get(from);
    if (from !== to && gateAtStart && from === gateAtStart.atHalf) {
      const origin = accumulator.origins[side];
      const moveSign = Math.sign(deltas[side]);
      if (origin !== null && moveSign === -origin) {
        crossingRequests.push({
          side,
          gateId: gateAtStart.id,
          cell,
          from: fromCoinHalf(from),
          to: fromCoinHalf(to),
        });
      }
      origins[side] = null;
    } else if (from !== to && gateByAt.has(to)) {
      const gate = gateByAt.get(to);
      origins[side] = Math.sign(from - gate.atHalf);
    }
  }

  if (crossingRequests.length > 1) return null;
  for (const request of crossingRequests) {
    const gate = context.gatesById.get(request.gateId);
    if (!openSets.get(request.gateId)?.has(cell)) return null;
    if (spent[request.side] >= coin.wallets[request.side]) return null;
    spent[request.side] += 1;
    cellCrossings.push({ ...request, cost: 1, open: true });
  }

  for (const entity of coin.coins) {
    if (taken.has(entity.id)) continue;
    for (const side of SIDES) {
      if (deltas[side] !== 0 && pos[side] === entity.atHalf) {
        taken.add(entity.id);
        cellPickups.push({
          coinId: entity.id,
          side,
          cell,
          at: entity.at,
          position: fromCoinHalf(entity.atHalf),
        });
      }
    }
  }

  const cellRecord = { cell, positions: pos.map(fromCoinHalf), steps, crossings: cellCrossings, pickups: cellPickups };
  return {
    pos,
    origins,
    used: used.map((value, side) => value + choices[side]),
    spent,
    taken,
    cells: [...accumulator.cells, cellRecord],
    crossings: [...accumulator.crossings, ...cellCrossings],
    pickups: [...accumulator.pickups, ...cellPickups],
  };
}

export function enumerateCoinPaths(coin, positions, intents, completedTicks = 0) {
  const config = coin.config;
  const priority = priorityForBeat(config, completedTicks);
  const dirs = SIDES.map((_, side) => directionFor(intents[side], side));
  const budgets = SIDES.map((_, side) => budgetFor(intents[side]));
  const start = positions.map(toCoinHalf);

  if (Math.abs(start[0] - start[1]) < MIN_GAP_HALVES) {
    throw new Error('夺币走法起点未保持至少一单位间距');
  }

  const gateByAt = new Map();
  const gatesById = new Map();
  const openSets = new Map();
  for (const gate of config.gates) {
    gatesById.set(gate.id, gate);
    openSets.set(gate.id, new Set(gate.openCells));
    if (!gateByAt.has(gate.atHalf)) gateByAt.set(gate.atHalf, gate);
  }
  const coinByAt = new Map();
  for (const entity of coin.coins) {
    if (!coinByAt.has(entity.atHalf)) coinByAt.set(entity.atHalf, entity);
  }

  const context = { coin, config, priority, dirs, budgets, gateByAt, gatesById, openSets, coinByAt };
  const candidates = [];
  let candidateId = 0;
  const initialAccumulator = {
    pos: start,
    origins: [...(coin.lineOrigins ?? [null, null])],
    used: [0, 0],
    spent: [0, 0],
    taken: new Set(coin.coins.filter(entity => entity.takenBy !== null).map(entity => entity.id)),
    cells: [],
    crossings: [],
    pickups: [],
  };

  const walk = (cell, accumulator) => {
    if (cell > config.cells) {
      candidates.push(makeCandidate(accumulator, context, candidateId += 1));
      return;
    }
    for (const move0 of [0, 1]) {
      if (move0 === 1 && accumulator.used[0] >= budgets[0]) continue;
      for (const move1 of [0, 1]) {
        if (move1 === 1 && accumulator.used[1] >= budgets[1]) continue;
        const next = transitionCell(cell, accumulator, [move0, move1], context);
        if (next) walk(cell + 1, next);
      }
    }
  };
  walk(1, initialAccumulator);

  if (candidates.length === 0) throw new Error('本拍没有合法夺币走法');
  return { candidates, priority, dirs, budgets };
}

export function compareCoinCandidates(priority) {
  return (a, b) => {
    let difference = b.minRatio - a.minRatio;
    if (difference !== 0) return difference;
    difference = b.sumRatio - a.sumRatio;
    if (difference !== 0) return difference;
    difference = b.ratios[priority] - a.ratios[priority];
    if (difference !== 0) return difference;
    difference = compareEarlyActivity(a.activityBySide[priority], b.activityBySide[priority]);
    if (difference !== 0) return difference;
    difference = compareEarlyActivity(a.activityBySide[1 - priority], b.activityBySide[1 - priority]);
    if (difference !== 0) return difference;
    return a.id - b.id;
  };
}

export function selectCoinCandidate(candidates, priority) {
  return [...candidates].sort(compareCoinCandidates(priority))[0];
}

export function resolveCoinBeat(coin, positions, intents, completedTicks = 0) {
  const enumerated = enumerateCoinPaths(coin, positions, intents, completedTicks);
  const selected = selectCoinCandidate(enumerated.candidates, enumerated.priority);
  const plan = {
    tick: completedTicks + 1,
    cells: coin.config.cells,
    priority: enumerated.priority,
    ratios: selected.ratios,
    minRatio: selected.minRatio,
    sumRatio: selected.sumRatio,
    activityBySide: selected.activityBySide,
    trace: selected.cells,
    steps: selected.steps,
    crossings: selected.crossings,
    pickups: selected.pickups,
    lineOrigins: selected.lineOrigins,
    candidateCount: enumerated.candidates.length,
    selectedId: selected.id,
  };
  const movement = {
    ends: selected.ends,
    exits: selected.exits,
    distance: selected.distance,
  };
  return { movement, plan, candidateCount: enumerated.candidates.length };
}

export function settleCoinBeat(coin, plan, { reset = false } = {}) {
  const wallets = [...coin.wallets];
  const collected = [...coin.collected];
  const entities = coin.coins.map(entity => ({ ...entity }));
  const events = [...(coin.events ?? [])];

  for (const crossing of plan.crossings) {
    wallets[crossing.side] -= crossing.cost ?? 1;
    events.push({ type: 'gate-cross', tick: plan.tick, ...crossing });
  }
  for (const pickup of plan.pickups) {
    collected[pickup.side] += 1;
    wallets[pickup.side] += 1;
    const entity = entities.find(item => item.id === pickup.coinId);
    if (entity) {
      entity.takenBy = pickup.side;
      entity.tick = plan.tick;
      entity.cell = pickup.cell;
    }
    events.push({ type: 'coin-pickup', tick: plan.tick, ...pickup });
  }

  return {
    ...coin,
    wallets,
    collected,
    coins: entities,
    lineOrigins: reset ? [null, null] : [...plan.lineOrigins],
    events,
    lastPlan: plan,
  };
}

export function coinFinish(coinState, tick, boutConfig) {
  const goalReached = coinState.collected.some(count => count >= coinState.config.target);
  const timeUp = tick >= boutConfig.ticks;
  if (!goalReached && !timeUp) return { finished: false, reason: null, winner: null };
  const winner = coinState.collected[0] === coinState.collected[1]
    ? null
    : Number(coinState.collected[1] > coinState.collected[0]);
  return {
    finished: true,
    reason: goalReached ? '拾币达标' : '时限已满',
    winner,
    goalReached,
    timeUp,
  };
}

export function mirrorCoinConfig(config) {
  const reflectAt = value => PISTE - Number(value);
  return normalizeCoinConfig({
    ...config,
    priority: 1 - config.priority,
    gates: config.gates.map(gate => ({ ...gate, at: reflectAt(gate.at), openCells: [...gate.openCells] })),
    coins: config.coins.map(coin => ({ ...coin, at: reflectAt(coin.at) })),
    wallets: [...config.wallets].reverse(),
    target: config.target,
    cells: config.cells,
  });
}

export function mirrorCoinState(state) {
  if (!state.coin) return state;
  const coin = state.coin;
  const mirroredConfig = mirrorCoinConfig(coin.config);
  const reflectPosition = position => PISTE - position;
  return {
    ...state,
    config: { ...state.config, coin: mirroredConfig },
    position: [reflectPosition(state.position[1]), reflectPosition(state.position[0])],
    energy: [...state.energy].reverse(),
    score: [...state.score].reverse(),
    riposteUntil: [...state.riposteUntil].reverse(),
    threats: [...state.threats].reverse(),
    coin: {
      ...coin,
      config: mirroredConfig,
      wallets: [...coin.wallets].reverse(),
      collected: [...coin.collected].reverse(),
      lineOrigins: [
        coin.lineOrigins[1] === null ? null : -coin.lineOrigins[1],
        coin.lineOrigins[0] === null ? null : -coin.lineOrigins[0],
      ],
      coins: coin.coins.map(coinEntity => ({
        ...coinEntity,
        at: PISTE - coinEntity.at,
        atHalf: toCoinHalf(PISTE - coinEntity.at),
        takenBy: coinEntity.takenBy === null ? null : 1 - coinEntity.takenBy,
      })),
      events: [...(coin.events ?? [])].map(event => ({
        ...event,
        side: event.side === undefined ? undefined : 1 - event.side,
      })),
    },
  };
}
