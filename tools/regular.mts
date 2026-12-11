// Recheck OEIS A100729 (period of the first differences of U(2, 2n+1)) and
// A100730 (fundamental difference) by running the shift register.
// v = 2n + 1 < 31: serial search for the period (no claim needed).
// v ≥ 31: take P = A100730(n)/2 from the b-file, check that the register state
// returns after P steps and after no P/q (q prime | P), and count the ones.
// Usage: node tools/regular.mts [maxN=20]
import { readFileSync, writeFileSync } from 'node:fs';
import { regularPeriodSerial, regularCheck, primeFactors } from '../src/regular.ts';

const root = new URL('..', import.meta.url).pathname;
const maxN = Number(process.argv[2] ?? 20);
const bfile = (name: string) =>
  new Map(
    readFileSync(`${root}ref/${name}`, 'utf8')
      .split('\n')
      .filter((l) => /^\d/.test(l))
      .map((l) => l.trim().split(/\s+/).map(Number) as [number, number]),
  );
const A729 = bfile('b100729.txt');
const A730 = bfile('b100730.txt');

const rows: object[] = [];
for (let n = 2; n <= maxN; n++) {
  const v = 2 * n + 1;
  const t0 = performance.now();
  let P: number;
  let ones: number;
  let method: string;
  if (v < 31) {
    const r = regularPeriodSerial(v, 1e9)!;
    P = r.P;
    ones = r.ones;
    method = 'serial search';
  } else {
    P = A730.get(n)! / 2;
    const qs = primeFactors(P);
    const r = regularCheck(v, [P, ...qs.map((q) => P / q)]);
    if (!r.same.get(P)) throw new Error(`n=${n}: state does not return after P`);
    for (const q of qs) if (r.same.get(P / q)) throw new Error(`n=${n}: period divides P/${q}`);
    ones = r.ones;
    method = `claimed P checked: returns after P, not after P/q for q in {${qs.join(', ')}}`;
  }
  const row = {
    n,
    v,
    fundamentalDifference: 2 * P,
    period: ones,
    oeisA100730: A730.get(n),
    oeisA100729: A729.get(n),
    matchA100730: A730.get(n) === 2 * P,
    matchA100729: A729.get(n) === ones,
    method,
    seconds: +((performance.now() - t0) / 1000).toFixed(2),
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  writeFileSync(`${root}runs/regular.json`, JSON.stringify({ rows }, null, 1));
}
console.log('done');
