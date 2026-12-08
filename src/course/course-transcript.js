import { initial } from '../match/initial.js';
import { intent } from '../match/options.js';
import { normalizeCourseConfig } from './config.js';
import { courseRound } from './course-round.js';
import { partnerChoose } from './sparring.js';

export const COURSE_RECORD_VERSION = 2;

// 开一节主动交锋课：config 是正式赛制（时钟拍数/目标分/种子），
// course 是本课门槛与教练限制。
export function createCourseSession({ config = {}, course = {} } = {}) {
  const courseCfg = normalizeCourseConfig(course);
  const state = initial(config);
  const doc = {
    version: COURSE_RECORD_VERSION,
    course: {
      distance: courseCfg.distance,
      beats: courseCfg.beats,
      restrictions: courseCfg.restrictions ? {
        kinds: [...courseCfg.restrictions.kinds],
        lines: [...courseCfg.restrictions.lines],
      } : null,
      sparring: courseCfg.sparring,
    },
    config: state.config,
    beats: [],
  };
  return { state, doc, cfg: courseCfg, steps: [] };
}

// 学员拍：先由确定性 minimax 陪练定本拍，再双方同时结算。
// 学员意图仍经 intent() 校验；教练限制在 UI/调用侧保证，recover 恒可受理。
export function studentAct(session, rawStudentIntent) {
  const student = intent(rawStudentIntent);
  const partner = partnerChoose(session.state, session.cfg);
  const state = courseRound(session.state, [student, partner], session.cfg);
  session.state = state;
  session.steps.push(state.last);
  session.doc.beats.push({ student: { ...student }, partner: { ...partner } });
  return state;
}

function beatPair(beat, index) {
  if (Array.isArray(beat)) return [intent(beat[0]), intent(beat[1])];
  if (beat?.student && beat?.partner) return [intent(beat.student), intent(beat.partner)];
  if (beat?.intents) return [intent(beat.intents[0]), intent(beat.intents[1])];
  if (beat?.move) return [intent(beat.move), null]; // 单方录像：陪练由策略重演
  throw new Error(`课目录像第 ${index + 1} 拍格式无法识别`);
}

// 课目录像按当局规则重演裁决、比分与陪练招式：
//  - v2 双意图 beat：直接按记录的双方招式经 courseRound 重演（陪练招式以录像为准）；
//  - 仅学员 moves 的课目录像：用同一确定性 minimax 策略重算陪练招式，
//    并列选招固定总序，重演结果与录制时一致。
// 旧版 version:1 录像不走这里，仍由 src/training/transcript.js 的原赛制重演。
export function replayCourse(document) {
  if (document?.version !== COURSE_RECORD_VERSION) {
    throw new Error('非主动交锋课录像（version 应为 2）；旧录像请使用原 replay');
  }
  const cfg = normalizeCourseConfig(document.course ?? {});
  let state = initial(document.config);
  const steps = [];
  const record = {
    version: COURSE_RECORD_VERSION,
    course: {
      distance: cfg.distance,
      beats: cfg.beats,
      restrictions: cfg.restrictions ? { kinds: [...cfg.restrictions.kinds], lines: [...cfg.restrictions.lines] } : null,
      sparring: cfg.sparring,
    },
    config: state.config,
    beats: [],
  };

  const rawBeats = Array.isArray(document.beats) ? document.beats
    : Array.isArray(document.moves) ? document.moves.map(move => ({ move }))
    : null;
  if (!rawBeats) throw new Error('课目录像须包含 beats 或 moves');

  for (let i = 0; i < rawBeats.length; i += 1) {
    if (state.phase === 'finished') break;
    const [studentRaw, partnerRaw] = beatPair(rawBeats[i], i);
    const student = studentRaw;
    let partner = partnerRaw;
    if (!partner) partner = partnerChoose(state, cfg);
    state = courseRound(state, [student, partner], cfg);
    steps.push(state.last);
    record.beats.push({ student: { ...student }, partner: { ...partner } });
  }

  return { state, steps, record };
}

// 不修改输入文档的深拷贝式读取（校准/审计用）。
export function courseDocumentSummary(doc) {
  return {
    version: doc?.version,
    ticks: doc?.config?.ticks,
    goal: doc?.config?.goal,
    beats: Array.isArray(doc?.beats) ? doc.beats.length : Array.isArray(doc?.moves) ? doc.moves.length : 0,
    course: doc?.course ?? null,
  };
}
