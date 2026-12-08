// 同版核验与签发：四路合规、无串灯、有成立解释、全部解释通过独立验收才签发。
// 开剑前未通过一律拒绝开剑；延迟可有多解；核验与换线不计比赛。
import { PLATES, LIGHTS } from './model.js';
import { normalizeTrial } from './trial.js';
import { solveExplanations } from './solver.js';
import { classify, plateMayDriveLight } from './classify.js';
import { independentAcceptance } from './acceptance.js';

export function certify(rawRecords, options = {}) {
  const records = normalizeTrial(rawRecords);
  const { explanations, capped } = solveExplanations(records);
  const classification = classify(explanations);
  const acceptance = independentAcceptance(records, explanations, options.dmax);

  const reasons = [];
  if (explanations.length === 0) reasons.push('无成立解释');
  if (!classification.fourWays) reasons.push('四路不合规或存在串灯/断路');
  if (!acceptance.passed) reasons.push('独立验收未通过');
  if (capped) reasons.push('解释枚举触顶，结论不完整');

  const certified = reasons.length === 0;
  return {
    certified,
    reasons,
    capped,
    records,
    explanations,
    classification,
    acceptance,
    // 签发线路：板 -> 对应灯；签发延迟为全部成立延迟（可能多解）。
    wiring: certified ? PLATES.map(plate => plate) : null,
  };
}

// 证据更正台账：同版补证须重新核对签发。
// 仅当被更正的旧记录触发过可能改动该灯的触板时，才作废该次对该灯的观察；
// 其它独立试验记录不受影响，未作废观察保留。
export function correctEvidence(ledger, correction) {
  const record = normalizeTrial([correction.record])[0];
  const triggerPlates = new Set(record.presses.map(p => p.plate));
  // 更正只替代与新记录同触板集合、同触发时刻的那一条（批）旧记录。
  const samePress = prior => {
    if (prior.presses.length !== record.presses.length) return false;
    return record.presses.every(np =>
      prior.presses.some(pp => pp.plate === np.plate && pp.at === np.at));
  };
  const voided = [];
  const supersededKeys = new Set();
  for (const prior of ledger.records) {
    if (!samePress(prior)) continue;
    for (const w of prior.windows) {
      const mayChange = [...triggerPlates].some(plate =>
        plateMayDriveLight(ledger.classification, plate, w.light));
      if (mayChange) {
        voided.push({ recordId: prior.id, light: w.light, from: w.from, to: w.to });
        supersededKeys.add(`${prior.id}:${w.light}:${w.from}:${w.to}`);
      }
    }
  }
  // 未作废观察原样保留；被更正的旧记录移出有效证据集，仅留审计副本（voided 标记）。
  const supersededRecordIds = new Set(voided.map(v => v.recordId));
  const audit = ledger.records
    .filter(prior => supersededRecordIds.has(prior.id))
    .map(prior => ({
      ...prior,
      windows: prior.windows.map(w => {
        const key = `${prior.id}:${w.light}:${w.from}:${w.to}`;
        return supersededKeys.has(key) ? { ...w, lit: null, voided: true } : w;
      }),
    }));
  const retained = ledger.records.filter(prior => !supersededRecordIds.has(prior));
  const nextRecords = [...retained, record];
  const recheck = certify(nextRecords);
  return {
    records: nextRecords,
    audit,
    voided,
    recheck,
    // 冲突或失去资格时仍待判。
    pending: !recheck.certified,
  };
}

export { PLATES, LIGHTS };
