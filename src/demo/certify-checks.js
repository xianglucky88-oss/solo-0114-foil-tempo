import { certify, correctEvidence } from '../certify/certify.js';
import { PLATES } from '../certify/model.js';
import {
  cleanTrial, openCircuitTrial, crossTalkTrial,
  ambiguousDelayTrial, incompleteAcceptanceTrial, unobservedTrial,
} from './certify-scenarios.js';

const summary = result => ({
  certified: result.certified,
  reasons: result.reasons,
  explanations: result.explanations.length,
  fourWays: result.classification.fourWays,
  crossTalk: result.classification.crossTalk,
  delays: result.classification.delays,
  acceptance: result.acceptance.perPlate.map(p => p.passed),
});

export const certifyCases = {
  // 四路合规、无串灯、有成立解释且通过逐板单触验收 -> 签发。
  certClean(ok) {
    const result = certify(cleanTrial());
    ok.equal(result.certified, true);
    ok.equal(result.classification.fourWays, true);
    ok.equal(result.classification.crossTalk, false);
    ok.deepEqual(result.classification.mustEdges.map(e => e.join('->')), PLATES.map((_, i) => `${i}->${i}`));
    ok.equal(result.acceptance.passed, true);
    return summary(result);
  },

  // 断路：板 0 无任何成立接线，拒绝签发；板 0 从未触发，其线路全部未证。
  certOpen(ok) {
    const result = certify(openCircuitTrial());
    ok.equal(result.certified, false);
    ok.ok(result.reasons.some(r => r.includes('四路')));
    ok.ok(result.classification.lines[0].every(x => x.status === 'unproven'));
    ok.equal(result.acceptance.perPlate[0].passed, false);
    return summary(result);
  },

  // 串灯：板 0 除对应灯 0 外还必接灯 1，四路不合规。
  certCrossTalk(ok) {
    const result = certify(crossTalkTrial());
    ok.equal(result.certified, false);
    ok.equal(result.classification.crossTalk, true);
    ok.equal(result.classification.lines[0][1].status, 'must');
    ok.equal(result.classification.fourWays, false);
    return summary(result);
  },

  // 延迟多解：同版证据下 0 号板延迟 [4,6] 均成立，仍可签发。
  certAmbiguousDelay(ok) {
    const result = certify(ambiguousDelayTrial());
    ok.equal(result.certified, true);
    ok.deepEqual(result.classification.delays[0], [4, 5, 6]);
    ok.ok(result.explanations.length >= 3);
    return summary(result);
  },

  // 独立验收窗口不全：即使能解也不签发。
  certIncompleteAcceptance(ok) {
    const result = certify(incompleteAcceptanceTrial());
    ok.equal(result.certified, false);
    ok.ok(result.reasons.some(r => r.includes('独立验收')));
    ok.equal(result.acceptance.perPlate[0].passed, false);
    return summary(result);
  },

  // 未观测处未知：不参与约束，不影响签发。
  certUnobserved(ok) {
    const result = certify(unobservedTrial());
    ok.equal(result.certified, true);
    return summary(result);
  },

  // 证据更正：仅作废被更正记录中可能被该触板改动的灯观察，其它试验记录保留；冲突时仍待判。
  certCorrect(ok) {
    const first = certify(cleanTrial());
    const ledger = { records: first.records, classification: first.classification };
    const correction = {
      record: {
        id: 'fix-0',
        presses: [{ plate: 0, at: 10 }],
        // 冲突补证：声称灯 0 在 t=18 亮（延迟 8），与原延迟 5 矛盾，且非全时段验收记录。
        windows: [
          { light: 0, from: 18, to: 18, lit: true },
          { light: 1, from: 10, to: 110, lit: false },
        ],
      },
    };
    const out = correctEvidence(ledger, correction);
    // 板 0 只可能驱动灯 0，因此所有作废观察都必须是灯 0，且仅限被更正的那一条记录。
    ok.ok(out.voided.length > 0);
    ok.ok(out.voided.every(v => v.light === 0 && v.recordId === 'acc-0'));
    // 其它独立试验记录（acc-1/2/3、multi）原样保留，无作废。
    for (const record of out.records.filter(r => r.id !== 'acc-0')) {
      ok.ok(record.windows.every(w => !w.voided));
    }
    // 原逐板验收记录被替代而新记录非全时段 -> 独立验收不再通过，仍待判。
    ok.equal(out.recheck.certified, false);
    ok.equal(out.pending, true);
    return { pending: out.pending, voided: out.voided.length, reissued: out.recheck.certified };
  },

  // 兼容补证：更正同时补齐全灯全时段的逐板单触记录，重新核对后可重签，原拍再结算。
  certReissue(ok) {
    const first = certify(cleanTrial());
    const ledger = { records: first.records, classification: first.classification };
    const pressAt = 10;
    const windows = [];
    for (let light = 0; light < 4; light++) {
      if (light === 0) {
        windows.push({ light, from: 10, to: 14, lit: false });
        windows.push({ light, from: 15, to: 15, lit: true });
        windows.push({ light, from: 16, to: 110, lit: false });
      } else {
        windows.push({ light, from: pressAt, to: pressAt + 100, lit: false });
      }
    }
    const out = correctEvidence(ledger, { record: { id: 'fix-0-full', presses: [{ plate: 0, at: pressAt }], windows } });
    ok.ok(out.voided.every(v => v.recordId === 'acc-0'));
    ok.equal(out.recheck.certified, true);
    ok.equal(out.pending, false);
    return { pending: out.pending, voided: out.voided.length, reissued: out.recheck.certified };
  },
};
