export function targetAt(intent) {
  if (intent.kind === 'lunge' || intent.kind === 'thrust') return intent.line === 'high' ? 'high-open' : 'low-open';
  return 'open';
}
export function onTarget(line, target) {
  return target === 'open' || target === `${line}-open`;
}
