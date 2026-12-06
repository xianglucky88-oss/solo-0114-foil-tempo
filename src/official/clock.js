export function clock(config, tick) {
  return Math.max(0, config.ticks - tick);
}
