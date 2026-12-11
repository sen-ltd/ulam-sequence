import { describe, it, expect } from 'vitest';
import { ulamBrute, UlamBins, repCount, phase, signal, LAMBDA } from '../src/ulam.ts';
import { regularTerms, regularPeriodSerial, regularCheck, primeFactors, oddBits } from '../src/regular.ts';

const WIKI = [
  1, 2, 3, 4, 6, 8, 11, 13, 16, 18, 26, 28, 36, 38, 47, 48, 53, 57, 62, 69, 72, 77, 82, 87, 97, 99, 102, 106, 114, 126, 131,
  138, 145, 148, 155, 175, 177, 180, 182, 189, 197, 206, 209, 219, 221, 236, 238, 241, 243, 253, 258, 260, 273, 282,
];

describe('definition', () => {
  it('brute force gives the listed terms', () => {
    const { terms } = ulamBrute(282);
    expect(Array.from(terms)).toEqual(WIKI);
  });
  it('every term after the second has exactly one way, every other number not', () => {
    const { terms } = ulamBrute(3000);
    const set = new Set(terms);
    for (let n = 3; n <= 3000; n++) {
      const below = Array.from(terms).filter((t) => t < n);
      const c = repCount(n, (x) => set.has(x) && x < n, below);
      if (set.has(n)) expect(c).toBe(1);
      else expect(c).not.toBe(1);
    }
  });
  it('generalised starts: U(1,3), U(2,3)', () => {
    expect(Array.from(ulamBrute(40, 1, 3).terms)).toEqual([1, 3, 4, 5, 6, 8, 10, 12, 17, 21, 23, 28, 32, 34, 39]);
    expect(Array.from(ulamBrute(40, 2, 3).terms)).toEqual([2, 3, 5, 7, 8, 9, 13, 14, 18, 19, 24, 25, 29, 30, 35, 36, 40]);
  });
});

describe('phase-binned generator', () => {
  const N = 200000;
  const ref = ulamBrute(N);
  for (const bins of [16, 64, 512]) {
    it(`agrees with brute force to ${N} with ${bins} bins`, () => {
      const G = new UlamBins(N, { bins });
      G.runTo(N);
      expect(G.k).toBe(ref.terms.length);
      expect(G.zero).toBe(ref.zero);
      expect(G.terms()).toEqual(ref.terms);
    });
  }
  it('is exact for any frequency (only speed depends on it)', () => {
    for (const f of [0.123456789, 0.5, 0.0001]) {
      const G = new UlamBins(50000, { bins: 128, f });
      G.runTo(50000);
      expect(G.terms()).toEqual(ulamBrute(50000).terms);
    }
  });
  it('is exact without the small-term shortcut', () => {
    const G = new UlamBins(N, { small: 0 });
    G.runTo(N);
    expect(G.terms()).toEqual(ref.terms);
  });
  it('stays exact near the end of the 32-bit range of n·f', () => {
    const f = LAMBDA / (2 * Math.PI);
    // phase error of n·f in doubles is far below the 1e-6 margin
    for (const n of [2 ** 30 + 7, 2 ** 31 - 1]) {
      const m = BigInt(f * 2 ** 54); // f is exactly m / 2^54
      expect(Number(m) / 2 ** 54).toBe(f);
      const exact = Number((BigInt(n) * m) % 2n ** 54n) / 2 ** 54;
      expect(Math.abs(phase(n) - exact)).toBeLessThan(1e-6);
    }
  });
  it('reports terms in order through onTerm', () => {
    const seen: number[] = [];
    const G = new UlamBins(300, { onTerm: (u) => seen.push(u) });
    G.runTo(300);
    expect(seen.slice(0, WIKI.length)).toEqual(WIKI);
  });
});

describe('hidden signal', () => {
  it('|S(λ)|/K is near 0.8 and the phases avoid cos ≥ 0 except 2, 3, 47, 69', () => {
    const { terms } = ulamBrute(200000);
    expect(signal(terms, LAMBDA)).toBeGreaterThan(0.79);
    expect(signal(terms, 1.0)).toBeLessThan(0.05);
    const ex = Array.from(terms).filter((u) => Math.cos(LAMBDA * u) >= 0);
    expect(ex).toEqual([2, 3, 47, 69]);
  });
  it('Wilson\'s 21.6 is the alias of 5λ', () => {
    expect((2 * Math.PI) / (5 * LAMBDA - 4 * Math.PI)).toBeCloseTo(21.6016, 3);
  });
});

describe('regular cousins U(2, v)', () => {
  it('the shift register reproduces the sequence', () => {
    for (const v of [5, 7, 9, 11, 13]) {
      const ref = Array.from(ulamBrute(60000, 2, v).terms);
      expect(regularTerms(v, 60000)).toEqual(ref);
      // only two even terms
      expect(ref.filter((x) => x % 2 === 0)).toEqual([2, 2 * v + 2]);
    }
  });
  it('periods and fundamental differences match OEIS A100729 / A100730 for small n', () => {
    const want: [number, number, number][] = [
      [5, 32, 126],
      [7, 26, 126],
      [9, 444, 1778],
      [11, 1628, 6510],
      [13, 5906, 23622],
      [15, 80, 510],
      [17, 126960, 507842],
    ];
    for (const [v, period, diff] of want) {
      const r = regularPeriodSerial(v)!;
      expect(r.ones).toBe(period);
      expect(2 * r.P).toBe(diff);
    }
  });
  it('word-wise register agrees with the serial one', () => {
    const s = regularPeriodSerial(31)!; // P = 1023
    const w = regularCheck(31, [s.P, s.P / 3, s.P / 11, s.P / 31]);
    expect(w.same.get(s.P)).toBe(true);
    expect(w.same.get(s.P / 3)).toBe(false);
    expect(w.ones).toBe(s.ones);
    expect(oddBits(31, 40).length).toBe(40);
  });
  it('factors', () => {
    expect(primeFactors(1023)).toEqual([3, 11, 31]);
    expect(primeFactors(2 ** 31 - 1)).toEqual([2 ** 31 - 1]);
  });
});
