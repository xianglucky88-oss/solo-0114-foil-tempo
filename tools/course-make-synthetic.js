// 合成自检语料生成器：用本仓权威引擎把“人工编排的经过脚本”落成录像 JSON，
// 标签由脚本的编排意图显式给出（不是用待校探测器反推），
// 再用 planted 门槛 (D0=3.0, K0=3) 的探测器自检脚本与标签一致。
//
// 注意：这只是校准/留验流水线的端到端自检数据，不是题面所说的公开录像/封存留验。
// 真实材料应放入 course-data/public 与 course-data/sealed（见 course-data/README.md）。
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectTrajectory } from '../src/course/detect.js';
import { normalizeCourseConfig } from '../src/course/config.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const outRoot = process.argv[2] ? resolve(process.argv[2]) : resolve(root, 'course-data/synthetic');
const PLANTED = normalizeCourseConfig({ distance: 3.0, beats: 3 });

const H = 'high';
const L = 'low';
const mv = (kind, line = H) => ({ kind, line });

// 每个场景：id、作者意图标签、逐拍双方意图（side0=学员位，side1=陪练位）。
// 几何/裁决全部由 src/match 引擎真实结算；这里只负责编排。
const PUBLIC_SCENARIOS = [
  {
    id: 'pub-pos-p1-s0-tick3',
    label: { kind: 'positive', side: 0, tick: 3 },
    note: 's0 连续观望三拍（进步/整备/格挡）；s1 第三拍刺击被 s0 同线格挡，攻击中断 s1 计数',
    beats: [
      [mv('advance'), mv('recover')],
      [mv('recover'), mv('parry')],
      [mv('parry'), mv('thrust')],
    ],
  },
  {
    id: 'pub-pos-p2-s1-tick4',
    label: { kind: 'positive', side: 1, tick: 4 },
    note: 's1 计数中含一次拒招退步（不推进），第四拍整备凑满 K；s0 第二拍刺击被挡中断',
    beats: [
      [mv('advance'), mv('advance')],
      [mv('thrust'), mv('parry')],
      [mv('recover'), mv('retreat')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'pub-pos-p3-s0-tick4-whiff',
    label: { kind: 'positive', side: 0, tick: 4 },
    note: '开局拍末超距清计数；s0 一次空挥（counter 够不到 d=3）不算主动，第四拍累计到 K',
    beats: [
      [mv('recover'), mv('recover')],
      [mv('advance'), mv('recover')],
      [mv('counter'), mv('recover')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'pub-pos-p4-s0-tick4-retreat-carve',
    label: { kind: 'positive', side: 0, tick: 4 },
    note: '第三拍 s0 拒招退步（不推进）；s1 刺击仅因 s0 退避落空，按真实机会中断 s1；s0 第四拍整备停表',
    beats: [
      [mv('advance'), mv('advance')],
      [mv('recover'), mv('recover')],
      [mv('retreat'), mv('thrust')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'pub-pos-p6-mutual-tick4',
    label: { kind: 'positive', side: 0, tick: 4 },
    note: '双方同拍凑满 K（互停）；标注责任选手取 s0，事件 sides 应同时含 0 与 1',
    beats: [
      [mv('recover'), mv('recover')],
      [mv('advance'), mv('advance')],
      [mv('recover'), mv('recover')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'pub-neg-n1-parry-chain',
    label: { kind: 'negative' },
    note: '连续格挡-刺击交换，攻击方每次真实机会被挡仍中断，双方计数始终低于 K',
    beats: [
      [mv('advance'), mv('advance')],
      [mv('thrust'), mv('parry')],
      [mv('parry'), mv('thrust')],
      [mv('thrust'), mv('parry')],
      [mv('parry'), mv('thrust')],
      [mv('thrust'), mv('parry')],
    ],
  },
  {
    id: 'pub-neg-n2-distance-breaks',
    label: { kind: 'negative' },
    note: '多次拍末超距中断清计数；仅中段两拍间距 2，随后双退步再次超距',
    beats: [
      [mv('recover'), mv('recover')],
      [mv('retreat'), mv('retreat')],
      [mv('advance'), mv('advance')],
      [mv('advance'), mv('advance')],
      [mv('recover'), mv('recover')],
      [mv('retreat'), mv('retreat')],
    ],
  },
  {
    id: 'pub-neg-n3-distance-and-exchange',
    label: { kind: 'negative' },
    note: '观望两拍后双退步超距清计数，再两拍逼近，末拍双退步再次超距；计数始终低于 K',
    beats: [
      [mv('advance'), mv('recover')],
      [mv('recover'), mv('recover')],
      [mv('retreat'), mv('retreat')],
      [mv('advance'), mv('advance')],
      [mv('recover'), mv('recover')],
      [mv('retreat'), mv('retreat')],
    ],
  },
];

const SEALED_SCENARIOS = [
  {
    id: 'seal-pos-s1-tick5',
    label: { kind: 'positive', side: 1, tick: 5 },
    note: '留验正例：格挡交换重置 s1 一次；两次拒招退步（各由 s0 进步贴住、拍末 d=3）不推进；第五拍 s1 格挡累计到 K',
    beats: [
      [mv('advance'), mv('recover')],
      [mv('thrust'), mv('parry')],
      [mv('advance'), mv('retreat')],
      [mv('advance'), mv('retreat')],
      [mv('thrust'), mv('parry')],
    ],
  },
  {
    id: 'seal-pos-s0-tick3-late-window',
    label: { kind: 'positive', side: 0, tick: 3 },
    note: '留验正例：两拍逼近后第三拍 s0 仅做格挡即达 K；s1 同拍攻击被挡重置',
    beats: [
      [mv('advance', L), mv('advance', L)],
      [mv('advance', L), mv('recover', L)],
      [mv('parry', L), mv('thrust', L)],
    ],
  },
  {
    id: 'seal-pos-mutual-tick3',
    label: { kind: 'positive', side: 1, tick: 3 },
    note: '留验双方同拍：标注 s1；首拍 d=3 在界内，随后两拍整备使双方到 K',
    beats: [
      [mv('advance'), mv('recover')],
      [mv('recover'), mv('recover')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'seal-neg-n1-riposte-ish',
    label: { kind: 'negative' },
    note: '留验负例：弓步/刺击与格挡交替，每次攻击都有真实机会并中断攻击者',
    beats: [
      [mv('advance'), mv('advance')],
      [mv('lunge'), mv('parry')],
      [mv('parry'), mv('lunge')],
      [mv('lunge'), mv('parry')],
      [mv('parry'), mv('thrust')],
      [mv('thrust'), mv('parry')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'seal-neg-n2-whiff-then-attack',
    label: { kind: 'negative' },
    note: '留验负例：一次空挥累计一拍，下一拍即被挡攻击重置，计数永不达 K',
    beats: [
      [mv('recover'), mv('recover')],
      [mv('advance'), mv('advance')],
      [mv('counter'), mv('recover')],
      [mv('thrust'), mv('parry')],
      [mv('parry'), mv('thrust')],
      [mv('recover'), mv('recover')],
    ],
  },
  {
    id: 'seal-neg-n3-official-lamp-end',
    label: { kind: 'negative' },
    note: '留验负例：前四拍格挡交替把双方计数压在 K 下，第五拍 s0 有效刺击直接亮灯停表（灯优先，不计消极）',
    beats: [
      [mv('advance'), mv('advance')],
      [mv('thrust'), mv('parry')],
      [mv('parry'), mv('thrust')],
      [mv('advance'), mv('recover')],
      [mv('thrust'), mv('recover')],
    ],
  },
];

function toDocument(scenario, seedBase) {
  return {
    version: 2,
    id: scenario.id,
    config: { seed: seedBase, ticks: 60, goal: 5 },
    note: scenario.note,
    beats: scenario.beats.map(([student, partner]) => ({ intents: [student, partner] })),
  };
}

// 自检：planted 门槛下探测器第一次停表必须与作者标签一致。
function selfCheck(scenarios, packName) {
  const failures = [];
  for (const sc of scenarios) {
    const doc = toDocument(sc, 1000 + scenarios.indexOf(sc));
    const det = detectTrajectory(doc, PLANTED);
    const first = det.stops[0] ?? null;
    const lab = sc.label;
    let ok;
    if (lab.kind === 'negative') ok = det.stops.length === 0;
    else ok = first && first.tick === lab.tick && first.sides.includes(lab.side);
    console.log(`[${packName}] ${sc.id}: detector=${first ? `${JSON.stringify(first)} (all=${det.stops.length})` : 'none'} label=${JSON.stringify(lab)} ${ok ? 'OK' : 'MISMATCH'}`);
    if (!ok) {
      failures.push({ id: sc.id, label: lab, stops: det.stops, beats: det.beats.map(b => ({ tick: b.tick, d: b.distance, cats: b.categories, watch: b.watchAfter, fired: b.fired, reason: b.reason })) });
    }
  }
  return failures;
}

async function writePack(dir, scenarios, seedBase) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(resolve(dir, 'recordings'), { recursive: true });
  const items = [];
  for (let i = 0; i < scenarios.length; i += 1) {
    const sc = scenarios[i];
    const doc = toDocument(sc, seedBase + i);
    await writeFile(resolve(dir, 'recordings', `${sc.id}.json`), JSON.stringify(doc, null, 2) + '\n', 'utf8');
    items.push({ id: sc.id, label: sc.label, note: sc.note });
  }
  await writeFile(resolve(dir, 'labels.json'), JSON.stringify({ version: 1, items }, null, 2) + '\n', 'utf8');
}

const limits = {
  maxFalseStopEvents: 0,
  maxMissedLabels: 0,
  maxTimingErrorTicks: 0,
  maxSideErrors: 0,
};

await mkdir(outRoot, { recursive: true });
const publicFailures = selfCheck(PUBLIC_SCENARIOS, 'public');
const sealedFailures = selfCheck(SEALED_SCENARIOS, 'sealed');
if (publicFailures.length || sealedFailures.length) {
  await writeFile(resolve(outRoot, 'selfcheck-failures.json'), JSON.stringify({ publicFailures, sealedFailures }, null, 2) + '\n');
  console.error('合成语料自检未通过，已写出 selfcheck-failures.json');
  process.exit(1);
}

await writePack(resolve(outRoot, 'public'), PUBLIC_SCENARIOS, 20260101);
await writePack(resolve(outRoot, 'sealed'), SEALED_SCENARIOS, 20260202);
await writeFile(resolve(outRoot, 'limits.json'), JSON.stringify(limits, null, 2) + '\n');
console.log(`合成自检语料已写入 ${outRoot}（public ${PUBLIC_SCENARIOS.length} 条 / sealed ${SEALED_SCENARIOS.length} 条，planted D=3.0 K=3）`);
