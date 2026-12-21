/** Index (0-based) of the segment containing time t. */
export function segmentIndex(t: number, n: number): number {
  return Math.max(0, Math.floor(t / n));
}

export function segmentRange(index: number, n: number): [number, number] {
  return [index * n, (index + 1) * n];
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const rr = String(r).padStart(2, '0');
  return h ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
}
