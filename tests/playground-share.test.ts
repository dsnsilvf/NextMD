import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare } from '../apps/playground/src/Measure';
describe('playground share link', () => {
  it('round-trips unicode and newlines; rejects garbage', () => {
    const s = '@heading("Olá, mundo — ✓", level=1)\n@button("Ok")\n';
    expect(decodeShare(encodeShare(s))).toBe(s);
    expect(decodeShare('#src=%%%')).toBeNull(); expect(decodeShare('#other')).toBeNull();
  });
});
