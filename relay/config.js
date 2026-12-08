// 九棒累计比分接力：赛制配置校验与初始状态。
// 配置结构：
// {
//   teams:   { 0: [队员...], 1: [队员...] },        // 队员可用字符串 id，同一队员可在多棒重复登场
//   legs: [{ pair:[id0,id1], cap:整数, ticks:整数 } x9],
//   actions: { 0:[动作键...], 1:[动作键...] }       // 每侧本场允许核对的动作集合
// }
import { CENTER, MAX_ENERGY, SIDES } from '../src/match/rules.js';
import { ACTIONS } from '../src/match/actions.js';
import { intent as parseIntent } from '../src/match/options.js';

export const LEG_COUNT = 9;
const VALID_ACTIONS = Object.keys(ACTIONS);
const LINES = ['high', 'low'];

export function validateRelayConfig(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('接力赛制须为对象');
  const { teams, legs, actions } = raw;
  if (!teams || typeof teams !== 'object') throw new Error('缺少队伍名单 teams');
  if (!Array.isArray(legs) || legs.length !== LEG_COUNT)
    throw new Error(`接力须为 ${LEG_COUNT} 棒`);
  if (!actions || typeof actions !== 'object') throw new Error('缺少每侧动作集合 actions');

  for (const side of SIDES) {
    if (!Array.isArray(teams[side]) || teams[side].length === 0)
      throw new Error(`侧 ${side} 缺少队员名单`);
    if (new Set(teams[side]).size !== teams[side].length)
      throw new Error(`侧 ${side} 名单内队员 id 重复`);
    const set = actions[side];
    if (!Array.isArray(set) || set.length === 0)
      throw new Error(`侧 ${side} 缺少动作集合`);
    for (const kind of set) {
      if (!VALID_ACTIONS.includes(kind)) throw new Error(`侧 ${side} 动作不可识别：${kind}`);
    }
    if (new Set(set).size !== set.length)
      throw new Error(`侧 ${side} 动作集合存在重复`);
  }

  let previousCap = 0;
  legs.forEach((leg, index) => {
    if (!leg || !Array.isArray(leg.pair) || leg.pair.length !== 2)
      throw new Error(`第 ${index + 1} 棒缺少对阵 pair`);
    for (const side of SIDES) {
      if (!teams[side].includes(leg.pair[side]))
        throw new Error(`第 ${index + 1} 棒侧 ${side} 出场队员不在名单内`);
    }
    if (!Number.isInteger(leg.cap) || leg.cap <= previousCap)
      throw new Error(`第 ${index + 1} 棒累计队分上限须为严格递增整数`);
    if (!Number.isInteger(leg.ticks) || leg.ticks < 1)
      throw new Error(`第 ${index + 1} 棒时限须为正整数拍`);
    previousCap = leg.cap;
  });

  return {
    teams: Object.fromEntries(SIDES.map(side => [side, [...teams[side]]])),
    legs: legs.map(leg => ({ pair: [...leg.pair], cap: leg.cap, ticks: leg.ticks })),
    actions: Object.fromEntries(SIDES.map(side => [side, [...new Set(actions[side])]])),
  };
}

// 每个队员一条独立体力槽，初始满体力；下场期间冻结，再上场接回离场时体力。
export function initialRelay(rawConfig) {
  const config = validateRelayConfig(rawConfig);
  const pool = {};
  for (const side of SIDES) {
    for (const id of config.teams[side]) pool[`${side}:${id}`] = MAX_ENERGY;
  }
  const leg = config.legs[0];
  return {
    config,
    legIndex: 0,
    legTick: 0,
    tick: 0,
    score: [0, 0],
    position: [...CENTER],
    riposteUntil: [null, null],
    threats: [null, null],
    stances: ['open', 'open'],
    phase: 'live',
    fencers: [...leg.pair],
    pool,
    victor: null,
    last: null,
  };
}

// 校验一拍双人输入是否在该侧动作集合内（基础引擎再校验体力/动作合法性）。
export function checkIntentAllowed(config, side, raw) {
  const parsed = parseIntent(raw);
  if (!config.actions[side].includes(parsed.kind)) {
    return { ok: false, reason: `侧${side}动作 ${parsed.kind} 不在本场核对集合内`, intent: parsed };
  }
  return { ok: true, intent: parsed };
}

// 为检查器预生成全部候选意图，热路径上直接复用同一对象、不再重复解析。
export function buildIntentTable(configA, configB) {
  const perSide = SIDES.map(side => {
    const kinds = [...new Set([...configA.actions[side], ...configB.actions[side]])];
    const table = new Map();
    for (const kind of kinds) {
      for (const line of LINES) {
        table.set(`${kind}.${line}`, {
          key: `${kind}.${line}`,
          intent: { kind, line },
          membership: (configA.actions[side].includes(kind) ? 1 : 0)
            | (configB.actions[side].includes(kind) ? 2 : 0),
        });
      }
    }
    return [...table.values()];
  });
  const pairs = [];
  for (const left of perSide[0]) {
    for (const right of perSide[1]) {
      pairs.push([left, right]);
    }
  }
  return { perSide, pairs };
}

// 机械结构签名：剔除队员命名，只保留影响交锋/计分/换棒/体力槽位的结构。
// 两份赛制签名相同 ⇔ 存在按名单序号的队员重命名使二者完全一致，
// 此时所有共同输入上的可观测行为必然等价（可直接给出同构证明，无需穷尽）。
export function structuralSignature(config) {
  const slot = (side, id) => config.teams[side].indexOf(id);
  return JSON.stringify({
    teamSizes: [config.teams[0].length, config.teams[1].length],
    actions: [config.actions[0].join(','), config.actions[1].join(',')],
    legs: config.legs.map(leg => ({
      cap: leg.cap,
      ticks: leg.ticks,
      slots: [slot(0, leg.pair[0]), slot(1, leg.pair[1])],
    })),
  });
}
