import { CENTER } from '../match/rules.js';

// 课程运行态：在正式比赛状态之外，额外持有观望计数与消极处罚履历。
// 正式比分/时限仍由 src/match 的权威结算负责；课程只追加消极停表与处罚。
export function freshCourseState(cfg) {
  return {
    config: cfg,
    watch: [0, 0],
    warned: [false, false],   // 消极初犯警告是否已发
    offenses: [0, 0],         // 已确认的消极停表次数（含初犯）
    sanctions: [],            // 处罚流水（只读履历）
  };
}

const sideName = side => side === 0 ? '我方' : '对手';

// 依据本拍达到门槛的责任方集合 fired 裁决处罚。
// 规则（题面）：消极初犯警告；单方再犯送一分；双方同拍再犯不送分。
// 混合情形（一方初犯、一方再犯同拍）题面未明示，按“不构成单方再犯”处理：
// 初犯方警告，再犯方本拍不送分。
export function resolveSanctions(course, fired, tick) {
  const scoreDelta = [0, 0];
  const sanctions = [];
  const firstOffenders = fired.filter(side => !course.warned[side]);
  const repeatOffenders = fired.filter(side => course.warned[side]);

  // 初犯一律先警告（警告标志落账，影响后续再犯判定）。
  for (const side of firstOffenders) {
    course.warned[side] = true;
    course.offenses[side] += 1;
    sanctions.push({ tick, type: 'warning', side });
  }

  // 本拍触发者全部是初犯：单方警告或双方各警告，均不送分。
  if (repeatOffenders.length === 0) {
    if (fired.length === 1) {
      return {
        scoreDelta, sanctions,
        reason: `${sideName(fired[0])}消极初犯，予以警告`,
      };
    }
    sanctions.push({ tick, type: 'mutual-first-warning', sides: [...fired] });
    return { scoreDelta, sanctions, reason: '双方同拍消极初犯，各予警告' };
  }

  // 本拍触发者全部是再犯。
  if (repeatOffenders.length === fired.length) {
    if (fired.length === 1) {
      // 单方再犯：送一分给对手。
      const side = fired[0];
      course.offenses[side] += 1;
      const awardedTo = 1 - side;
      scoreDelta[awardedTo] += 1;
      sanctions.push({ tick, type: 'penalty-point', side, awardedTo });
      return {
        scoreDelta, sanctions,
        reason: side === 0 ? '我方消极再犯，对手得一分' : '对手消极再犯，我方得一分',
      };
    }
    // 双方同拍再犯：不送分。
    for (const side of fired) course.offenses[side] += 1;
    sanctions.push({ tick, type: 'mutual-repeat-no-point', sides: [...fired] });
    return { scoreDelta, sanctions, reason: '双方同拍消极再犯，不送分' };
  }

  // 混合：同拍双方触发，其中一人初犯、一人再犯。
  for (const side of repeatOffenders) course.offenses[side] += 1;
  sanctions.push({ tick, type: 'mixed-joint-no-point', sides: [...fired], repeatSide: [...repeatOffenders] });
  return { scoreDelta, sanctions, reason: '双方同拍消极停表（含初犯），本拍不送分' };
}

export { CENTER };
