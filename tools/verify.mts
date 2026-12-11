// Recheck published statements about the Ulam numbers against the census.
// Reads runs/census.json (+ its terms file), runs/spectrum.json, runs/regular.json
// and the OEIS b-files in ref/. Writes runs/verify.json and runs/page.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ulamBrute, LAMBDA } from '../src/ulam.ts';

const root = new URL('..', import.meta.url).pathname;
const census = JSON.parse(readFileSync(`${root}runs/census.json`, 'utf8'));
const buf = readFileSync(`${root}${census.termsFile}`);
const K: number = census.terms;
const T = new Int32Array(buf.buffer, buf.byteOffset, K);
const X: number = census.reached ?? census.N; // every n ≤ X decided
const spectrum = existsSync(`${root}runs/spectrum.json`) ? JSON.parse(readFileSync(`${root}runs/spectrum.json`, 'utf8')) : null;
const regular = existsSync(`${root}runs/regular.json`) ? JSON.parse(readFileSync(`${root}runs/regular.json`, 'utf8')) : null;
const bits = new Uint32Array((X >>> 5) + 1);
for (let i = 0; i < K; i++) bits[T[i] >>> 5] |= 1 << (T[i] & 31);
const has = (n: number) => n >= 1 && n <= X && ((bits[n >>> 5] >>> (n & 31)) & 1) === 1;
const a = (n: number) => T[n - 1]; // 1-based
const fmt = (n: number) => n.toLocaleString('en-US');

interface Check {
  id: string;
  source: string;
  claim: string;
  result: string;
  status: 'holds' | 'fails' | 'partly' | 'out of range' | 'note';
}
const checks: Check[] = [];
const add = (c: Check) => {
  checks.push(c);
  console.log(`[${c.status}] ${c.id}: ${c.result}`);
};
const bfile = (name: string) =>
  readFileSync(`${root}ref/${name}`, 'utf8')
    .split('\n')
    .filter((l) => /^\d/.test(l))
    .map((l) => l.trim().split(/\s+/).map(Number));

// ---------- 0. the census itself against the brute-force definition
{
  const B = ulamBrute(1e6);
  let same = B.terms.length === T.filter((x) => x <= 1e6).length;
  for (let i = 0; same && i < B.terms.length; i++) same = B.terms[i] === T[i];
  add({
    id: 'self-brute',
    source: 'this repo',
    claim: 'The binned census agrees with the textbook O(N·k) loop',
    result: `${same ? 'identical' : 'DIFFERENT'} up to 10^6 (${fmt(B.terms.length)} terms, ${fmt(B.zero)} numbers with no way)`,
    status: same ? 'holds' : 'fails',
  });
}

// ---------- 1. Wikipedia
const wiki = readFileSync(`${root}ref/wikipedia-ulam-number.wikitext`, 'utf8');
{
  const m = wiki.match(/:1, 2, 3, 4, 6,[^.]*?\.\.\./)![0];
  const list = m.replace(/[:.]/g, '').split(',').map((s) => Number(s.trim())).filter((x) => x > 0);
  const ok = list.every((x, i) => x === a(i + 1));
  add({
    id: 'wp-first-terms',
    source: 'Wikipedia "Ulam number"',
    claim: `The first terms: ${list.slice(0, 8).join(', ')}, …, ${list[list.length - 1]}`,
    result: `${list.length} listed terms ${ok ? 'all match' : 'do NOT match'}`,
    status: ok ? 'holds' : 'fails',
  });
}
{
  // U(n+1) ≠ U(n−1) + U(n) for n > 2
  let bad: number[] = [];
  for (let n = 3; n + 1 <= K; n++) if (a(n + 1) === a(n - 1) + a(n)) bad.push(n);
  add({
    id: 'wp-not-sum-of-prior-two',
    source: 'Wikipedia (Recaman 1973)',
    claim: 'Apart from 1 + 2 = 3, no Ulam number is the sum of the two terms right before it',
    result: bad.length ? `fails at n = ${bad.slice(0, 5).join(', ')}` : `holds for all ${fmt(K)} terms`,
    status: bad.length ? 'fails' : 'holds',
  });
  let tri = 0;
  for (let n = 3; n + 1 <= K; n++) if (!(a(n - 1) + a(n) > a(n + 1))) tri++;
  add({
    id: 'wp-triangle',
    source: 'Wikipedia (OEIS A330909)',
    claim: 'For n > 2 any three consecutive Ulam numbers are the sides of a triangle',
    result: tri ? `${tri} failures` : `holds for all ${fmt(K - 3)} triples`,
    status: tri ? 'fails' : 'holds',
  });
  bad = [];
  for (let n = 4; n <= K; n++) if (a(n) > a(n - 1) + a(n - 3)) bad.push(n);
  let gapRule = 0;
  for (let n = 2; n <= K; n++) if (a(n) > 2 * a(n - 1) + 1) gapRule++;
  add({
    id: 'wp-complete',
    source: 'Wikipedia (Gibbs & McCranie 2017)',
    claim: 'U(n) ≤ U(n−1) + U(n−3) for n > 3, so U(n) < 2·U(n−1) and every n > 1 has an Ulam number in [n, 2n)',
    result: `${bad.length ? `bound fails at n = ${bad.slice(0, 5).join(', ')}` : `bound holds for all ${fmt(K)} terms`}; largest U(n)/U(n−1) after n = 3 is ${(() => {
      let r = 0;
      for (let n = 4; n <= K; n++) r = Math.max(r, a(n) / a(n - 1));
      return r.toFixed(4);
    })()}; [n, 2n) rule ${gapRule ? 'fails' : 'holds'} for every n ≤ ${fmt(a(K))}`,
    status: bad.length || gapRule ? 'fails' : 'holds',
  });
  let three = 0;
  let firstThree = 0;
  for (let j = 0; j + 2 < K; j++)
    if (T[j] > 4 && T[j + 2] - T[j] <= 4) {
      three++;
      if (!firstThree) firstThree = T[j];
    }
  add({
    id: 'wp-five-window',
    source: 'Wikipedia (Gibbs & McCranie 2017)',
    claim: 'Among any 5 consecutive integers i … i+4 with i > 4 at most 2 are Ulam numbers',
    result: three ? `fails ${three} times, first at ${firstThree}` : `holds up to ${fmt(X)}`,
    status: three ? 'fails' : 'holds',
  });
  // 5n/2 − 7 ≤ U(n) ≤ Narayana N(n+1)
  let low = 0;
  for (let n = 1; n <= K; n++) {
    const d = a(n) - (2.5 * n - 7);
    if (d < 0) low++;
  }
  const nar = [1, 1, 1];
  while (nar.length < 200) nar.push(nar[nar.length - 1] + nar[nar.length - 3]);
  let up = 0;
  let upTight: number[] = [];
  for (let n = 1; n <= K && n + 1 < nar.length; n++) {
    if (a(n) > nar[n + 1]) up++;
    if (a(n) === nar[n + 1]) upTight.push(n);
  }
  add({
    id: 'wp-bounds',
    source: 'Wikipedia (Gibbs & McCranie 2017)',
    claim: '5n/2 − 7 ≤ U(n) ≤ N(n+1), N = Narayana\'s cows 1, 1, 1, 2, 3, 4, 6, 9, …',
    result: `lower bound ${low ? `fails ${low} times` : 'holds'} for all ${fmt(K)} terms (it is loose: U(n) ≈ 13.5·n); upper bound ${up ? `fails ${up} times` : 'holds'}, with equality only at n = ${upTight.join(', ')}`,
    status: low || up ? 'fails' : 'holds',
  });
}
{
  // density
  const d = K / X;
  add({
    id: 'wp-density',
    source: 'Wikipedia; OEIS A002858 (McCranie)',
    claim: 'The density seems to be about 0.07398 (Wikipedia); it hovers near 0.074 up to 6.759·10^8 (OEIS)',
    result: `${fmt(K)} terms up to ${fmt(X)}: density ${d.toFixed(6)}; ${census.checkpoints
      .filter((c: { x: number }) => [1e6, 1e7, 1e8, 1e9].includes(c.x))
      .map((c: { x: number; count: number }) => `${(c.count / c.x).toFixed(5)} at ${c.x.toExponential(0)}`)
      .join(', ')}`,
    status: Math.abs(d - 0.07398) < 0.0001 ? 'holds' : 'partly',
  });
}
// cos claim
{
  const lim = Math.min(K, 1e7);
  const ex7: number[] = [];
  for (let i = 0; i < lim; i++) if (Math.cos(LAMBDA * T[i]) >= 0) ex7.push(T[i]);
  add({
    id: 'steinerberger-cos',
    source: 'Steinerberger 2015; Wikipedia',
    claim: 'cos(2.5714474995·U(n)) < 0 for the first 10^7 Ulam numbers except 2, 3, 47, 69',
    result: `exceptions in the first ${fmt(lim)}: {${ex7.join(', ')}}`,
    status: lim < 1e7 ? 'out of range' : ex7.join() === '2,3,47,69' ? 'holds' : 'fails',
  });
  if (spectrum?.cosPrinted) {
    const p = spectrum.cosPrinted;
    const r = spectrum.cosRefined;
    const f0 = p.first[0];
    add({
      id: 'wp-cos-1e9',
      source: 'Wikipedia "Ulam number" (Hidden structure)',
      claim: '"this has now been verified for the first 10^9 Ulam numbers" (the same inequality with the printed 2.5714474995)',
      result: p.beyond
        ? `with the printed constant it first fails at U(${fmt(f0.index)}) = ${fmt(f0.u)} (cos = ${f0.cos.toFixed(4)}) and fails for ${fmt(p.beyond)} of the first ${fmt(K)} terms: the printed λ is ${(LAMBDA - spectrum.lambdaRefined).toExponential(2)} too large, so λ·u drifts by ${(((LAMBDA - spectrum.lambdaRefined) * a(K)) / (2 * Math.PI)).toFixed(3)} turn by U = ${fmt(a(K))}. With the refined λ = ${spectrum.lambdaRefined.toPrecision(12)} the exceptions are ${r.beyond ? `the four plus ${fmt(r.beyond)} more (first U(${fmt(r.first[0].index)}) = ${fmt(r.first[0].u)})` : `only 2, 3, 47, 69 (largest other cos: ${r.maxOther.toFixed(4)})`}`
        : `holds for all ${fmt(K)} terms even with the printed constant`,
      status: p.beyond ? (r.beyond ? 'fails' : 'partly') : 'holds',
    });
  }
}

// ---------- 2. OEIS
{
  const b = bfile('b002858.txt');
  const ok = b.every(([n, v]) => a(n) === v);
  add({
    id: 'oeis-A002858-bfile',
    source: 'OEIS A002858 b-file (McCranie)',
    claim: `a(1..${b.length}), the Ulam numbers up to ${fmt(b[b.length - 1][1])}`,
    result: ok ? `all ${fmt(b.length)} match` : 'mismatch',
    status: ok ? 'holds' : 'fails',
  });
  const d = bfile('b072832.txt');
  const okd = d.every(([n, v]) => a(n + 1) - a(n) === v);
  add({
    id: 'oeis-A072832-bfile',
    source: 'OEIS A072832 b-file',
    claim: `first differences 1..${d.length}`,
    result: okd ? `all ${fmt(d.length)} match` : 'mismatch',
    status: okd ? 'holds' : 'fails',
  });
}
{
  const vals: [number, number][] = [
    [4952, 64420],
    [4953, 64682],
    [50000000, 675904508],
    [100000000, 1351856726],
  ];
  for (const [n, v] of vals) {
    add({
      id: `oeis-a(${n})`,
      source: n < 1e5 ? 'OEIS A002858 (Knuth 2006)' : 'OEIS A002858 (McCranie 2012)',
      claim: `a(${fmt(n)}) = ${fmt(v)}`,
      result: n <= K ? `a(${fmt(n)}) = ${fmt(a(n))}` : `beyond this census (${fmt(K)} terms)`,
      status: n <= K ? (a(n) === v ? 'holds' : 'fails') : 'out of range',
    });
  }
  const g = a(18858) - a(18857);
  add({
    id: 'oeis-knuth-gap',
    source: 'OEIS A002858 (Knuth 2006)',
    claim: 'There is a gap of 315 between a(18857) and a(18858)',
    result: `a(18857) = ${fmt(a(18857))}, a(18858) = ${fmt(a(18858))}, gap ${g}`,
    status: g === 315 ? 'holds' : 'fails',
  });
}
{
  const xs: number[] = [];
  for (let i = 0; i + 1 < K; i++) if (T[i + 1] === T[i] + 1) xs.push(T[i]);
  add({
    id: 'oeis-consecutive',
    source: 'OEIS A002858 (McCranie 2001, 2016)',
    claim: '1, 2, 3, 47 are the only x < 6.759·10^8 with x and x + 1 both Ulam numbers (also in the first 2.8·10^10 terms)',
    result: `x = ${xs.join(', ')} up to ${fmt(X)}`,
    status: xs.join() === '1,2,3,47' ? 'holds' : 'fails',
  });
  const ss: string[] = [];
  let checked = 0;
  for (let i = 0; i + 1 < K; i++) {
    const s = T[i] + T[i + 1];
    if (s > X) break;
    checked++;
    if (has(s)) ss.push(`${s} = ${T[i]} + ${T[i + 1]}`);
  }
  add({
    id: 'oeis-consecutive-sum',
    source: 'OEIS A002858 (McCranie 2016)',
    claim: '3 = 1 + 2 and 131 = 62 + 69 are the only Ulam numbers that are a sum of two consecutive Ulam numbers',
    result: `${ss.join(', ')} (all ${fmt(checked)} consecutive pairs with sum ≤ ${fmt(X)})`,
    status: ss.length === 2 && ss[0].startsWith('3 ') && ss[1].startsWith('131 ') ? 'holds' : 'fails',
  });
}
{
  // A072832 claims about the differences
  const lim = Math.min(K - 1, 49999999);
  const cnt = new Map<number, number>();
  let maxD = 0;
  for (let i = 0; i < lim; i++) {
    const d = T[i + 1] - T[i];
    cnt.set(d, (cnt.get(d) ?? 0) + 1);
    if (d > maxD) maxD = d;
  }
  const missing: number[] = [];
  for (let d = 1; d <= maxD; d++) if (!cnt.has(d)) missing.push(d);
  const ones = cnt.get(1) ?? 0;
  const twos = (cnt.get(2) ?? 0) / lim;
  add({
    id: 'oeis-A072832-counts',
    source: 'OEIS A072832 (McCranie 2012)',
    claim: 'In the first 49,999,999 differences, 1 occurs four times, 36.9% are 2, and some values have not occurred',
    result: `${lim === 49999999 ? 'first 49,999,999' : `first ${fmt(lim)}`}: 1 occurs ${ones} times, ${(twos * 100).toFixed(2)}% are 2, largest difference ${maxD}, ${missing.length} values ≤ ${maxD} never occur (smallest: ${missing.slice(0, 8).join(', ')})`,
    status: lim === 49999999 ? (ones === 4 && Math.abs(twos - 0.369) < 0.0006 && missing.length > 0 ? 'holds' : 'fails') : 'out of range',
  });
  const share = (n: number) => {
    let c = 0;
    for (let i = 0; i < n; i++) {
      const d = T[i + 1] - T[i];
      if (d === 2 || d === 3) c++;
    }
    return c / n;
  };
  const ns = [1e4, 1e6, 1e7, K - 1].filter((n) => n < K);
  const sh = ns.map((n) => `${(share(n) * 100).toFixed(2)}% in the first ${fmt(n)}`);
  add({
    id: 'oeis-A072832-two-three',
    source: 'OEIS A072832 (Navarrete 2017)',
    claim: 'The combined frequency of differences 2 and 3 approaches 50% (49.9% in the first 10,000)',
    result: sh.join('; '),
    status: 'note',
  });
}
{
  // Sloane's line 13.51·n
  const n = Math.min(3e6, K);
  add({
    id: 'oeis-line',
    source: 'OEIS A002858 (Sloane 2006)',
    claim: 'The first 3 million terms lie very close to the line 13.51·n',
    result: `U(3,000,000)/3,000,000 = ${(a(n) / n).toFixed(4)}; U(${fmt(K)})/${fmt(K)} = ${(a(K) / K).toFixed(4)}`,
    status: Math.abs(a(n) / n - 13.51) < 0.02 ? 'holds' : 'partly',
  });
}
{
  // A307331: Ulam numbers below 10^n (Gibbs & McCranie)
  const claimed = [6, 26, 125, 827, 7584, 74083, 740368, 7399353, 73976842, 739778038, 7397814233, 73979274540];
  const rows: string[] = [];
  let okAll = true;
  let n = 1;
  for (; n <= claimed.length && 10 ** n <= X; n++) {
    const cp = census.checkpoints.find((c: { x: number }) => c.x === 10 ** n);
    const below = cp.count - (has(10 ** n) ? 1 : 0);
    if (below !== claimed[n - 1]) okAll = false;
    rows.push(`a(${n}) = ${fmt(below)}`);
  }
  add({
    id: 'oeis-A307331',
    source: 'OEIS A307331 (Gibbs & McCranie 2017)',
    claim: 'Number of Ulam numbers below 10^n: 6, 26, 125, 827, 7584, 74083, 740368, 7399353, 73976842, 739778038, …',
    result: `${rows.join(', ')}: ${okAll ? 'all match' : 'MISMATCH'} (n = ${n}..12 are beyond this census)`,
    status: okAll ? 'holds' : 'fails',
  });
  const pows: number[] = [];
  for (let e = 1; 10 ** e <= X; e++) if (has(10 ** e)) pows.push(e);
  add({
    id: 'oeis-A307331-powers',
    source: 'OEIS A307331',
    claim: 'Up to 10^12 the only powers of 10 that are Ulam numbers are 10^6 and 10^11',
    result: `up to ${fmt(X)}: 10^e is an Ulam number only for e = ${pows.join(', ')}`,
    status: pows.join() === '6' ? 'holds' : 'fails',
  });
  const d = K / X;
  add({
    id: 'gibbs-density',
    source: 'Gibbs & McCranie 2017 (via OEIS A307331)',
    claim: 'Density estimated from counts to 10^12 as ~0.073979',
    result: `${fmt(K)} / ${fmt(X)} = ${d.toFixed(6)}`,
    status: Math.abs(d - 0.073979) < 0.00002 ? 'holds' : 'partly',
  });
}
{
  // A033629: numbers that are not the sum of two distinct Ulam numbers
  const b = bfile('b033629.txt').map(([, v]) => v);
  const lim = b[b.length - 1] + 1;
  const B = ulamBrute(lim);
  const isU = new Uint8Array(lim + 1);
  for (const t of B.terms) isU[t] = 1;
  const zeros: number[] = [];
  for (let n = 3; n <= lim; n++) {
    let c = 0;
    for (const t of B.terms) {
      if (t >= n - t) break;
      if (isU[n - t]) {
        c++;
        break;
      }
    }
    if (c === 0) zeros.push(n);
  }
  const same = zeros.length === b.length && zeros.every((x, i) => x === b[i]);
  const counts = census.checkpoints
    .filter((c: { x: number }) => /^10*$/.test(String(c.x)) && c.x >= 100)
    .map((c: { x: number; zero: number }) => `${fmt(c.zero)} ≤ 10^${Math.round(Math.log10(c.x))}`);
  add({
    id: 'oeis-A033629',
    source: 'OEIS A033629 b-file (van Tol)',
    claim: `Numbers that are not the sum of two distinct Ulam numbers, ${fmt(b.length)} terms up to 2^16`,
    result: `${same ? 'all match' : 'MISMATCH'}; counting function (not in the OEIS): ${counts.join(', ')}; share ${(census.zero / X).toFixed(5)} at ${fmt(X)}`,
    status: same ? 'holds' : 'fails',
  });
}
if (spectrum) {
  const w = spectrum.wilsonPeriod;
  add({
    id: 'oeis-wilson-period',
    source: 'OEIS A002858 (D. W. Wilson)',
    claim: 'The terms form dense clumps separated by sparse gaps, with period 21.601584+',
    result: `2π/(5λ − 4π) = ${w.fromLambda.toFixed(6)} with the refined λ: the period is the alias of the 5th harmonic of λ; |S|/K at 2π/21.601584 is ${w.amp.toFixed(3)} (at λ: ${spectrum.harmonics[0].amp.toFixed(3)})`,
    status: Math.abs(w.fromLambda - 21.601584) < 1e-5 ? 'holds' : 'partly',
  });
  add({
    id: 'oeis-wilson-ratio',
    source: 'OEIS A002858 (McCranie 2008)',
    claim: 'The ratio of that period (21.6+) to the mean gap (1 in 13.52) is very close to 8/5',
    result: `21.601584 / ${(X / K).toFixed(4)} = ${(21.601584 / (X / K)).toFixed(5)} (8/5 = 1.6)`,
    status: 'note',
  });
  add({
    id: 'steinerberger-lambda',
    source: 'Steinerberger 2015',
    claim: 'λ ≈ 2.5714474995 makes Σ cos(λ·U(n)) ≈ −0.8·N',
    result: `the argmax of |Σ e^{iθU}| over all ${fmt(K)} terms is θ = ${spectrum.lambdaRefined.toPrecision(12)} (printed value differs by ${(LAMBDA - spectrum.lambdaRefined).toExponential(2)}); |S|/K = ${spectrum.harmonics[0].amp.toFixed(5)} there, ${spectrum.ampPrinted.toFixed(5)} at the printed value`,
    status: 'holds',
  });
}
if (regular) {
  const rows = regular.rows as { n: number; matchA100729: boolean; matchA100730: boolean }[];
  const bad = rows.filter((r) => !r.matchA100729 || !r.matchA100730);
  add({
    id: 'oeis-A100729-A100730',
    source: 'OEIS A100729, A100730',
    claim: 'Period of the first differences and fundamental difference of U(2, 2n+1)',
    result: `n = 2..${rows[rows.length - 1].n}: ${bad.length ? `mismatch at n = ${bad.map((r) => r.n).join(', ')}` : 'all match'} (shift register x^{v+1} + x^v + 1)`,
    status: bad.length ? 'fails' : 'holds',
  });
  const akeran = [2, 3, 4].map((k) => {
    const n = 2 ** k - 1;
    const r = (regular.rows as { n: number; period: number }[]).find((x) => x.n === n);
    return { n, ok: r && r.period === 3 ** (k + 1) - 1, period: r?.period };
  });
  add({
    id: 'oeis-A100729-akeran',
    source: 'OEIS A100729 (Akeran)',
    claim: 'a(2^k − 1) = 3^(k+1) − 1',
    result: akeran.map((x) => `a(${x.n}) = ${x.period}`).join(', '),
    status: akeran.every((x) => x.ok) ? 'holds' : 'fails',
  });
}

// ---------- 3. new numbers
const zeroFirst: number[] = [];
{
  const B = ulamBrute(2000);
  const isU = new Uint8Array(2001);
  for (const t of B.terms) isU[t] = 1;
  for (let n = 3; n <= 2000 && zeroFirst.length < 30; n++) {
    let c = 0;
    for (const t of B.terms) {
      if (t >= n - t) break;
      if (isU[n - t]) c++;
    }
    if (c === 0) zeroFirst.push(n);
  }
}
// record gaps
const records: { n: number; from: number; gap: number }[] = [];
{
  let best = 0;
  for (let i = 0; i + 1 < K; i++) {
    const g = T[i + 1] - T[i];
    if (g > best) {
      best = g;
      records.push({ n: i + 1, from: T[i], gap: g });
    }
  }
}
const summary = {
  reached: X,
  terms: K,
  last: a(K),
  checkpoints: census.checkpoints,
  zeroFirst,
  records,
  seconds: census.seconds,
};
writeFileSync(`${root}runs/verify.json`, JSON.stringify({ summary, checks }, null, 1));

// page slice: small enough to bundle
const lim = Math.min(K, 20000);
const page = {
  reached: X,
  terms: K,
  last: a(K),
  censusSeconds: census.seconds,
  nsPerN: census.nsPerN,
  checkpoints: census.checkpoints.filter((c: { x: number }) => c.x >= 1000),
  records,
  zeroFirst,
  first: Array.from(T.slice(0, lim)),
  windows: [1e9].filter((w) => w + 80000 <= X).map((w) => {
    const out: number[] = [];
    for (let i = 0; i < K; i++) if (T[i] >= w && T[i] < w + 80000) out.push(T[i]);
    return { start: w, terms: out };
  }),
  spectrum: spectrum
    ? {
        lambdaRefined: spectrum.lambdaRefined,
        ampPrinted: spectrum.ampPrinted,
        levels: spectrum.levels,
        peaks: spectrum.peaks,
        harmonics: spectrum.harmonics,
        histPrinted: spectrum.histPrinted,
        histBest: spectrum.histBest,
        bands: spectrum.spectrum,
        cosPrinted: spectrum.cosPrinted ?? { beyond: 0, first: [], maxOther: 0 },
        cosRefined: spectrum.cosRefined ?? { beyond: 0, first: [], maxOther: 0 },
      }
    : null,
  regular: regular?.rows ?? [],
  checks,
};
writeFileSync(`${root}runs/page.json`, JSON.stringify(page));
const tally: Record<string, number> = {};
for (const c of checks) tally[c.status] = (tally[c.status] ?? 0) + 1;
console.log(tally);
