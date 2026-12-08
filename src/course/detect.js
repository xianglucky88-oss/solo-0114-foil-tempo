import { initial } from '../match/initial.js';
import { round as engineRound } from '../match/round.js';
import { observeBeat } from './observe.js';
import { freshWatch, watchBeat } from './watch.js';

// 录像经过规范化：课程录像每拍给出双方意图；也兼容 [{kind,line}] 的单方移动表
// （此时第二拍由调用方补齐，校准公开包统一使用双意图 beats）。
export function normalizeBeatPairs(doc) {
  if (Array.isArray(doc?.beats)) {
    return doc.beats.map((beat, index) => {
      if (Array.isArray(beat)) return [beat[0], beat[1]];
      if (beat?.intents) return [beat.intents[0], beat.intents[1]];
      if (beat?.student && beat?.partner) return [beat.student, beat.partner];
      throw new Error(`录像第 ${index + 1} 拍缺少双方意图`);
    });
  }
  if (Array.isArray(doc?.moves)) {
    return doc.moves.map(move => [move, null]);
  }
  throw new Error('录像须包含 beats 或 moves');
}

// 离线试判：只用公开经过重放，不回写录像。
// 与 courseRound 共用 observeBeat/watchBeat，保证校对结论就是 live 裁决语义；
// 区别是不跑处罚状态机（校准只关心“第一次该停的选手与拍号”），
// 且每次阈值触发后按“任何停表清双方观望”继续扫描全段，收集全部停表事件。
export function detectTrajectory(doc, cfg) {
  const config = doc.config ?? { ticks: 36, goal: 5, seed: 1 };
  let state = initial(config);
  let watch = freshWatch();
  const stops = [];
  const beats = [];
  const pairs = normalizeBeatPairs(doc);

  for (let i = 0; i < pairs.length; i += 1) {
    const [a, b] = pairs[i];
    if (!a || !b) throw new Error(`录像第 ${i + 1} 拍缺少陪练意图，无法离线试判`);
    if (state.phase === 'finished') break;
    const prevState = state;
    const next = engineRound(state, [a, b]);
    const obs = observeBeat(prevState, next.last.intents, next.last);
    const step = watchBeat(watch, obs, cfg);
    watch = step.watch;
    beats.push({
      tick: next.tick,
      distance: obs.distance,
      officialHalt: obs.officialHalt,
      categories: obs.sides.map(s => s.category),
      watchBefore: watch,
      watchAfter: [...step.watch],
      fired: [...step.fired],
      events: step.events,
      reason: next.last.reason,
    });
    if (step.fired.length) {
      stops.push({ tick: next.tick, sides: [...step.fired], distance: obs.distance });
      watch = freshWatch(); // 停表清双方本轮观望
    }
    state = next;
  }

  return { stops, beats, ticksReplayed: beats.length, finalPhase: state.phase, score: state.score };
}
