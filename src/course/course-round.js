import { round as engineRound } from '../match/round.js';
import { clock } from '../official/clock.js';
import { CENTER } from '../match/rules.js';
import { normalizeCourseConfig } from './config.js';
import { observeBeat } from './observe.js';
import { watchBeat } from './watch.js';
import { freshCourseState, resolveSanctions } from './passivity.js';

// 主动交锋课的单拍结算：先过当局权威引擎（灯、底线、剑权、正式比分、时限），
// 再叠加课程的观望计数与消极处罚。课程层是原赛制的可选外层，不改动 src/match。
//
// state：match initial() 产生的状态，可带 state.course；
// raw：[学员意图, 陪练意图]，形如 {kind,line}；
// cfg：课程门槛 {distance, beats, restrictions}，缺省时沿用 state.course.config。
export function courseRound(state, raw, cfg) {
  if (state.phase === 'finished') throw new Error('比赛已结束');
  if (!Array.isArray(raw) || raw.length !== 2) throw new Error('交锋须有双方意图');

  const courseCfg = normalizeCourseConfig(cfg ?? state.course?.config ?? {});
  const course = state.course
    ? { ...state.course, watch: [...state.course.watch], warned: [...state.course.warned],
        offenses: [...state.course.offenses], sanctions: [...state.course.sanctions] }
    : freshCourseState(courseCfg);
  course.config = courseCfg;

  const prevState = state;
  const next = engineRound(state, raw); // 内部完成意图校验、体力、位移、灯、底线、比分、到时
  const intents = next.last.intents;
  const obs = observeBeat(prevState, intents, next.last);
  const step = watchBeat(course.watch, obs, courseCfg);
  course.watch = step.watch;

  // 终局优先：引擎已因到目标分或到时锁定战果，课程不再追加消极停表/处罚。
  if (next.phase === 'finished') {
    return {
      ...next,
      course,
      last: { ...next.last, course: { kind: 'finished', events: step.events, observation: obs } },
    };
  }

  // 灯和底线裁决优先：本拍已官方停表，清双方观望，不再作消极裁决。
  if (next.last.halt) {
    course.watch = [0, 0];
    return {
      ...next,
      course,
      last: { ...next.last, course: { kind: 'official-stop', reason: next.last.reason, events: step.events, observation: obs } },
    };
  }

  // 未达门槛：继续交锋。
  if (!step.fired.length) {
    return {
      ...next,
      course,
      last: { ...next.last, course: { kind: 'live', events: step.events, observation: obs, watch: [...course.watch] } },
    };
  }

  // 达到门槛：课程裁决消极停表。任何停表清双方本轮观望。
  const resolution = resolveSanctions(course, step.fired, next.tick);
  const score = [...next.score];
  score[0] += resolution.scoreDelta[0];
  score[1] += resolution.scoreDelta[1];
  const finished = score.some(n => n >= next.config.goal) || clock(next.config, next.tick) === 0;
  const victor = finished && score[0] !== score[1] ? Number(score[1] > score[0]) : null;

  course.watch = [0, 0];
  course.sanctions.push(...resolution.sanctions);

  const last = {
    ...next.last,
    halt: true,
    winner: resolution.scoreDelta[0] > 0 ? 0 : resolution.scoreDelta[1] > 0 ? 1 : null,
    victor,
    reason: resolution.reason,
    score,
    courseStop: { tick: next.tick, sides: [...step.fired], ...resolution },
    course: { kind: 'passivity-stop', events: step.events, observation: obs },
  };

  return {
    ...next,
    score,
    phase: finished ? 'finished' : 'reset',
    victor,
    position: [...CENTER],
    riposteUntil: [null, null],
    threats: [null, null],
    course,
    last,
  };
}
