import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

// 校准语料装载：<dir>/labels.json + <dir>/recordings/<id>.json。
// 只读，绝不回写录像。
export async function pathExists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export function normalizeLabel(raw) {
  if (raw?.kind === 'positive' || raw?.kind === 'negative') return raw;
  if (raw?.type === 'positive' || raw?.type === 'negative') return { ...raw, kind: raw.type };
  if (typeof raw === 'object' && raw.label) return normalizeLabel(raw.label);
  throw new Error('标签须为 {kind:"positive",side,tick} 或 {kind:"negative"}');
}

export async function loadCorpus(dir) {
  const labelsPath = resolve(dir, 'labels.json');
  const labelsDoc = JSON.parse(await readFile(labelsPath, 'utf8'));
  const items = Array.isArray(labelsDoc) ? labelsDoc : labelsDoc.items;
  if (!Array.isArray(items) || items.length === 0) throw new Error(`${labelsPath} 没有标签条目`);
  const corpus = [];
  for (const item of items) {
    const recordingPath = resolve(dir, 'recordings', `${item.id}.json`);
    const doc = JSON.parse(await readFile(recordingPath, 'utf8'));
    corpus.push({ id: item.id, doc, label: normalizeLabel(item.label ?? item) });
  }
  return corpus;
}

// 材料审计：区分“目录不存在 / 缺标签 / 空语料”。
export async function auditPack(dir) {
  const exists = await pathExists(dir);
  if (!exists) return { dir, present: false, reason: '目录缺失' };
  const labelsPath = resolve(dir, 'labels.json');
  if (!(await pathExists(labelsPath))) return { dir, present: true, ready: false, reason: '缺少 labels.json' };
  try {
    const corpus = await loadCorpus(dir);
    return { dir, present: true, ready: true, count: corpus.length,
      positive: corpus.filter(c => c.label.kind === 'positive').length,
      negative: corpus.filter(c => c.label.kind === 'negative').length };
  } catch (error) {
    return { dir, present: true, ready: false, reason: error.message };
  }
}

export async function loadLimits(path) {
  if (!path) return {};
  const raw = JSON.parse(await readFile(path, 'utf8'));
  const { grid, ...limits } = raw;
  return { limits, grid };
}
