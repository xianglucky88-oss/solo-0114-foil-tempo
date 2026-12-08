import { element, field } from './common/dom.js';
import { showNotice, handle } from './common/notice.js';
import { certify } from '../src/certify/certify.js';
import { createCertifiedBout, playBeat, settlePending } from '../src/certify/replay.js';
import { cleanTrial, ambiguousDelayTrial } from '../src/demo/certify-scenarios.js';
import { drawRecord } from './view/record.js';
import { drawScoreboard } from './view/scoreboard.js';
import { drawPiste } from './view/piste.js';

// 认证判灯器演示：开剑前核验签发，实战中区分必入/可能入窗，分歧冻结待判。
let demo = null;

function buildBout(makeCert, label) {
  const certification = makeCert();
  if (!certification.certified) {
    showNotice(`${label}未通过签发：${certification.reasons.join('；')}`, true);
    return;
  }
  demo = createCertifiedBout(
    { ticks: 36, goal: 5, seed: 31 },
    { ...certification, id: label },
    { position: [6, 8] },
  );
  render(`${label}已签发，可开剑（延迟：${certification.classification.delays.map(d => `[${d.join(',')}]`).join(' ')}）`);
}

function render(message) {
  if (!demo) return;
  drawPiste(demo.state);
  drawScoreboard(demo.state);
  const steps = demo.journal.map(entry =>
    entry.status === 'pending' ? demo.state.frozen : demo.state.last).filter(Boolean);
  drawRecord(steps);
  showNotice(message);
}

function step(left, right) {
  if (!demo) { showNotice('请先签发判灯器', true); return; }
  playBeat(demo, left, right);
  if (demo.state.phase === 'frozen') render('裁决分歧，已冻结拍前状态，拒收新招');
  else render('已裁决本拍');
}

export function mountCertifiedDemo() {
  const host = field('cert-demo');
  const buttons = [
    ['cert-clean', '签发合规判灯器', () => buildBout(() => certify(cleanTrial()), '开剑版')],
    ['cert-ambiguous', '签发延迟多解判灯器', () => buildBout(() => certify(ambiguousDelayTrial()), '多解版')],
    ['cert-thrust', '我方直刺·对手整备', () => step({ kind: 'thrust', line: 'high' }, { kind: 'recover', line: 'high' })],
    ['cert-double', '双方抢刺', () => step({ kind: 'counter', line: 'high' }, { kind: 'counter', line: 'high' })],
    ['cert-settle', '补证解冻结算', () => {
      if (!demo || demo.state.phase !== 'frozen') { showNotice('当前无待判拍', true); return; }
      settlePending(demo, { ...certify(cleanTrial()), id: '补证版' });
      render('补证通过，原拍已结算（仅一次）');
    }],
  ];
  for (const [id, text, onClick] of buttons) {
    const button = element('button', text, { type: 'button' });
    button.id = id;
    button.addEventListener('click', handle(onClick));
    host.append(button);
  }
}
