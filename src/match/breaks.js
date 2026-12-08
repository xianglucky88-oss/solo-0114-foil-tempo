import { CENTER } from './rules.js';

const clampInt = (value, label, { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = {}) => {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${label}须为 ${min} 至 ${max} 的整数`);
  }
  return value;
};

function asIntList(value, label) {
  const list = Array.isArray(value) ? value : [value];
  if (list.length === 0) throw new Error(`${label}不能为空`);
  return list.map((item, index) => clampInt(item, `${label}[${index}]`, { min: 1 }));
}

function rangeFrom(value, label) {
  let low;
  let high;
  if (Array.isArray(value) && value.length === 2) {
    [low, high] = value;
  } else if (value && typeof value === 'object') {
    low = value.min ?? value.minTicks ?? value.from ?? value.start ?? value.lower;
    high = value.max ?? value.maxTicks ?? value.to ?? value.end ?? value.upper;
  } else {
    throw new Error(`${label}须为 { min, max } 或 [min, max]`);
  }
  low = clampInt(low, `${label}.min`, { min: 1 });
  high = clampInt(high, `${label}.max`, { min: low });
  return { min: low, max: high };
}

function expandRange(range, label) {
  const { min, max } = rangeFrom(range, label);
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

function normalizeRest(spec, index, ticks) {
  const label = `第 ${index + 1} 次休息的允许拍号`;
  if (spec === null || spec === undefined) throw new Error(`${label}缺失`);

  let allowedTicks;
  if (typeof spec === 'number') {
    allowedTicks = [spec];
  } else if (Array.isArray(spec)) {
    allowedTicks = spec;
  } else if (typeof spec === 'object') {
    const listed = spec.allowedTicks ?? spec.tickNumbers ?? spec.allowed ?? spec.ticks ?? spec.values ?? spec.at;
    if (listed !== undefined && listed !== null) {
      allowedTicks = Array.isArray(listed) ? listed : [listed];
    } else {
      const ranged = spec.allowedRange ?? spec.range ?? spec.window ?? spec.interval ?? spec.between
        ?? (spec.min !== undefined || spec.max !== undefined || spec.minTicks !== undefined || spec.maxTicks !== undefined
          || spec.from !== undefined || spec.to !== undefined || spec.start !== undefined || spec.end !== undefined
          ? spec : undefined);
      if (ranged === undefined) throw new Error(`${label}须给出拍号列表或范围`);
      allowedTicks = expandRange(ranged, label);
    }
  } else {
    throw new Error(`${label}格式无效`);
  }

  const ticksList = [...new Set(asIntList(allowedTicks, label))]
    .map(tick => clampInt(tick, label, { max: ticks }))
    .sort((a, b) => a - b);
  if (ticksList.length === 0) throw new Error(`${label}不能为空`);
  return Object.freeze({ allowedTicks: Object.freeze(ticksList) });
}

function normalizeSegment(raw, ticks) {
  if (raw === undefined || raw === null) return Object.freeze({ min: 1, max: ticks });
  if (typeof raw === 'number') {
    const value = clampInt(raw, '每段连续交锋拍数', { min: 1 });
    return Object.freeze({ min: value, max: value });
  }
  const range = rangeFrom(raw, '每段允许连续交锋拍数范围');
  return Object.freeze(range);
}

function normalizeBalance(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'number') return clampInt(raw, '两端拍数差上限', { min: 0 });
  if (typeof raw === 'object') {
    const value = raw.max ?? raw.limit ?? raw.maxDifference ?? raw.difference ?? raw.value;
    if (value === undefined || value === null) return null;
    return clampInt(value, '两端拍数差上限', { min: 0 });
  }
  throw new Error('两端拍数差上限格式无效');
}

/**
 * Normalize the coach's break work order.
 *
 * Canonical form:
 * {
 *   rests: [{ allowedTicks: [4, 8] }, { allowedRange: { min: 12, max: 16 } }],
 *   segment: { min: 1, max: 6 },
 *   maxEndDifference: 4
 * }
 *
 * The same data may be supplied as a bare array of rest specifications, with
 * segment/balance aliases passed through the config or overrides.
 */
export function normalizeBreakPlan(input, ticks = 180, overrides = {}) {
  const cleanOverrides = Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined));
  if (input === undefined || input === null) {
    if (cleanOverrides.segment === undefined && cleanOverrides.maxEndDifference === undefined) return null;
  }

  let source;
  if (Array.isArray(input)) {
    source = { rests: input, ...cleanOverrides };
  } else if (input && typeof input === 'object') {
    source = { ...input, ...cleanOverrides };
  } else if (input !== undefined && input !== null) {
    throw new Error('换端休息工单格式无效');
  } else {
    source = { ...cleanOverrides };
  }

  let restsSource = source.rests ?? source.breaks ?? source.stops ?? source.stopPoints ?? source.restPoints;
  if (restsSource === undefined && (source.allowedTicks !== undefined || source.ticks !== undefined
    || source.allowedRange !== undefined || source.range !== undefined
    || source.min !== undefined || source.max !== undefined)) {
    restsSource = [source];
  }
  if (restsSource === undefined || restsSource === null) return null;
  if (!Array.isArray(restsSource)) restsSource = [restsSource];

  const rests = restsSource.map((spec, index) => normalizeRest(spec, index, ticks));
  const segment = normalizeSegment(
    source.segment ?? source.segmentTicks ?? source.segmentRange ?? source.segmentLength
      ?? source.consecutiveTicks ?? source.exchangeSegment ?? source.segments,
    ticks,
  );
  const maxEndDifference = normalizeBalance(
    source.maxEndDifference ?? source.maxSideDifference ?? source.endDifferenceLimit
      ?? source.balanceLimit ?? source.maxDifference ?? source.endBalance ?? source.balance,
  );

  return Object.freeze({
    rests: Object.freeze(rests),
    segment,
    maxEndDifference,
  });
}

function segmentLengthAllowed(length, plan) {
  return Number.isInteger(length) && length >= plan.segment.min && length <= plan.segment.max;
}

export function summarizeSchedule(stops, ticks, plan) {
  const segments = [];
  let previous = 0;
  let endCounts = [0, 0];
  for (let index = 0; index <= plan.rests.length; index += 1) {
    const stop = stops[index] ?? ticks;
    const length = stop - previous;
    segments.push(length);
    // Segment index is even when side 0 is at its initial end. Each break swaps
    // both fencers, so the other side has the complementary orientation.
    endCounts[index % 2 === 0 ? 0 : 1] += length;
    previous = stop;
  }
  const difference = Math.abs(endCounts[0] - endCounts[1]);
  return { segments, endCounts, difference };
}

function searchSchedule(plan, ticks, priorStops = [], options = {}) {
  const restCount = plan.rests.length;
  const prior = priorStops.map(Number);
  if (prior.length > restCount) return null;

  let previousTick = 0;
  let signedBalance = 0;
  for (let index = 0; index < prior.length; index += 1) {
    const tick = prior[index];
    if (!Number.isInteger(tick) || tick <= previousTick || tick > ticks) return null;
    const length = tick - previousTick;
    if (!segmentLengthAllowed(length, plan) || !plan.rests[index].allowedTicks.includes(tick)) return null;
    signedBalance += index % 2 === 0 ? length : -length;
    previousTick = tick;
  }

  const minimumNextTick = options.minNextTick ?? previousTick + 1;
  const afterTick = options.afterTick ?? null;

  const dfs = (restIndex, prevTick, balance, suffix) => {
    if (restIndex === restCount) {
      const finalLength = ticks - prevTick;
      if (!segmentLengthAllowed(finalLength, plan)) return null;
      const finalBalance = balance + (restIndex % 2 === 0 ? finalLength : -finalLength);
      if (plan.maxEndDifference !== null && Math.abs(finalBalance) > plan.maxEndDifference) return null;
      const stops = [...prior, ...suffix];
      return { stops, ...summarizeSchedule(stops, ticks, plan) };
    }

    const allowed = plan.rests[restIndex].allowedTicks;
    for (const tick of allowed) {
      if (tick < prevTick + 1) continue;
      if (restIndex === prior.length && tick < minimumNextTick) continue;
      if (afterTick !== null && restIndex === prior.length && tick <= afterTick) continue;
      const length = tick - prevTick;
      if (!segmentLengthAllowed(length, plan)) continue;
      const nextBalance = balance + (restIndex % 2 === 0 ? length : -length);
      const found = dfs(restIndex + 1, tick, nextBalance, [...suffix, tick]);
      if (found) return found;
    }
    return null;
  };

  return dfs(prior.length, previousTick, signedBalance, []);
}

export function findBreakSchedule(configOrPlan, maybeTicks) {
  if (configOrPlan?.config?.breaks) {
    const stateConfig = configOrPlan.config;
    const plan = normalizeBreakPlan(stateConfig.breaks, maybeTicks ?? stateConfig.ticks ?? 180, stateConfig);
    if (!plan) return { feasible: true, schedule: null, plan: null };
    const schedule = searchSchedule(plan, stateConfig.ticks ?? 180);
    return { feasible: schedule !== null, schedule, plan };
  }

  const ticks = maybeTicks ?? configOrPlan?.ticks ?? 180;
  const nestedWorkOrder = configOrPlan?.breaks ?? configOrPlan?.breakWorkOrder ?? configOrPlan?.breakPlan;
  let plan;
  if (nestedWorkOrder !== undefined) {
    plan = normalizeBreakPlan(nestedWorkOrder, ticks, configOrPlan);
  } else if (configOrPlan && (configOrPlan.rests !== undefined || configOrPlan.allowedTicks !== undefined
    || configOrPlan.allowedRange !== undefined || configOrPlan.segment !== undefined
    || configOrPlan.maxEndDifference !== undefined)) {
    plan = normalizeBreakPlan(configOrPlan, ticks);
  } else {
    plan = null;
  }

  if (!plan) return { feasible: true, schedule: null, plan: null };
  const schedule = searchSchedule(plan, ticks);
  return { feasible: schedule !== null, schedule, plan };
}

export function assertBreakSchedule(config) {
  const result = findBreakSchedule(config);
  if (result.plan && !result.feasible) {
    throw new Error('换端休息工单无法排完整场：拍号、段长或两端拍数差约束冲突');
  }
  return result;
}

export function openingPositions(facing = [1, -1]) {
  return facing.map(direction => (direction === -1 ? CENTER[1] : CENTER[0]));
}

export function breakStatus(state) {
  const plan = state?.config?.breaks;
  const inactive = { enabled: false, complete: false, required: false, canTake: false, canSkip: false, choices: [] };
  if (!plan) return inactive;

  const decisions = state.breakDecisions ?? [];
  const index = decisions.length;
  const tick = state.tick ?? 0;
  if (index >= plan.rests.length) {
    return { enabled: true, complete: true, index, tick, required: false, canTake: false, canSkip: false, choices: [] };
  }

  const priorStops = decisions.map(decision => decision.tick);
  const currentAllowed = plan.rests[index].allowedTicks.includes(tick);
  const take = currentAllowed ? searchSchedule(plan, state.config.ticks, [...priorStops, tick]) : null;
  const skip = searchSchedule(plan, state.config.ticks, priorStops, { afterTick: tick });
  const canTake = take !== null;
  const canSkip = skip !== null;
  const required = currentAllowed && canTake && !canSkip;

  return {
    enabled: true,
    complete: false,
    index,
    tick,
    currentAllowed,
    canTake,
    canSkip,
    required,
    choices: currentAllowed && canTake ? [{ index, tick }] : [],
    takeSchedule: take,
    skipSchedule: skip,
  };
}

export function assertExchangeAllowed(state) {
  if (state.phase === 'break') {
    throw new Error('换端休息中：请先继续并完成换端');
  }
  const status = breakStatus(state);
  if (status.required) {
    throw new Error(`第 ${status.tick} 拍是第 ${status.index + 1} 次休息的最后可行停点，不能跳过，须先休息`);
  }
  if (status.enabled && status.currentAllowed && !status.canTake && !status.canSkip) {
    throw new Error('已无满足工单约束的换端休息安排');
  }
}

export function beginBreak(state) {
  if (!state?.config?.breaks) throw new Error('本局工单未安排换端休息');
  if (state.phase === 'finished') throw new Error('比赛已结束，余下换端休息安排终止');
  if (state.activeBreak) throw new Error('已在换端休息中，请先继续');

  const status = breakStatus(state);
  if (status.complete) throw new Error('工单中的换端休息已全部完成');
  if (!status.canTake) {
    throw new Error(`第 ${state.tick} 拍不是仍可排完余下赛程的休息停点`);
  }

  return {
    ...state,
    phase: 'break',
    activeBreak: { index: status.index, tick: state.tick },
  };
}

export function resumeBreak(state) {
  const active = state?.activeBreak;
  if (!active) throw new Error('当前没有进行中的换端休息');
  if (state.phase === 'finished') throw new Error('比赛已结束，不能恢复休息后的交锋');

  const facing = Array.isArray(state.facing) && state.facing.length === 2
    ? state.facing.map(direction => -direction)
    : [-1, 1];
  const decision = { index: active.index, tick: active.tick };
  const position = openingPositions(facing);

  return {
    ...state,
    phase: 'live',
    facing,
    position,
    threats: [null, null],
    riposteUntil: [null, null],
    breakDecisions: [...(state.breakDecisions ?? []), decision],
    activeBreak: null,
    last: state.last ? { ...state.last, position, reason: '换端完成，恢复交锋', break: { ...decision, switched: true } } : null,
  };
}

export function applyBreakDecision(state, event = {}) {
  const expectedTick = event.tick ?? state.tick;
  if (expectedTick !== state.tick) {
    throw new Error('休息决定与录像中的停点拍号不一致');
  }
  const resting = beginBreak(state);
  if (event.index !== undefined && event.index !== resting.activeBreak.index) {
    throw new Error('休息次序与工单不一致');
  }
  return resumeBreak(resting);
}

export function takeBreak(state) {
  return resumeBreak(beginBreak(state));
}

export const applyBreak = takeBreak;
export const scheduleBreaks = findBreakSchedule;
