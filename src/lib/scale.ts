// Round tick values, and the padded range of some values, for the figures' axes and color scales.

/** About `count` evenly spaced, round tick values covering [min, max]. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) return [min];
  const span = max - min;
  const rough = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((candidate) => candidate >= rough) ?? 10 * power;
  const first = Math.ceil(min / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let value = first; value <= max + step * 1e-9; value += step) ticks.push(Number(value.toPrecision(12)));
  return ticks;
}

/** The [min, max] of the finite (and, for a log axis, positive) values, padded by `pad`. */
export function extent(values: readonly number[], { log = false, pad = 0.05 } = {}): [number, number] | null {
  const kept = values.filter((value) => Number.isFinite(value) && (!log || value > 0));
  if (kept.length === 0) return null;
  let min = Math.min(...kept);
  let max = Math.max(...kept);
  if (log) {
    if (min === max) return [min / 2, max * 2];
    const factor = 1 + pad * 10;
    return [min / factor, max * factor];
  }
  if (min === max) {
    min -= Math.abs(min) * 0.1 || 1;
    max += Math.abs(max) * 0.1 || 1;
  }
  const padding = (max - min) * pad;
  return [min - padding, max + padding];
}
