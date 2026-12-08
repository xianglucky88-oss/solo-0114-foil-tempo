// 九棒接力回合引擎：复用基础交锋机制（移动/攻击/格挡/接触/剑权/判灯），
// 计分与终局替换为「递增累计队分上限 + 各棒时限 + 末棒决胜」。
import { CENTER, SIDES } from '../src/match/rules.js';
import { energyAfter } from '../src/match/energy.js';
import { move } from '../src/piste/movement.js';
import { targetAt } from '../src/piste/target.js';
import { prepareAttacks } from '../src/exchange/attack.js';
import { parry } from '../src/exchange/parry.js';
import { contact } from '../src/exchange/contact.js';
import { priority } from '../src/exchange/priority.js';
import { riposteWindows } from '../src/exchange/riposte.js';
import { officiate } from '../src/official/officiate.js';
import { checkIntentAllowed } from './config.js';

function poolKey(side, id) {
  return `${side}:${id}`;
}

// 严格回合：输入不被受理时抛错（与基础 round 语义一致），受理则返回新状态。
// intents 可为原始意图（经 options.intent 校验）或已解析的意图对象。
// recordLast=false 时跳过仅供展示的 last 对象，降低 BFS 探索的 GC 压力。
export function relayRound(state, raw, preParsed = false, recordLast = true) {
  if (state.phase === 'finished') throw new Error('比赛已结束');
  if (!Array.isArray(raw) || raw.length !== 2) throw new Error('交锋须有双方意图');

  // 先整拍校验动作集合，再交给基础引擎校验动作与体力；任一不通过整拍不受理。
  const intents = preParsed
    ? SIDES.map(side => {
      if (!state.config.actions[side].includes(raw[side].kind)) {
        throw new Error(`侧${side}动作 ${raw[side].kind} 不在本场核对集合内`);
      }
      return raw[side];
    })
    : SIDES.map(side => {
      const checked = checkIntentAllowed(state.config, side, raw[side]);
      if (!checked.ok) throw new Error(checked.reason);
      return checked.intent;
    });

  const currentEnergy = SIDES.map(side => state.pool[poolKey(side, state.fencers[side])]);
  // 基础函数读取 state.energy / threats / riposteUntil / tick / position。
  const view = { ...state, energy: currentEnergy };
  const energy = SIDES.map(side => energyAfter(currentEnergy[side], intents[side]));
  const movement = move(state.position, intents);
  const targets = intents.map(targetAt);
  const attacks = prepareAttacks(view, intents);
  const tick = state.tick + 1;
  const legTick = state.legTick + 1;
  const blocked = SIDES.map(side => parry(attacks[side], intents[1 - side], movement.distance));
  const rawLights = attacks.map((attack, side) =>
    contact(attack, blocked[side], movement.distance, targets[1 - side]));
  const right = priority(view, attacks, blocked);
  const verdict = officiate(rawLights, right, movement.exits);

  // 累计队分：仅判出 winner 时加一分（无效面/双灯无剑权/出界双方均不加）。
  const score = [...state.score];
  if (verdict.winner !== null) score[verdict.winner]++;

  const leg = state.config.legs[state.legIndex];
  const capReached = score.some(n => n >= leg.cap);
  const timeUp = legTick >= leg.ticks;
  const legEnds = capReached || timeUp;
  const isFinalLeg = state.legIndex === state.config.legs.length - 1;

  // 无论换棒与否，当前两名队员的体力都先写回其个人体力槽。
  const pool = { ...state.pool };
  SIDES.forEach(side => { pool[poolKey(side, state.fencers[side])] = energy[side]; });

  let legIndex = state.legIndex;
  let fencers = state.fencers;
  let phase;
  let victor = state.victor ?? null;
  let endReason = null;

  if (legEnds && isFinalLeg) {
    phase = 'finished';
    victor = score[0] === score[1] ? null : Number(score[1] > score[0]);
    endReason = capReached ? '末棒达到队分上限' : '末棒时限用完';
  } else if (legEnds) {
    // 换棒：新配对从开剑位开始，清空旧交锋的剑权和还击机会；体力槽随人走。
    legIndex = state.legIndex + 1;
    fencers = [...state.config.legs[legIndex].pair];
    phase = 'live';
    endReason = capReached ? '达到本棒队分上限，换棒' : '本棒时限用完，换棒';
  } else {
    phase = verdict.halt ? 'reset' : 'live';
  }

  const switched = legEnds && !isFinalLeg;

  // 换棒后新棒的拍数从零起算；全局 tick 仍连续。
  const nextLegTick = switched ? 0 : legTick;
  const position = switched || verdict.halt ? [...CENTER] : movement.ends;
  const riposteUntil = switched || verdict.halt
    ? [null, null]
    : riposteWindows(state.riposteUntil, blocked, intents, tick);
  const threats = attacks.map((a, side) =>
    verdict.halt || switched || !a || blocked[side] ? null : a.line);

  const last = recordLast ? {
    tick, legTick, leg: state.legIndex + 1, fencers: [...state.fencers],
    intents, position: movement.ends, distance: movement.distance, targets, blocked,
    priority: right, ...verdict, score,
    energy: [...energy], pool, victor, legEnds, endReason,
  } : null;

  return {
    ...state, tick, legTick: nextLegTick, legIndex, score, position, riposteUntil, threats,
    fencers, phase, pool, victor, last,
  };
}

// 非抛出式步进：返回是否受理。拒绝时不改变任何状态（基础函数均为纯函数）。
export function stepRelay(state, rawPair, preParsed = false, recordLast = true) {
  if (state.phase === 'finished') {
    return { accepted: false, reason: '比赛已结束', state };
  }
  try {
    return { accepted: true, state: relayRound(state, rawPair, preParsed, recordLast) };
  } catch (error) {
    return { accepted: false, reason: error.message, state };
  }
}
