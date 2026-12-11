import { UlamBins } from './ulam.ts';
import { regularPeriodSerial } from './regular.ts';

self.onmessage = (e: MessageEvent) => {
  const msg = e.data as { kind: 'run'; N: number } | { kind: 'reg'; v: number };
  const t0 = performance.now();
  if (msg.kind === 'run') {
    const G = new UlamBins(msg.N, { f: 2.57144749847629 / (2 * Math.PI) });
    G.runTo(msg.N);
    const ms = performance.now() - t0;
    const tail: number[] = [];
    for (let n = msg.N; n > 0 && tail.length < 5; n--) if (G.has(n)) tail.unshift(n);
    self.postMessage({ kind: 'run', N: msg.N, k: G.k, zero: G.zero, quick: G.quick / msg.N, ms, tail });
  } else {
    const r = regularPeriodSerial(msg.v, 2e8);
    self.postMessage({ kind: 'reg', v: msg.v, P: r?.P ?? 0, ones: r?.ones ?? 0, ms: performance.now() - t0 });
  }
};
