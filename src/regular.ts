// The "regular" cousins U(2, v), v odd ≥ 5 (Schmerl & Spiegel 1994): their only
// even terms are 2 and 2v + 2, so an odd n > 2v + 2 has at most two ways to split,
// n = 2 + (n − 2) and n = (2v + 2) + (n − 2v − 2), and it is a term iff exactly one
// of those parts is. With o(m) = [2m + 1 is a term]:
//
//     o(m) = o(m − 1) XOR o(m − v − 1)      (m ≥ v + 1)
//
// a linear feedback shift register over GF(2). The first differences of the
// sequence repeat with period = number of ones in one period P of o, and the
// "fundamental difference" (the amount one period adds) is 2P.
import { ulamBrute } from './ulam.ts';

/** o(0 .. len−1) from the real sequence (brute force up to 2·len + 1). */
export function oddBits(v: number, len: number): Uint8Array {
  const N = 2 * len + 1;
  const { terms } = ulamBrute(N, 2, v);
  const o = new Uint8Array(len);
  for (const t of terms) if (t & 1) o[(t - 1) >> 1] = 1;
  return o;
}

/** U(2, v) terms ≤ N from the shift register (needs v odd ≥ 5). */
export function regularTerms(v: number, N: number): number[] {
  const len = (N - 1) >> 1;
  const seedLen = Math.min(len + 1, 2 * v + 8);
  const seed = oddBits(v, seedLen);
  const o = new Uint8Array(len + 1);
  o.set(seed.subarray(0, Math.min(seedLen, len + 1)));
  for (let m = seedLen; m <= len; m++) o[m] = o[m - 1] ^ o[m - v - 1];
  const out: number[] = [];
  for (let n = 2; n <= N; n++) {
    if (n === 2 || n === 2 * v + 2) out.push(n);
    else if (n & 1 && o[(n - 1) >> 1]) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/**
 * Smallest P > 0 with o(m + P) = o(m) for all m ≥ v + 1, and the number of ones in
 * one period, by running the register bit by bit until the (v+1)-bit state comes
 * back. For P up to ~10^8 (page use); the tool checks larger claims word-wise.
 */
export function regularPeriodSerial(v: number, maxSteps = 2e8): { P: number; ones: number } | null {
  if (v > 51) throw new Error('v too large for the serial state');
  const m0 = v + 1;
  const o = oddBits(v, m0 + 1);
  // state: bit t = o(m − 1 − t), t = 0..v, held in hi/lo 26-bit halves to stay exact
  let s = 0n;
  for (let t = 0; t <= v; t++) if (o[m0 - 1 - t]) s |= 1n << BigInt(t);
  // use Number arithmetic when the state fits 31 bits (fast path)
  if (v + 1 <= 31) {
    const s0 = Number(s);
    let st = s0;
    let ones = 0;
    for (let P = 1; P <= maxSteps; P++) {
      const nb = (st & 1) ^ ((st >>> v) & 1);
      ones += nb;
      st = ((st << 1) | nb) & ((1 << (v + 1)) - 1 || -1);
      if (v + 1 === 31) st &= 0x7fffffff;
      if (st === s0) return { P, ones };
    }
    return null;
  }
  const mask = (1n << BigInt(v + 1)) - 1n;
  const s0 = s;
  let ones = 0;
  for (let P = 1; P <= maxSteps; P++) {
    const nb = (s & 1n) ^ ((s >> BigInt(v)) & 1n);
    ones += Number(nb);
    s = ((s << 1n) | nb) & mask;
    if (s === s0) return { P, ones };
  }
  return null;
}

const pop32 = (x: number): number => {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return Math.imul(x, 0x01010101) >>> 24;
};

/**
 * Word-wise register for v ≥ 31: 32 new bits per step via a prefix XOR.
 * Returns, for each requested offset d (multiples of 32 not required), whether the
 * (v+1)-bit window at m0 + d equals the one at m0, and the number of ones in
 * [m0, m0 + maxD). Offsets must be ≤ maxD. Memory: a ring of a few words.
 */
export function regularCheck(
  v: number,
  offsets: number[],
): { same: Map<number, boolean>; ones: number; m0: number } {
  if (v < 31) throw new Error('word-wise register needs v ≥ 31');
  const maxD = Math.max(...offsets);
  const nw = Math.ceil((v + 1) / 32) + 2; // words of history needed
  const RING = 1 << Math.ceil(Math.log2(nw + 2));
  const RM = RING - 1;
  const ring = new Uint32Array(RING);
  // seed: first W0 words from the true sequence, W0 ≥ nw and 32·W0 ≥ v + 1 + 32
  const W0 = nw + 1;
  const m0 = 32 * W0; // reference position (aligned)
  const o = oddBits(v, m0);
  for (let w = 0; w < W0; w++) {
    let x = 0;
    for (let t = 0; t < 32; t++) if (o[32 * w + t]) x |= 1 << t;
    ring[w & RM] = x >>> 0;
  }
  // window at position m: bits o(m − v − 1 .. m − 1) → compare as an array of bits
  const bitAt = (m: number): number => (ring[Math.floor(m / 32) & RM] >>> m % 32) & 1;
  const windowAt = (m: number): number[] => {
    const out: number[] = [];
    for (let t = m - v - 1; t < m; t++) out.push(bitAt(t));
    return out;
  };
  const ref = windowAt(m0);
  const want = [...new Set(offsets)].sort((a, b) => a - b);
  const same = new Map<number, boolean>();
  let wi = 0;
  let ones = 0;
  const lag = v + 1;
  const endW = Math.ceil((m0 + maxD) / 32) + 1;
  for (let w = W0; w <= endW; w++) {
    const m = 32 * w;
    // g bits r = 0..31: o(m + r − lag); start bit position p = m − lag
    const p = m - lag;
    const pw = Math.floor(p / 32);
    const sh = p - 32 * pw;
    const a = ring[pw & RM];
    const b = ring[(pw + 1) & RM];
    let g = sh === 0 ? a : ((a >>> sh) | (b << (32 - sh))) >>> 0;
    g ^= g << 1;
    g ^= g << 2;
    g ^= g << 4;
    g ^= g << 8;
    g ^= g << 16;
    const prev = (ring[(w - 1) & RM] >>> 31) & 1;
    const x = (prev ? ~g : g) >>> 0;
    ring[w & RM] = x;
    // ones in [m0, m0 + maxD)
    const lo = m;
    const hi = m + 32;
    const end = m0 + maxD;
    if (hi <= end) ones += pop32(x);
    else if (lo < end) ones += pop32(x & ((1 << (end - lo)) - 1 || 0));
    // windows ending at m0 + d (needs bits up to m0 + d − 1 ≤ m + 31)
    while (wi < want.length && m0 + want[wi] - 1 <= m + 31 && m0 + want[wi] - v - 1 >= m - 32 * (RING - 2)) {
      const win = windowAt(m0 + want[wi]);
      same.set(want[wi], win.every((bit, i) => bit === ref[i]));
      wi++;
    }
  }
  return { same, ones, m0 };
}

/** prime factors (distinct) by trial division, n < 2^53 */
export function primeFactors(n: number): number[] {
  const out: number[] = [];
  for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) {
    if (n % p === 0) {
      out.push(p);
      while (n % p === 0) n /= p;
    }
  }
  if (n > 1) out.push(n);
  return out;
}
