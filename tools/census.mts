// Every Ulam number up to N, single thread (the search is sequential: each term
// depends on all earlier ones). Usage: node tools/census.mts [N] [bins]
// Writes runs/census.json (summary) and runs/.cache/terms-<N>.bin (Int32 LE).
import { mkdirSync, writeFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { UlamBins } from '../src/ulam.ts';

const root = new URL('..', import.meta.url).pathname;
const N = Number(process.argv[2] ?? 1.36e9);
const B = Number(process.argv[3] ?? 512);
const theta = Number(process.argv[4] ?? 2.57144749847629);
mkdirSync(`${root}runs/.cache`, { recursive: true });

// checkpoints: 10^j, 2·10^j, 5·10^j and N
const marks: number[] = [];
for (let p = 1; p <= N; p *= 10) for (const m of [1, 2, 5]) if (m * p <= N && m * p >= 10) marks.push(m * p);
for (const x of [675904508 + 1000]) if (x < N && !marks.includes(x)) marks.push(x);
marks.sort((a, b) => a - b);
if (marks[marks.length - 1] !== N) marks.push(N);

const CH = 1 << 22;
const file = `${root}runs/.cache/terms-${N}.bin`;
const fd = openSync(file, 'w');
let buf = new Int32Array(CH);
let bl = 0;
const flush = () => {
  writeSync(fd, new Uint8Array(buf.buffer, 0, bl * 4));
  bl = 0;
};
const G = new UlamBins(N, {
  bins: B,
  f: theta / (2 * Math.PI),
  onTerm: (u) => {
    buf[bl++] = u;
    if (bl === CH) flush();
  },
});
const checkpoints: { x: number; count: number; zero: number; seconds: number }[] = [];
const t0 = performance.now();
let lastLog = t0;
const STEP = 1e7;
for (const x of marks) {
  while (G.next <= x) {
    G.runTo(Math.min(x, G.next + STEP - 1));
    const now = performance.now();
    if (now - lastLog > 60000) {
      lastLog = now;
      console.log(
        `n=${(G.next - 1).toExponential(3)} k=${G.k} zero=${G.zero} ${((now - t0) / 1000).toFixed(0)}s scan/n=${(G.scanned / G.next).toFixed(1)}`,
      );
    }
  }
  checkpoints.push({ x, count: G.k, zero: G.zero, seconds: Math.round((performance.now() - t0) / 1000) });
  console.log(`checkpoint ${x}: ${G.k} terms, ${G.zero} with no way`);
  if (x >= 1e8 || x === N) save(x !== N);
}
closeSync(fd);
function save(partial: boolean) {
flush();
const seconds = (performance.now() - t0) / 1000;
const x = G.next - 1;
const out = {
  partial,
  reached: x,
  N,
  bins: B,
  theta,
  f: G.f,
  terms: G.k,
  zero: G.zero,
  seconds: Math.round(seconds),
  nsPerN: +((seconds * 1e9) / x).toFixed(1),
  scannedPerN: +(G.scanned / x).toFixed(2),
  pairsPerN: +(G.pairs / x).toFixed(2),
  quickShare: +(G.quick / x).toFixed(4),
  checkpoints,
  binCounts: Array.from(G.cnt),
  termsFile: `runs/.cache/terms-${N}.bin`,
};
writeFileSync(`${root}runs/census.json`, JSON.stringify(out, null, 1));
if (!partial) console.log(`done N=${N} terms=${G.k} zero=${G.zero} in ${seconds.toFixed(0)} s`);
}
