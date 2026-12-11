// Steinerberger's hidden signal, refined from the census terms.
// S(θ) = Σ_k e^{iθ·U_k}; |S(θ)|/K peaks near θ = 2.5714474995. The peak is found
// by an FFT of the indicator below 2^24, then narrowed level by level (prefixes
// of 2^26, 2^28, 2^30 and all terms; grid over the previous lobe, step 1/8 lobe),
// with the sums spread over worker threads.
// Usage: node tools/spectrum.mts [threads]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { LAMBDA } from '../src/ulam.ts';

const here = fileURLToPath(import.meta.url);
const root = new URL('..', import.meta.url).pathname;

if (!isMainThread) {
  const T = new Int32Array(workerData.sab as SharedArrayBuffer);
  parentPort!.on('message', (m: { thetas: number[]; from: number; to: number }) => {
    const out: number[] = [];
    for (const th of m.thetas) {
      let c = 0;
      let s = 0;
      for (let i = m.from; i < m.to; i++) {
        const x = th * T[i];
        c += Math.cos(x);
        s += Math.sin(x);
      }
      out.push(c, s);
    }
    parentPort!.postMessage(out);
  });
} else {
  const census = JSON.parse(readFileSync(`${root}runs/census.json`, 'utf8'));
  const buf = readFileSync(`${root}${census.termsFile}`);
  const K = census.terms as number;
  const sab = new SharedArrayBuffer(K * 4);
  const T = new Int32Array(sab);
  T.set(new Int32Array(buf.buffer, buf.byteOffset, K));
  const threads = Number(process.argv[2]) || Math.max(1, cpus().length - 1);
  const workers = Array.from({ length: threads }, () => new Worker(here, { workerData: { sab } }));
  const run = (w: Worker, msg: object) =>
    new Promise<number[]>((res) => {
      w.once('message', res);
      w.postMessage(msg);
    });
  /** |S(θ)| / count for each θ, over the first `count` terms */
  async function S(thetas: number[], count: number): Promise<number[]> {
    const per = Math.ceil(count / threads);
    const parts = await Promise.all(
      workers.map((w, i) => run(w, { thetas, from: Math.min(count, i * per), to: Math.min(count, (i + 1) * per) })),
    );
    return thetas.map((_, t) => {
      let c = 0;
      let s = 0;
      for (const p of parts) (c += p[2 * t]), (s += p[2 * t + 1]);
      return Math.hypot(c, s) / count;
    });
  }
  const countBelow = (x: number) => {
    let lo = 0;
    let hi = K;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (T[m] < x) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const t0 = performance.now();
  // --- level 0: FFT of the indicator on [0, M)
  const LM = 24;
  const M = 1 << LM;
  const re = new Float64Array(M);
  const im = new Float64Array(M);
  for (let i = 0; i < K && T[i] < M; i++) re[T[i]] = 1;
  fft(re, im);
  let best = 0;
  let bi = 0;
  const lo0 = Math.ceil((0.05 * M) / (2 * Math.PI));
  for (let k = lo0; k <= M / 2; k++) {
    const a = re[k] * re[k] + im[k] * im[k];
    if (a > best) (best = a), (bi = k);
  }
  // top peaks for the page (θ in (0, π])
  const peaks: { theta: number; amp: number }[] = [];
  const cnt0 = countBelow(M);
  {
    const cand: [number, number][] = [];
    for (let k = lo0; k <= M / 2; k++) {
      const a = Math.hypot(re[k], im[k]) / cnt0;
      if (a > 0.02) cand.push([k, a]);
    }
    cand.sort((x, y) => y[1] - x[1]);
    for (const [k, a] of cand) {
      const th = (2 * Math.PI * k) / M;
      if (peaks.every((p) => Math.abs(p.theta - th) > 1e-3)) peaks.push({ theta: th, amp: a });
      if (peaks.length >= 8) break;
    }
  }
  // coarse spectrum for the page: max |S|/K in 1000 bands over θ ∈ (0, π]
  const bands = 1000;
  const spectrum = new Array(bands).fill(0);
  for (let k = 1; k <= M / 2; k++) {
    const b = Math.min(bands - 1, Math.floor(((k - 1) / (M / 2)) * bands));
    const a = Math.hypot(re[k], im[k]) / cnt0;
    if (a > spectrum[b]) spectrum[b] = a;
  }
  let theta = (2 * Math.PI * bi) / M;
  let lobe = (2 * Math.PI) / M;
  console.log(`FFT 2^${LM}: peak θ=${theta} |S|/K=${(Math.sqrt(best) / cnt0).toFixed(4)} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  const levels: object[] = [{ x: M, terms: cnt0, theta, amp: Math.sqrt(best) / cnt0 }];
  const maxX = T[K - 1] + 1;
  for (const X of [2 ** 26, 2 ** 28, 2 ** 30, maxX]) {
    if (X > maxX && X !== maxX) continue;
    const count = countBelow(X);
    const newLobe = (2 * Math.PI) / X;
    const half = 2 * lobe;
    const step = newLobe / 8;
    const n = Math.ceil(half / step);
    const ths: number[] = [];
    for (let i = -n; i <= n; i++) ths.push(theta + i * step);
    const v = await S(ths, count);
    let j = 0;
    for (let i = 1; i < v.length; i++) if (v[i] > v[j]) j = i;
    theta = ths[j];
    // golden-section polish inside ±1 step
    let a = theta - step;
    let b = theta + step;
    const g = (Math.sqrt(5) - 1) / 2;
    for (let it = 0; it < 30; it++) {
      const c = b - g * (b - a);
      const d = a + g * (b - a);
      const [fc, fd] = await S([c, d], count);
      if (fc > fd) b = d;
      else a = c;
    }
    theta = (a + b) / 2;
    lobe = newLobe;
    const [amp] = await S([theta], count);
    levels.push({ x: X, terms: count, theta, amp });
    console.log(`X=${X} terms=${count}: θ=${theta.toPrecision(15)} |S|/K=${amp.toFixed(6)} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
  }
  const [ampPrinted] = await S([LAMBDA], K);
  // harmonics: kθ reduced to (−π, π], and Wilson's 21.601584 period
  const harm: object[] = [];
  for (let h = 1; h <= 6; h++) {
    let t = (h * theta) % (2 * Math.PI);
    if (t > Math.PI) t = 2 * Math.PI - t;
    const [amp] = await S([t], K);
    harm.push({ h, theta: t, period: (2 * Math.PI) / t, amp });
  }
  const [ampWilson] = await S([(2 * Math.PI) / 21.601584], K);
  // the cos claim with the printed constant, and phase histograms
  const bins = 720;
  const histPrinted = new Array(bins).fill(0);
  const histBest = new Array(bins).fill(0);
  const twoPi = 2 * Math.PI;
  // cos(θ·U) ≥ 0 exceptions for the printed and the refined constant
  const FOUR = new Set([2, 3, 47, 69]);
  const cosStats = (th: number) => {
    let count = 0;
    let beyond = 0;
    const first: { index: number; u: number; cos: number }[] = [];
    let maxOther = -2;
    let maxOtherAt = 0;
    for (let i = 0; i < K; i++) {
      const c = Math.cos(th * T[i]);
      if (c >= 0) {
        count++;
        if (!FOUR.has(T[i])) {
          beyond++;
          if (first.length < 12) first.push({ index: i + 1, u: T[i], cos: c });
        }
      }
      if (!FOUR.has(T[i]) && c > maxOther) (maxOther = c), (maxOtherAt = i + 1);
    }
    return { theta: th, count, beyond, first, maxOther, maxOtherAt, maxOtherTerm: T[maxOtherAt - 1] };
  };
  const cosPrinted = cosStats(LAMBDA);
  const cosRefined = cosStats(theta);
  for (let i = 0; i < K; i++) {
    const u = T[i];
    const p1 = (LAMBDA * u) / twoPi;
    histPrinted[Math.min(bins - 1, Math.floor((p1 - Math.floor(p1)) * bins))]++;
    const p2 = (theta * u) / twoPi;
    histBest[Math.min(bins - 1, Math.floor((p2 - Math.floor(p2)) * bins))]++;
  }
  const out = {
    terms: K,
    maxTerm: T[K - 1],
    lambdaPrinted: LAMBDA,
    lambdaRefined: theta,
    lobeWidth: lobe,
    ampPrinted,
    levels,
    peaks,
    harmonics: harm,
    wilsonPeriod: { claimed: 21.601584, fromLambda: (2 * Math.PI) / (5 * theta - 4 * Math.PI), amp: ampWilson },
    cosPrinted,
    cosRefined,
    histPrinted,
    histBest,
    spectrum,
    seconds: Math.round((performance.now() - t0) / 1000),
  };
  writeFileSync(`${root}runs/spectrum.json`, JSON.stringify(out));
  console.log(JSON.stringify({ ...out, histPrinted: undefined, histBest: undefined, spectrum: undefined }, null, 1));
  for (const w of workers) await w.terminate();
}

/** in-place iterative radix-2 FFT */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    // twiddles per stage, computed directly every 64 steps to limit drift
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        if ((k & 63) === 0 && k) {
          cr = Math.cos(ang * k);
          ci = Math.sin(ang * k);
        }
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}
