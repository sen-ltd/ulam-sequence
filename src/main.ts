import './style.css';
import page from '../runs/page.json';
import { LAMBDA } from './ulam.ts';

interface Check {
  id: string;
  source: string;
  claim: string;
  result: string;
  status: string;
}
interface Checkpoint {
  x: number;
  count: number;
  zero: number;
  seconds: number;
}
interface CosStats {
  theta: number;
  count: number;
  beyond: number;
  first: { index: number; u: number; cos: number }[];
  maxOther: number;
  maxOtherTerm: number;
}
interface RegRow {
  n: number;
  v: number;
  fundamentalDifference: number;
  period: number;
  matchA100729: boolean;
  matchA100730: boolean;
}
const P = page as unknown as {
  reached: number;
  terms: number;
  last: number;
  censusSeconds: number;
  nsPerN: number;
  checkpoints: Checkpoint[];
  records: { n: number; from: number; gap: number }[];
  zeroFirst: number[];
  first: number[];
  windows: { start: number; terms: number[] }[];
  spectrum: {
    lambdaRefined: number;
    ampPrinted: number;
    peaks: { theta: number; amp: number }[];
    harmonics: { h: number; theta: number; period: number; amp: number }[];
    histPrinted: number[];
    histBest: number[];
    bands: number[];
    cosPrinted: CosStats;
    cosRefined: CosStats;
  };
  regular: RegRow[];
  checks: Check[];
};

const $ = (id: string) => document.getElementById(id)!;
const fmt = (n: number) => n.toLocaleString('en-US');
const sup = (s: string) => s.replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
const pow10 = (x: number) => {
  const e = Math.floor(Math.log10(x) + 1e-9);
  const m = x / 10 ** e;
  return Math.abs(m - 1) < 1e-9 ? `10${sup(String(e))}` : Math.abs(m - Math.round(m)) < 1e-9 ? `${Math.round(m)}·10${sup(String(e))}` : fmt(x);
};
const TAU = 2 * Math.PI;
const LAM = P.spectrum.lambdaRefined;
const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- lede
const ok = P.checks.filter((c) => c.status === 'holds').length;
const fails = P.checks.filter((c) => c.status === 'fails').length;
$('lede').innerHTML =
  `This page holds every Ulam number up to <b>${fmt(P.reached)}</b>, ${fmt(P.terms)} of them (the last is ${fmt(P.last)}), ` +
  `found by an exact search in ${Math.round(P.censusSeconds / 60)} minutes on one thread. ` +
  `The refined frequency is <b>λ = ${LAM.toPrecision(12)}</b>. ${ok} of ${P.checks.length} published statements hold` +
  (fails ? `, ${fails} fail` : '') +
  '.';

// ---------- phase colours
const hue = (u: number, theta = LAM) => {
  const p = (theta * u) / TAU;
  return (p - Math.floor(p)) * 360;
};

// ---------- folded number line
const grid = $('grid') as HTMLCanvasElement;
const gctx = grid.getContext('2d')!;
const widths = [22, 44, 108, 216, 432];
const gw = $('gridW') as HTMLSelectElement;
for (const w of widths) gw.add(new Option(String(w), String(w), w === 216, w === 216));
const firstSet = new Set(P.first);
const windows = [{ start: 0, terms: P.first }, ...(P.windows ?? [])];
function termsFor(start: number, span: number): { list: number[]; known: boolean } {
  for (const w of windows) {
    const lo = w.terms[0] ?? 0;
    const hi = w.terms[w.terms.length - 1] ?? 0;
    const from = w.start;
    if (start >= from && start + span <= hi + 1 && (from === 0 || start >= lo - 1000)) {
      return { list: w.terms.filter((u) => u >= start && u < start + span), known: true };
    }
  }
  return { list: [], known: false };
}
let gridState = { start: 0, W: 216, rows: 0, cell: 0, rowH: 0 };
function drawGrid() {
  const W = Number(gw.value);
  const start = Math.max(0, Math.floor(Number(($('gridStart') as HTMLInputElement).value.replace(/[, _]/g, '')) || 0));
  $('wLabel').textContent = String(W);
  const cell = grid.width / W;
  const rowH = Math.max(3, Math.min(cell, 8));
  const rows = Math.floor(grid.height / rowH);
  const span = W * rows;
  const { list, known } = termsFor(start, span);
  gctx.fillStyle = css('--panel');
  gctx.fillRect(0, 0, grid.width, grid.height);
  gridState = { start, W, rows, cell, rowH };
  if (!known) {
    gctx.fillStyle = css('--dim');
    gctx.font = '15px ui-sans-serif, system-ui';
    gctx.fillText('This range is not bundled with the page (try 0, 60,000 or 10⁹).', 20, 30);
    $('gridNote').textContent = '';
    return;
  }
  const r = Math.max(1, Math.min(cell, rowH) * 0.42);
  for (const u of list) {
    const i = u - start;
    const x = (i % W) * cell + cell / 2;
    const y = Math.floor(i / W) * rowH + rowH / 2;
    gctx.fillStyle = `hsl(${hue(u)}, 70%, 62%)`;
    gctx.beginPath();
    gctx.arc(x, y, r, 0, TAU);
    gctx.fill();
  }
  $('gridNote').innerHTML =
    `${fmt(list.length)} Ulam numbers in [${fmt(start)}, ${fmt(start + span)}). ` +
    (W === 216
      ? 'At width 216 the density comes in diagonal waves about 21.6 apart: D. W. Wilson\'s picture on the OEIS. 21.6016 = 2π / (5λ − 4π), the fifth harmonic of λ seen through the integers.'
      : W === 22
        ? 'At width 22 each column is almost one wave of the 21.6 period, so the waves turn into slow diagonals.'
        : 'Colour = phase λ·u mod 2π; almost every term has a phase between 0.33 and 0.68 turns.');
}
gw.onchange = drawGrid;
($('gridStart') as HTMLInputElement).onchange = drawGrid;
document.querySelectorAll<HTMLButtonElement>('button[data-start]').forEach((b) => {
  b.onclick = () => {
    ($('gridStart') as HTMLInputElement).value = b.dataset.start!;
    drawGrid();
  };
});
grid.onmousemove = (e) => {
  const rect = grid.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * grid.width;
  const y = ((e.clientY - rect.top) / rect.height) * grid.height;
  const { start, W, cell, rowH } = gridState;
  const n = start + Math.floor(y / rowH) * W + Math.floor(x / cell);
  const tip = $('gridTip');
  const { list } = termsFor(start, W * gridState.rows);
  const isU = n < 300000 ? firstSet.has(n) : list.includes(n);
  tip.hidden = false;
  tip.style.left = `${e.clientX - rect.left + 14}px`;
  tip.style.top = `${e.clientY - rect.top + 14}px`;
  const p = (LAM * n) / TAU;
  tip.innerHTML = `${fmt(n)}${isU ? ' <b>Ulam</b>' : ''}<br>phase ${(p - Math.floor(p)).toFixed(3)} turn`;
};
grid.onmouseleave = () => ($('gridTip').hidden = true);
drawGrid();

// ---------- phase histogram
const hist = $('hist') as HTMLCanvasElement;
const hctx = hist.getContext('2d')!;
const slider = $('theta') as HTMLInputElement;
const tMin = 0.05;
const tMax = Math.PI;
const toSlider = (t: number) => Math.round(((t - tMin) / (tMax - tMin)) * 10000);
const fromSlider = () => tMin + (Number(slider.value) / 10000) * (tMax - tMin);
let theta = LAM;
function drawHist() {
  const B = 180;
  const h = new Array(B).fill(0);
  let c = 0;
  let s = 0;
  for (const u of P.first) {
    const x = theta * u;
    c += Math.cos(x);
    s += Math.sin(x);
    const p = x / TAU;
    h[Math.min(B - 1, Math.floor((p - Math.floor(p)) * B))]++;
  }
  const amp = Math.hypot(c, s) / P.first.length;
  const w = hist.width;
  const H = hist.height - 22;
  hctx.fillStyle = css('--panel');
  hctx.fillRect(0, 0, w, hist.height);
  const isLam = Math.abs(theta - LAM) < 1e-6;
  // the 10^8-term histogram as an outline when θ = λ
  const big = P.spectrum.histBest;
  const bigMax = Math.max(...big);
  const mx = Math.max(...h);
  for (let i = 0; i < B; i++) {
    const v = h[i] / mx;
    hctx.fillStyle = `hsl(${(i / B) * 360}, 60%, 55%)`;
    hctx.fillRect((i / B) * w + 0.5, H - v * (H - 10), w / B - 1, v * (H - 10));
  }
  if (isLam) {
    const line = (arr: number[], dash: number[]) => {
      hctx.strokeStyle = css('--ink');
      hctx.lineWidth = 1.5;
      hctx.setLineDash(dash);
      hctx.beginPath();
      arr.forEach((v, i) => {
        const x = ((i + 0.5) / arr.length) * w;
        const y = H - (v / bigMax) * (H - 10);
        if (i) hctx.lineTo(x, y);
        else hctx.moveTo(x, y);
      });
      hctx.stroke();
      hctx.setLineDash([]);
    };
    line(big, []);
    line(P.spectrum.histPrinted, [3, 3]);
  }
  // cos = 0 lines at 1/4 and 3/4 turn
  hctx.strokeStyle = css('--dim');
  hctx.setLineDash([4, 4]);
  for (const q of [0.25, 0.75]) {
    hctx.beginPath();
    hctx.moveTo(q * w, 0);
    hctx.lineTo(q * w, H);
    hctx.stroke();
  }
  hctx.setLineDash([]);
  hctx.fillStyle = css('--dim');
  hctx.font = '13px ui-sans-serif, system-ui';
  for (const [q, l] of [
    [0, '0'],
    [0.25, '¼ turn (cos = 0)'],
    [0.5, '½'],
    [0.75, '¾ (cos = 0)'],
  ] as [number, string][])
    hctx.fillText(l, q * w + 4, hist.height - 6);
  $('thetaVal').textContent = `θ = ${theta.toFixed(9)}   |S|/K = ${amp.toFixed(3)}`;
  const cr = P.spectrum.cosRefined;
  const cp = P.spectrum.cosPrinted;
  $('histNote').innerHTML = isLam
    ? `Bars: the first ${fmt(P.first.length)} terms. Solid line: all ${fmt(P.terms)} terms at the refined λ; dashed: the same terms at the printed 2.5714474995. ` +
      (cr.beyond === 0
        ? `At the refined λ every term except <b>2, 3, 47, 69</b> lies strictly between ¼ and ¾ turn, i.e. cos(λu) < 0 (closest other value ${cr.maxOther.toFixed(4)}). `
        : `At the refined λ, ${fmt(cr.beyond)} terms besides 2, 3, 47, 69 have cos(λu) ≥ 0. `) +
      (cp.beyond ? `The printed constant drifts: ${fmt(cp.beyond)} terms break cos < 0, the first is U(${fmt(cp.first[0].index)}) = ${fmt(cp.first[0].u)}.` : '')
    : 'Move θ: away from λ and its harmonics the phases spread evenly and |S|/K drops to about 1/√K.';
}
slider.oninput = () => {
  theta = fromSlider();
  drawHist();
};
const setTheta = (t: number) => {
  theta = t;
  slider.value = String(toSlider(t));
  drawHist();
};
$('thetaLam').onclick = () => setTheta(LAM);
$('thetaWil').onclick = () => setTheta(5 * LAM - 4 * Math.PI);
$('thetaOne').onclick = () => setTheta(1);
setTheta(LAM);

// ---------- spectrum
{
  const c = $('spec') as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  const b = P.spectrum.bands;
  const w = c.width;
  const H = c.height - 22;
  ctx.fillStyle = css('--panel');
  ctx.fillRect(0, 0, w, c.height);
  const mx = Math.max(...b);
  ctx.strokeStyle = css('--accent');
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  b.forEach((v, i) => {
    const x = (i / b.length) * w;
    const y = H - (v / mx) * (H - 20);
    ctx.moveTo(x, H);
    ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.fillStyle = css('--ink');
  ctx.font = '12.5px ui-monospace, monospace';
  const label = (t: number, s: string) => {
    const x = (t / Math.PI) * w;
    ctx.fillText(s, Math.min(w - 120, x + 4), 14);
  };
  const h = P.spectrum.harmonics;
  label(h[0].theta, `λ ${h[0].amp.toFixed(2)}`);
  label(h[4].theta, `5λ−4π ${h[4].amp.toFixed(2)}`);
  ctx.fillStyle = css('--dim');
  ctx.fillText('0', 2, c.height - 6);
  ctx.fillText('π', w - 14, c.height - 6);
  ctx.fillText('π/2', w / 2 - 10, c.height - 6);
  $('specNote').innerHTML =
    'Peaks: ' +
    h.map((x) => `${x.h}λ → θ = ${x.theta.toFixed(5)} (period ${x.period.toFixed(3)}), |S|/K = ${x.amp.toFixed(3)}`).join('; ') +
    '. Every big peak is a multiple of λ folded back into (0, π].';
}

// ---------- run here
const runN = $('runN') as HTMLSelectElement;
for (const x of [1e5, 1e6, 3e6, 1e7, 3e7]) runN.add(new Option(pow10(x), String(x), x === 1e6, x === 1e6));
const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
worker.onmessage = (e) => {
  const m = e.data;
  if (m.kind === 'run') {
    const cp = P.checkpoints.find((c) => c.x === m.N);
    const same = cp ? cp.count === m.k && cp.zero === m.zero : null;
    $('runOut').innerHTML =
      `${fmt(m.k)} Ulam numbers up to ${fmt(m.N)}, ${fmt(m.zero)} numbers with no way at all, in ${(m.ms / 1000).toFixed(2)} s ` +
      `(${((m.ms * 1e6) / m.N).toFixed(0)} ns per number; ${(m.quick * 100).toFixed(1)}% settled by the first 32 terms alone).\n` +
      (same === null ? '' : same ? '<span class="ok">Same counts as the stored census.</span>' : '<span class="ng">Differs from the stored census!</span>') +
      `\nlast terms: … ${m.tail.map(fmt).join(', ')}`;
    ($('run') as HTMLButtonElement).disabled = false;
  } else if (m.kind === 'reg') {
    $('regOut').innerHTML = m.P
      ? `U(2, ${m.v}): the odd terms repeat every ${fmt(2 * m.P)} (fundamental difference), with ${fmt(m.ones)} terms per period; found in ${m.ms.toFixed(0)} ms.`
      : 'no period within the step limit';
    ($('reg') as HTMLButtonElement).disabled = false;
  }
};
$('run').onclick = () => {
  ($('run') as HTMLButtonElement).disabled = true;
  $('runOut').textContent = 'running…';
  worker.postMessage({ kind: 'run', N: Number(runN.value) });
};
const regV = $('regV') as HTMLSelectElement;
for (let v = 5; v <= 29; v += 2) regV.add(new Option(String(v), String(v), v === 9, v === 9));
$('reg').onclick = () => {
  ($('reg') as HTMLButtonElement).disabled = true;
  $('regOut').textContent = 'running…';
  worker.postMessage({ kind: 'reg', v: Number(regV.value) });
};
$('regTable').innerHTML =
  '<tr><th>v</th><th class="r">fundamental difference</th><th class="r">terms per period</th><th>OEIS</th></tr>' +
  P.regular
    .map(
      (r) =>
        `<tr><td>${r.v}</td><td class="num">${fmt(r.fundamentalDifference)}</td><td class="num">${fmt(r.period)}</td><td class="${r.matchA100729 && r.matchA100730 ? 'ok' : 'ng'}">${r.matchA100729 && r.matchA100730 ? 'same' : 'differs'}</td></tr>`,
    )
    .join('');

// ---------- side tables
$('countTable').innerHTML =
  '<tr><th>x</th><th class="r">Ulam ≤ x</th><th class="r">density</th><th class="r">no way</th></tr>' +
  P.checkpoints
    .filter((c) => /^[125]0*$/.test(String(c.x)) || c.x === P.reached)
    .map((c) => `<tr><td>${pow10(c.x)}</td><td class="num">${fmt(c.count)}</td><td class="num">${(c.count / c.x).toFixed(5)}</td><td class="num">${(c.zero / c.x).toFixed(4)}</td></tr>`)
    .join('');
$('gapTable').innerHTML =
  '<tr><th class="r">n</th><th class="r">U(n)</th><th class="r">gap</th></tr>' +
  P.records.map((r) => `<tr><td class="num">${fmt(r.n)}</td><td class="num">${fmt(r.from)}</td><td class="num">${r.gap}</td></tr>`).join('');
const cls: Record<string, string> = { holds: 'ok', fails: 'ng', partly: 'warn', 'out of range': 'dim', note: 'dim' };
$('checks').innerHTML = P.checks
  .filter((c) => c.id !== 'self-brute')
  .map(
    (c) =>
      `<div class="claim"><span class="${cls[c.status]}">${c.status}</span> · ${c.claim} <span class="src">(${c.source})</span><div class="res">${c.result}</div></div>`,
  )
  .join('');

if (location.hash === '#shot') window.scrollTo(0, 0);
void LAMBDA;
