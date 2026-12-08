// 主动交锋课门槛校准/留验命令行。
//
// 用法：
//   node tools/course-calibrate.js audit
//       审计默认材料槽 course-data/public 与 course-data/sealed。
//   node tools/course-calibrate.js run --public DIR --sealed DIR
//       [--limits limits.json] [--out decision.json]
//       仅用公开校对集选型，再对封存留验集一次性复核；写出决策 JSON。
//
// 选型只读取公开经过与公开标签；留验标签只在最终 validate 阶段读取，
// 不参与网格搜索；本工具不修改任何录像文件。
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decideCourseThreshold, selectThreshold, validateThreshold } from '../src/course/calibrate.js';
import { DISTANCE_GRID, BEATS_GRID } from '../src/course/config.js';
import { auditPack, loadCorpus, loadLimits } from './course-data.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) args[key] = true;
      else { args[key] = next; i += 1; }
    } else args._.push(token);
  }
  return args;
}

function printGridTable(selection, limit = 12) {
  const rows = [...selection.table].sort((a, b) =>
    Number(b.feasible) - Number(a.feasible) || a.errors - b.errors ||
    a.maxTimingErrorTicks - b.maxTimingErrorTicks ||
    a.candidate.distance - b.candidate.distance || a.candidate.beats - b.candidate.beats);
  console.log('\n候选网格（前若干）：');
  console.log('D(距离)  K(观望拍)  合限  错误数  最大偏差  误停事件  漏停  侧错');
  for (const e of rows.slice(0, limit)) {
    const m = e.publicMetrics;
    console.log(
      `${String(e.candidate.distance).padStart(5)}  ${String(e.candidate.beats).padStart(3)}  ` +
      `${e.feasible ? 'PASS' : 'fail'}  ${String(e.errors).padStart(6)}  ${String(e.maxTimingErrorTicks).padStart(6)}  ` +
      `${String(m.falseStopEvents).padStart(8)}  ${String(m.missedLabels).padStart(4)}  ${String(m.sideErrors).padStart(4)}`);
  }
  const feasibleCount = selection.table.filter(e => e.feasible).length;
  console.log(`合限候选 ${feasibleCount}/${selection.table.length}；网格 D=[${DISTANCE_GRID.join(',')}] K=[${BEATS_GRID.join(',')}]`);
}

async function cmdAudit() {
  const publicDir = resolve(root, 'course-data/public');
  const sealedDir = resolve(root, 'course-data/sealed');
  const packs = { public: await auditPack(publicDir), sealed: await auditPack(sealedDir) };
  const ready = packs.public.ready && packs.sealed.ready;
  const decision = {
    generatedAt: new Date().toISOString(),
    command: 'audit',
    status: ready ? 'materials-ready' : 'insufficient-materials',
    rule: '材料不足或未过留验时，沿用原赛制（src/match 原规则与 version:1 录像重放不变）',
    packs,
  };
  await writeFile(resolve(root, 'course-decision.json'), JSON.stringify(decision, null, 2) + '\n');
  console.log(JSON.stringify(decision, null, 2));
  if (!ready) {
    console.log('\n结论：未发现齐全的公开标注录像与封存留验组（或缺标签）。按题面兜底条款，' +
      '本课门槛不予启用，线上沿用原赛制；课程规则引擎与校准工具已就绪，放入材料后运行 `npm run course:calibrate`。');
  }
}

async function cmdRun(args) {
  const publicDir = resolve(args.public ?? resolve(root, 'course-data/public'));
  const sealedDir = resolve(args.sealed ?? resolve(root, 'course-data/sealed'));
  const outPath = resolve(args.out ?? resolve(root, 'course-decision.json'));
  const { limits, grid } = args.limits ? await loadLimits(resolve(args.limits)) : { limits: {}, grid: null };
  const options = { limits };
  if (grid?.distances) options.distances = grid.distances;
  if (grid?.beats) options.beats = grid.beats;

  const publicAudit = await auditPack(publicDir);
  const sealedAudit = await auditPack(sealedDir);
  if (!publicAudit.ready || !sealedAudit.ready) {
    const decision = {
      generatedAt: new Date().toISOString(),
      command: 'run',
      status: 'insufficient-materials',
      rule: '材料不足，沿用原赛制',
      packs: { public: publicAudit, sealed: sealedAudit },
    };
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, JSON.stringify(decision, null, 2) + '\n');
    console.log(JSON.stringify(decision, null, 2));
    return;
  }

  const publicCorpus = await loadCorpus(publicDir);
  const sealedCorpus = await loadCorpus(sealedDir);

  // 显式分阶段：选型不见留验；留验只评估一次选定门槛。
  const selection = selectThreshold(publicCorpus, options);
  console.log(`\n== 校对集 ${publicDir}（${publicCorpus.length} 条）==`);
  printGridTable(selection);
  if (selection.status !== 'candidate-found') {
    const decision = { generatedAt: new Date().toISOString(), status: 'no-public-candidate', selection };
    await writeFile(outPath, JSON.stringify(decision, null, 2) + '\n');
    console.log('\n校对集没有任何候选满足合限，按兜底条款沿用原赛制。');
    return;
  }
  console.log(`\n选定门槛：允许交锋距离 D=${selection.chosen.distance}，连续观望拍数 K=${selection.chosen.beats}`);

  const validation = validateThreshold(sealedCorpus, selection.chosen, limits);
  console.log(`\n== 留验集 ${sealedDir}（${sealedCorpus.length} 条，一次性复核）==`);
  console.log(JSON.stringify(validation.metrics, null, 2));
  console.log('门限核对：', JSON.stringify(validation.gate.checks, null, 2));
  if (validation.timing.length) console.log('早晚偏差：', JSON.stringify(validation.timing));

  const decision = decideCourseThreshold(publicCorpus, sealedCorpus, options);
  // decideCourseThreshold 内部会重算一次；这里以分阶段结果为准并附上完整表。
  const artifact = {
    generatedAt: new Date().toISOString(),
    status: validation.status === 'holdout-passed' ? 'adopted' : 'holdout-failed',
    adopted: validation.status === 'holdout-passed',
    threshold: selection.chosen,
    limits: selection.limits,
    public: { metrics: selection.table.find(e => e.key === selection.chosen.key)?.publicMetrics },
    sealed: validation.metrics,
    gate: validation.gate,
    feasibleCandidates: selection.feasible.map(e => e.candidate),
    gridTable: selection.table.map(e => ({ candidate: e.candidate, feasible: e.feasible, errors: e.errors, maxTimingErrorTicks: e.maxTimingErrorTicks, publicMetrics: e.publicMetrics })),
    note: validation.status === 'holdout-passed'
      ? '校对与留验均合限，可在课程配置中启用该门槛；原赛制与旧录像不受影响。'
      : '留验未过限，按题面沿用原赛制，不得启用该门槛。',
  };
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(artifact, null, 2) + '\n');
  console.log(`\n决策已写入 ${outPath}：${artifact.status}`);
}

const args = parseArgs(process.argv.slice(2));
const command = args._[0] ?? 'audit';
if (command === 'audit') await cmdAudit();
else if (command === 'run') await cmdRun(args);
else {
  console.error('未知子命令。可用：audit | run');
  process.exit(2);
}
