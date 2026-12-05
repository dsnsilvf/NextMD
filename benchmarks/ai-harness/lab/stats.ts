/** Small, dependency-free statistics for screening experiments. Intervals are descriptive, not significance claims. */
export const wilson = (k: number, n: number, z = 1.96): [number, number] => { if (!n) return [0, 1]; const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [Math.max(0, c - h), Math.min(1, c + h)]; };
/** Newcombe hybrid-score interval for the difference of two independent proportions (p2 − p1). */
export function diffCI(k1: number, n1: number, k2: number, n2: number): { diff: number; lo: number; hi: number } {
  const p1 = n1 ? k1 / n1 : 0, p2 = n2 ? k2 / n2 : 0, [l1, u1] = wilson(k1, n1), [l2, u2] = wilson(k2, n2), d = p2 - p1;
  return { diff: d, lo: d - Math.sqrt((p2 - l2) ** 2 + (u1 - p1) ** 2), hi: d + Math.sqrt((u2 - p2) ** 2 + (p1 - l1) ** 2) };
}
/** Paired comparison per (scenario, sample) cell: discordant counts (b = only first passes, c = only second passes); exact two-sided sign-test p, reported as a number, never as a verdict. */
export function paired(a: boolean[], b: boolean[]) { let only1 = 0, only2 = 0, both = 0, none = 0; a.forEach((x, i) => { const y = b[i]!; if (x && y) both++; else if (x) only1++; else if (y) only2++; else none++; }); const n = only1 + only2; let p = 1; if (n) { const m = Math.min(only1, only2); let s = 0; const C = (nn: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (nn - k + i)) / i; return r; }; for (let k = 0; k <= m; k++) s += C(n, k); p = Math.min(1, 2 * s / 2 ** n); } return { both, none, only1, only2, signTestP: p }; }
