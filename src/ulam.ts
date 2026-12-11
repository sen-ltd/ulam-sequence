// Ulam numbers: U1 = 1, U2 = 2, then the least number above the last term that is
// a sum of two distinct earlier terms in exactly one way.
//
// Two exact generators live here:
//   ulamBrute(N)  — the textbook loop: for each n, try every earlier term a < n/2.
//   UlamBins      — the same answer, much faster. Every term u gets a "phase"
//                   frac(u·f) with f = λ/2π. The terms crowd into two arcs of the
//                   circle, so most pairs of phase bins can never add up to the
//                   phase of n, and only compatible bin pairs are scanned.
//
// The frequency f only decides speed, never correctness: phases are exactly
// additive for any real f (phase(a + b) = phase(a) + phase(b) mod 1), and the bin
// test keeps a margin larger than the rounding error of n·f in doubles.

/** Steinerberger's constant, as printed (2015). */
export const LAMBDA = 2.5714474995;

export interface UlamResult {
  terms: Int32Array;
  /** numbers n ≤ N (n ≥ 3) that are a sum of two distinct terms in no way */
  zero: number;
}

/** Reference generator, O(N · k). Fine to ~10^6. */
export function ulamBrute(N: number, u = 1, v = 2): UlamResult {
  const is = new Uint8Array(N + 1);
  const T: number[] = [];
  if (u <= N) (is[u] = 1), T.push(u);
  if (v <= N) (is[v] = 1), T.push(v);
  let zero = 0;
  for (let n = v + 1; n <= N; n++) {
    let c = 0;
    for (let i = 0; i < T.length; i++) {
      const a = T[i];
      const b = n - a;
      if (b <= a) break;
      if (is[b] && ++c >= 2) break;
    }
    if (c === 1) (is[n] = 1), T.push(n);
    else if (c === 0) zero++;
  }
  return { terms: Int32Array.from(T), zero };
}

/** Number of ways n = a + b with a < b both terms (exact, no early exit). */
export function repCount(n: number, isTerm: (x: number) => boolean, terms: ArrayLike<number>): number {
  let c = 0;
  for (let i = 0; i < terms.length; i++) {
    const a = terms[i];
    const b = n - a;
    if (b <= a) break;
    if (isTerm(b)) c++;
  }
  return c;
}

export interface BinsOptions {
  /** number of phase bins (≤ 65535) */
  bins?: number;
  /** frequency in turns per unit, default λ / 2π */
  f?: number;
  /** how many of the first terms to try before the bin scan (default 32) */
  small?: number;
  /** called for every new term (after it is stored) */
  onTerm?: (u: number, index: number) => void;
}

/**
 * Exact Ulam generator over phase bins. Feed it n = 3, 4, 5, … via step(); it
 * keeps per-bin ascending lists of the terms and, for each bin-sum class s, the
 * list of non-empty bin pairs (i ≤ j) with i + j ≡ s (mod B).
 */
export class UlamBins {
  readonly B: number;
  readonly f: number;
  readonly N: number;
  /** bit n set iff n is a term */
  readonly bits: Uint32Array;
  /** the first SMALL terms: tried first, they settle most non-terms at once */
  private small: Int32Array;
  private ns = 0;
  private smallMax = Infinity;
  /** n with ≥ 2 ways settled by the small terms alone */
  quick = 0;
  private lists: Int32Array[] = [];
  readonly cnt: Int32Array;
  private oS: Int32Array<ArrayBufferLike>;
  private oI: Int32Array<ArrayBufferLike> = new Int32Array(0);
  private oJ: Int32Array<ArrayBufferLike> = new Int32Array(0);
  private tS: Int32Array<ArrayBufferLike>;
  private tI: Int32Array<ArrayBufferLike> = new Int32Array(0);
  private tJ: Int32Array<ArrayBufferLike> = new Int32Array(0);
  private c = 0;
  k = 0;
  zero = 0;
  scanned = 0;
  pairs = 0;
  next = 3;
  private onTerm?: (u: number, index: number) => void;
  /** margin on phases: |computed − true| ≤ 2^-22 for n·f < 2^31; we use 1e-6 */
  static readonly D = 1e-6;

  constructor(N: number, opts: BinsOptions = {}) {
    if (N >= 2 ** 31) throw new Error('N must be < 2^31');
    this.N = N;
    this.B = opts.bins ?? 512;
    this.f = opts.f ?? LAMBDA / (2 * Math.PI);
    this.onTerm = opts.onTerm;
    this.bits = new Uint32Array((N >>> 5) + 1);
    this.small = new Int32Array(opts.small ?? 32);
    this.cnt = new Int32Array(this.B);
    for (let i = 0; i < this.B; i++) this.lists.push(new Int32Array(16));
    this.oS = new Int32Array(this.B + 1);
    this.tS = new Int32Array(this.B + 1);
    this.add(1);
    this.add(2);
  }

  binOf(n: number): number {
    const x = n * this.f;
    const p = x - Math.floor(x);
    const b = Math.floor(p * this.B);
    return b >= this.B ? this.B - 1 : b;
  }

  has(n: number): boolean {
    return ((this.bits[n >>> 5] >>> (n & 31)) & 1) === 1;
  }

  /** the stored terms of one bin (ascending) */
  bin(i: number): Int32Array {
    return this.lists[i].subarray(0, this.cnt[i]);
  }

  private add(n: number): void {
    const b = this.binOf(n);
    const wasEmpty = this.cnt[b] === 0;
    this.bits[n >>> 5] |= 1 << (n & 31);
    if (this.ns < this.small.length) {
      this.small[this.ns++] = n;
      if (this.ns === this.small.length) this.smallMax = n;
    }
    let L = this.lists[b];
    if (this.cnt[b] === L.length) {
      const M = new Int32Array(L.length * 2);
      M.set(L);
      this.lists[b] = L = M;
    }
    L[this.cnt[b]++] = n;
    this.k++;
    this.onTerm?.(n, this.k);
    if (wasEmpty || (this.k & (this.k - 1)) === 0) this.rebuild();
  }

  /** Pair tables. "one[s]": pairs with i + j ≡ s. "two[s]": one[s−1] ∪ one[s],
   *  fullest pairs first (a non-term finds its second way soonest there). Rebuilt
   *  when a bin fills for the first time and whenever k reaches a power of 2. */
  private rebuild(): void {
    const B = this.B;
    const one: number[][] = [];
    for (let s = 0; s < B; s++) one.push([]);
    const ne: number[] = [];
    for (let i = 0; i < B; i++) if (this.cnt[i]) ne.push(i);
    for (let x = 0; x < ne.length; x++)
      for (let y = x; y < ne.length; y++) one[(ne[x] + ne[y]) % B].push(ne[x], ne[y], Math.max(this.cnt[ne[x]], this.cnt[ne[y]]));
    const two: number[][] = [];
    for (let s = 0; s < B; s++) {
      const rows: [number, number, number][] = [];
      for (const t of [one[(s - 1 + B) % B], one[s]])
        for (let r = 0; r < t.length; r += 3) rows.push([t[r], t[r + 1], t[r + 2]]);
      rows.sort((p, q) => q[2] - p[2] || p[0] - q[0]);
      two.push(rows.flat());
    }
    const flat = (arr: number[][]): [Int32Array, Int32Array, Int32Array] => {
      let tot = 0;
      for (const t of arr) tot += t.length / 3;
      const S = new Int32Array(B + 1);
      const I = new Int32Array(tot);
      const J = new Int32Array(tot);
      let o = 0;
      for (let s = 0; s < B; s++) {
        S[s] = o;
        const t = arr[s];
        for (let r = 0; r < t.length; r += 3) (I[o] = t[r]), (J[o] = t[r + 1]), o++;
      }
      S[B] = o;
      return [S, I, J];
    };
    [this.oS, this.oI, this.oJ] = flat(one);
    [this.tS, this.tI, this.tJ] = flat(two);
  }

  private scan(n: number, S: Int32Array, I: Int32Array, J: Int32Array, s: number): void {
    const bits = this.bits;
    for (let t = S[s], te = S[s + 1]; t < te; t++) {
      const i = I[t];
      const j = J[t];
      this.pairs++;
      if (i === j) {
        const L = this.lists[i];
        const m = this.cnt[i];
        for (let r = 0; r < m; r++) {
          const a = L[r];
          const b = n - a;
          if (b <= a) break;
          this.scanned++;
          if ((bits[b >>> 5] >>> (b & 31)) & 1 && this.binOf(b) === i && ++this.c >= 2) return;
        }
      } else {
        let X = i;
        let Y = j;
        if (this.cnt[j] < this.cnt[i]) (X = j), (Y = i);
        const L = this.lists[X];
        const m = this.cnt[X];
        for (let r = 0; r < m; r++) {
          const a = L[r];
          const b = n - a;
          if (b <= 0) break;
          this.scanned++;
          if ((bits[b >>> 5] >>> (b & 31)) & 1 && this.binOf(b) === Y && ++this.c >= 2) return;
        }
      }
    }
  }

  /** Ways n splits into two distinct terms, capped at 2. */
  ways(n: number): number {
    const B = this.B;
    const D = UlamBins.D;
    const x = n * this.f;
    const q = x - Math.floor(x);
    // pair (i, j) has phase sum in [(i+j)/B, (i+j+2)/B); it must meet [q−3D, q+3D]
    const lo = Math.floor((q - 3 * D) * B);
    const hi = Math.floor((q + 3 * D) * B);
    this.c = 0;
    if (n > 2 * this.smallMax) {
      // two hits among n − s (s a small term, s < n − s) already mean "not a term"
      const bits = this.bits;
      const S = this.small;
      let h = 0;
      for (let r = 0; r < S.length; r++) {
        const b = n - S[r];
        if ((bits[b >>> 5] >>> (b & 31)) & 1 && ++h >= 2) {
          this.quick++;
          return 2;
        }
      }
    }
    this.scan(n, this.tS, this.tI, this.tJ, (lo + B) % B);
    if (hi > lo && this.c < 2) this.scan(n, this.oS, this.oI, this.oJ, hi % B);
    return this.c;
  }

  /** Decide n = this.next and advance. Returns the number of ways (0, 1, 2 = "2 or more"). */
  step(): number {
    const n = this.next++;
    const w = this.ways(n);
    if (w === 1) this.add(n);
    else if (w === 0) this.zero++;
    return w;
  }

  /** Run until next > upTo (≤ N). */
  runTo(upTo: number): void {
    const end = Math.min(upTo, this.N);
    while (this.next <= end) this.step();
  }

  /** All terms found so far, ascending. */
  terms(): Int32Array {
    const out = new Int32Array(this.k);
    let o = 0;
    for (let n = 1; n < this.next; n++) if (this.has(n)) out[o++] = n;
    return out;
  }
}

/** Phase of u in turns, in [0, 1). */
export function phase(u: number, f = LAMBDA / (2 * Math.PI)): number {
  const x = u * f;
  return x - Math.floor(x);
}

/** |Σ e^{iθu}| / k over the given terms. */
export function signal(terms: ArrayLike<number>, theta: number, count = terms.length): number {
  let c = 0;
  let s = 0;
  for (let i = 0; i < count; i++) {
    const x = theta * terms[i];
    c += Math.cos(x);
    s += Math.sin(x);
  }
  return Math.hypot(c, s) / count;
}
