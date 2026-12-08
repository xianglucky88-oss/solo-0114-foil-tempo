import { courseRound } from './course-round.js';
import { admissibleIntents, compareIntent, normalizeCourseConfig } from './config.js';

// 陪练选招：只从“可受理动作”中选择本拍意图，在最多两次有效交锋（两拍）内
// 最小化面对学员任何合法应对时的最坏失分。灯、底线、消极处罚全部计入失分；
// 任一拍出现停表（官方裁决或消极停表）即截断，不再规划后续。
//
// 这是确定性 minimax：
//   第 0 拍：陪练 m0 先定；学员任意合法应对 r0（教练限制集合，recover 恒在）；
//   第 1 拍：若首拍未停表，陪练依据首拍公开结果状态 s1 改选 m1，
//            再面对学员任意合法应对 r1，结算到第二拍；
//   叶子值 = 学员侧累计得分增量（命中灯、底线送分、消极处罚送分均已在 score 中）。
// 并列最优按 compareIntent 固定总序决胜，绝不使用随机数，
// 因此同一录像重演时陪练招式一致。

function concededSince(beforeScore, state) {
  return state.score[0] - beforeScore[0];
}

// 单拍最坏失分：给定陪练意图 m 与学员合法应对集合，返回 (最坏失分, 各应对明细)。
function worstOneBeat(state, partnerMove, studentMoves, cfg) {
  let worst = 0; // 不失分也是一种结果
  for (const studentMove of studentMoves) {
    let next;
    try {
      next = courseRound(state, [studentMove, partnerMove], cfg);
    } catch {
      // 可受理集合已按体力过滤；任何意外不可结算应对按“对陪练最不利”计入。
      worst = Math.max(worst, 1);
      continue;
    }
    worst = Math.max(worst, concededSince(state.score, next));
  }
  return worst;
}

// 第二拍改招：在首拍公开结果状态上，选使单拍最坏失分最小的陪练意图。
export function chooseReply(state, cfg) {
  const partnerMoves = admissibleIntents(state, 1, null);
  const studentMoves = admissibleIntents(state, 0, cfg.restrictions);
  let bestMove = partnerMoves[0];
  let bestValue = Infinity;
  for (const move of partnerMoves) {
    const value = worstOneBeat(state, move, studentMoves, cfg);
    if (value < bestValue || (value === bestValue && compareIntent(move, bestMove) < 0)) {
      bestValue = value;
      bestMove = move;
    }
  }
  return { move: bestMove, worstLoss: bestValue };
}

// 本拍主决策：两拍 minimax。
export function partnerChoose(state, rawCfg) {
  const cfg = normalizeCourseConfig(rawCfg ?? state.course?.config ?? {});
  if (state.phase === 'finished') throw new Error('比赛已结束，陪练不再选招');

  const partnerMoves = admissibleIntents(state, 1, null);
  const studentMoves0 = admissibleIntents(state, 0, cfg.restrictions);

  let best = null;
  for (const m0 of partnerMoves) {
    let worst = 0;
    for (const r0 of studentMoves0) {
      let s1;
      try {
        s1 = courseRound(state, [r0, m0], cfg);
      } catch {
        worst = Math.max(worst, 1);
        continue;
      }

      const lossAtFirst = concededSince(state.score, s1);
      // 遇停表即止：首拍任何 halt（灯/底线/消极）或终局都不再展开第二拍。
      if (s1.phase === 'finished' || s1.last.halt) {
        worst = Math.max(worst, lossAtFirst);
        continue;
      }

      // 第二拍可按首拍的公开结果改招；不读任何未公开输入（s1 即全部公开状态）。
      const { move: m1 } = chooseReply(s1, cfg);
      const studentMoves1 = admissibleIntents(s1, 0, cfg.restrictions);
      let branchWorst = lossAtFirst;
      for (const r1 of studentMoves1) {
        let s2;
        try {
          s2 = courseRound(s1, [r1, m1], cfg);
        } catch {
          branchWorst = Math.max(branchWorst, lossAtFirst + 1);
          continue;
        }
        branchWorst = Math.max(branchWorst, concededSince(state.score, s2));
      }
      worst = Math.max(worst, branchWorst);
    }

    if (best === null || worst < best.worstLoss ||
      (worst === best.worstLoss && compareIntent(m0, best.move) < 0)) {
      best = { move: m0, worstLoss: worst };
    }
  }
  return best.move;
}

// 供录像重演一致性核对：重演课程录像时，策略在每个历史状态应给出与记录相同的招式。
export function partnerPolicyAt(state, rawCfg) {
  return partnerChoose(state, rawCfg);
}
