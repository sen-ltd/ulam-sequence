# Ulam numbers, the first 10^8 terms

Start with **1, 2**. The next term is the smallest number above the last one that is a sum of two distinct earlier
terms **in exactly one way**: 3, 4, 6, 8, 11, 13, 16, 18, 26, 28, 36, 38, 47, … (OEIS A002858). Stanisław Ulam asked
for their density in 1964; it is still unknown. In 2015 Stefan Steinerberger noticed that the terms avoid half of
every turn of **λ ≈ 2.5714474995**: cos(λ·U(n)) < 0 for every term except 2, 3, 47 and 69.

This repo finds **every Ulam number up to 1,360,000,000**, 100,601,777 terms (the last is 1,359,999,942), with an exact search in plain
JavaScript on one thread (49 minutes), refines λ from those terms, and rechecks what Wikipedia, the OEIS,
Knuth, McCranie, Gibbs and Steinerberger say about the sequence.

![screenshot](assets/screenshot.png)

Demo: https://sen.ltd/portfolio/ulam-sequence/

## Results

- **100,601,777 Ulam numbers up to 1,360,000,000**; the last is 1,359,999,942. One thread, 49 minutes (2,934 s, 2,158 ns per number, while other jobs shared the CPU). Identical to the textbook loop up to 10^6, to the 10,000-term OEIS b-files, and to McCranie's a(5·10^7) = 675,904,508 and a(10^8) = 1,351,856,726.
- **The printed λ = 2.5714474995 is 1.02·10⁻⁹ too large.** With it, cos(λu) < 0 first fails at U(37,952,255) = 513,066,034 and fails for 14,527,063 of the first 10^8 terms (14.4%). The peak of |Σ e^{iθu}| over all terms is **λ = 2.5714474984762** (|S|/K = 0.79857 vs 0.73560 at the printed value), and with it the only exceptions in all 100,601,777 terms are 2, 3, 47, 69 (largest other cos: −0.0353). So Wikipedia's "verified for the first 10^9 Ulam numbers" needs about 12 digits of λ, not the 10 it prints.
- **Wilson's period 21.601584+ is the 5th harmonic of λ**: 2π/(5λ − 4π) = 21.601584.
- **28 of 31 published claims hold** (1 partly, 2 notes). Every OEIS number in range matched: A307331 to 10^9, A033629, A072832, Knuth's gap of 315, McCranie's consecutive-term facts.
- **New counts (not in the OEIS):** numbers ≤ 10^k that are not a sum of two distinct Ulam numbers (A033629's counting function): 10, 130, 1,754, 18,298, 185,879, 1,861,314, 18,623,068, 186,241,265 for k = 2..9; the share settles near 0.1862.
- **Record gaps** up to 1.36·10^9 end with 758 (after 667,752,899), 890 (after 699,497,052) and **1,083 after 966,290,117**. Density 0.073972 at 1.36·10^9.
- **U(2, v)** periods (OEIS A100729/A100730) rechecked for v = 5 … 41 with a 32-bit shift register; v = 41 has period 687,195,466,408 (fundamental difference 2,748,779,069,430).

## The page

- **The number line, folded**: the integers in rows of 22 to 432, with a dot for each Ulam number coloured by its
  phase λ·u mod 2π. At width 216 you see D. W. Wilson's density waves, 21.6 apart.
- **Where the terms sit on the circle**: the phase histogram for any θ. At θ = λ the terms crowd into two humps
  between ¼ and ¾ turn; the outline is all 100,601,777 terms, at the refined and at the printed λ.
- **The spectrum** of the terms below 2^24: every big peak is a multiple of λ folded back into (0, π].
- **Run the search here**: the same exact code in a Web Worker, up to 3·10^7, compared with the stored counts.
- **The regular cousins U(2, v)**: the period of U(2, v) for odd v, from a shift register.
- **Published claims, rechecked**, with the counts up to each power of 10 and the record gaps.

## How the search works

The textbook loop tries, for each n, every earlier term a < n/2 and looks n − a up. That costs O(k) per n: 20 s
for 10^6, half an hour for 10^7, and days for 10^9.

**Phase bins.** Give every term u the phase p(u) = frac(u·θ/2π). Phases add: p(a + b) = p(a) + p(b) mod 1, exactly,
for any real θ. With θ = λ the terms crowd into two arcs, about 0.33–0.48 and 0.56–0.68 turn. Split the circle
into 512 bins and keep each bin's terms in an ascending list. A pair from bins i and j has a phase sum in
[(i + j)/512, (i + j + 2)/512), so for a given n only the bin pairs with i + j ≡ ⌊512·p(n)⌋ or that minus 1 can
hold a split of n. Those pairs are kept in a table per bin sum, and for each pair only the smaller list is
walked. A margin of 10⁻⁶ turn on p(n) covers the rounding of n·θ in doubles (below 2⁻²² for n·θ/2π < 2³¹), so the
answer is exact for every θ; θ only decides the speed (the tests run it with θ/2π = 0.5 and 0.0001 too).

**Small terms first.** Most numbers are not terms because they split in two or more ways, and that shows quickly:
before the bin scan, try n − s for the first 32 terms s. Two hits settle 59% of all n at once.

**A 10-digit λ is not enough.** With Steinerberger's printed 2.5714474995 the search slowed down past 10^8 (the
scan per number went from 15 to 436 table entries by 2.2·10^8). The printed value is 1.02·10⁻⁹ too large, so the
phases of large terms drift: by 2.2·10^8 the two arcs have moved 0.036 turn and start to land in bin pairs that
used to be empty. With θ = 2.57144749847629 (the peak of |Σ e^{iθu}| over the terms below 2·10^8) the same range
takes a third of the time and the whole run to 1,360,000,000 takes 49 minutes (2,158 ns per number).

**λ from the data** (`tools/spectrum.mts`): an FFT of the indicator below 2^24 finds the peak, then the peak is
narrowed on the terms below 2^26, 2^28, 2^30 and 1,360,000,000 (a grid over the previous lobe and a golden-section
polish), with the sums Σ cos/sin(θu) spread over worker threads.

**U(2, v)** (`src/regular.ts`). For odd v ≥ 5 the only even terms of U(2, v) are 2 and 2v + 2 (Schmerl & Spiegel
1994), so an odd n splits as 2 + (n − 2) or (2v + 2) + (n − 2v − 2) and is a term iff exactly one part is. With
o(m) = [2m + 1 is a term], o(m) = o(m − 1) XOR o(m − v − 1): a shift register over GF(2). `tools/regular.mts` runs
it 32 bits at a time (a prefix XOR per word) to check the OEIS periods up to v = 41 (2.7·10^12 numbers per period).

## Run it

```sh
npm install
npm test                                # 16 tests
npm run dev                             # the page
node tools/census.mts 1360000000        # the census (about 49 min, ~3 GB RAM)
node tools/spectrum.mts                 # λ, the spectrum and the cos(λu) check
node tools/regular.mts 20               # U(2, v) periods, OEIS A100729 / A100730
node tools/verify.mts                   # the claims below → runs/verify.json, runs/page.json
```

The census writes `runs/census.json` and the terms to `runs/.cache/terms-<N>.bin` (Int32, 402 MB, not committed).

## Published claims, rechecked

| Source | Claim | What the data says | |
|---|---|---|---|
| this repo | The binned census agrees with the textbook O(N·k) loop | identical up to 10^6 (74,084 terms, 185,879 numbers with no way) | ✅ holds |
| Wikipedia "Ulam number" | The first terms: 1, 2, 3, 4, 6, 8, 11, 13, …, 282 | 54 listed terms all match | ✅ holds |
| Wikipedia (Recaman 1973) | Apart from 1 + 2 = 3, no Ulam number is the sum of the two terms right before it | holds for all 100,601,777 terms | ✅ holds |
| Wikipedia (OEIS A330909) | For n > 2 any three consecutive Ulam numbers are the sides of a triangle | holds for all 100,601,774 triples | ✅ holds |
| Wikipedia (Gibbs & McCranie 2017) | U(n) ≤ U(n−1) + U(n−3) for n > 3, so U(n) < 2·U(n−1) and every n > 1 has an Ulam number in [n, 2n) | bound holds for all 100,601,777 terms; largest U(n)/U(n−1) after n = 3 is 1.5000; [n, 2n) rule holds for every n ≤ 1,359,999,942 | ✅ holds |
| Wikipedia (Gibbs & McCranie 2017) | Among any 5 consecutive integers i … i+4 with i > 4 at most 2 are Ulam numbers | holds up to 1,360,000,000 | ✅ holds |
| Wikipedia (Gibbs & McCranie 2017) | 5n/2 − 7 ≤ U(n) ≤ N(n+1), N = Narayana's cows 1, 1, 1, 2, 3, 4, 6, 9, … | lower bound holds for all 100,601,777 terms (it is loose: U(n) ≈ 13.5·n); upper bound holds, with equality only at n = 1, 2, 3, 4, 5 | ✅ holds |
| Wikipedia; OEIS A002858 (McCranie) | The density seems to be about 0.07398 (Wikipedia); it hovers near 0.074 up to 6.759·10^8 (OEIS) | 100,601,777 terms up to 1,360,000,000: density 0.073972; 0.07408 at 1e+6, 0.07404 at 1e+7, 0.07399 at 1e+8, 0.07398 at 1e+9 | ✅ holds |
| Steinerberger 2015; Wikipedia | cos(2.5714474995·U(n)) < 0 for the first 10^7 Ulam numbers except 2, 3, 47, 69 | exceptions in the first 10,000,000: {2, 3, 47, 69} | ✅ holds |
| Wikipedia "Ulam number" (Hidden structure) | "this has now been verified for the first 10^9 Ulam numbers" (the same inequality with the printed 2.5714474995) | with the printed constant it first fails at U(37,952,255) = 513,066,034 (cos = 0.0017) and fails for 14,527,063 of the first 100,601,777 terms: the printed λ is 1.02e-9 too large, so λ·u drifts by 0.222 turn by U = 1,359,999,942. With the refined λ = 2.57144749848 the exceptions are only 2, 3, 47, 69 (largest other cos: -0.0353) | ⚠️ partly |
| OEIS A002858 b-file (McCranie) | a(1..10000), the Ulam numbers up to 132,788 | all 10,000 match | ✅ holds |
| OEIS A072832 b-file | first differences 1..10000 | all 10,000 match | ✅ holds |
| OEIS A002858 (Knuth 2006) | a(4,952) = 64,420 | a(4,952) = 64,420 | ✅ holds |
| OEIS A002858 (Knuth 2006) | a(4,953) = 64,682 | a(4,953) = 64,682 | ✅ holds |
| OEIS A002858 (McCranie 2012) | a(50,000,000) = 675,904,508 | a(50,000,000) = 675,904,508 | ✅ holds |
| OEIS A002858 (McCranie 2012) | a(100,000,000) = 1,351,856,726 | a(100,000,000) = 1,351,856,726 | ✅ holds |
| OEIS A002858 (Knuth 2006) | There is a gap of 315 between a(18857) and a(18858) | a(18857) = 252,719, a(18858) = 253,034, gap 315 | ✅ holds |
| OEIS A002858 (McCranie 2001, 2016) | 1, 2, 3, 47 are the only x < 6.759·10^8 with x and x + 1 both Ulam numbers (also in the first 2.8·10^10 terms) | x = 1, 2, 3, 47 up to 1,360,000,000 | ✅ holds |
| OEIS A002858 (McCranie 2016) | 3 = 1 + 2 and 131 = 62 + 69 are the only Ulam numbers that are a sum of two consecutive Ulam numbers | 3 = 1 + 2, 131 = 62 + 69 (all 50,302,658 consecutive pairs with sum ≤ 1,360,000,000) | ✅ holds |
| OEIS A072832 (McCranie 2012) | In the first 49,999,999 differences, 1 occurs four times, 36.9% are 2, and some values have not occurred | first 49,999,999: 1 occurs 4 times, 36.93% are 2, largest difference 758, 606 values ≤ 758 never occur (smallest: 6, 11, 14, 16, 18, 21, 23, 26) | ✅ holds |
| OEIS A072832 (Navarrete 2017) | The combined frequency of differences 2 and 3 approaches 50% (49.9% in the first 10,000) | 49.87% in the first 10,000; 50.62% in the first 1,000,000; 50.64% in the first 10,000,000; 50.63% in the first 100,601,776 | ℹ️ note |
| OEIS A002858 (Sloane 2006) | The first 3 million terms lie very close to the line 13.51·n | U(3,000,000)/3,000,000 = 13.5162; U(100,601,777)/100,601,777 = 13.5186 | ✅ holds |
| OEIS A307331 (Gibbs & McCranie 2017) | Number of Ulam numbers below 10^n: 6, 26, 125, 827, 7584, 74083, 740368, 7399353, 73976842, 739778038, … | a(1) = 6, a(2) = 26, a(3) = 125, a(4) = 827, a(5) = 7,584, a(6) = 74,083, a(7) = 740,368, a(8) = 7,399,353, a(9) = 73,976,842: all match (n = 10..12 are beyond this census) | ✅ holds |
| OEIS A307331 | Up to 10^12 the only powers of 10 that are Ulam numbers are 10^6 and 10^11 | up to 1,360,000,000: 10^e is an Ulam number only for e = 6 | ✅ holds |
| Gibbs & McCranie 2017 (via OEIS A307331) | Density estimated from counts to 10^12 as ~0.073979 | 100,601,777 / 1,360,000,000 = 0.073972 | ✅ holds |
| OEIS A033629 b-file (van Tol) | Numbers that are not the sum of two distinct Ulam numbers, 11,944 terms up to 2^16 | all match; counting function (not in the OEIS): 10 ≤ 10^2, 130 ≤ 10^3, 1,754 ≤ 10^4, 18,298 ≤ 10^5, 185,879 ≤ 10^6, 1,861,314 ≤ 10^7, 18,623,068 ≤ 10^8, 186,241,265 ≤ 10^9; share 0.18625 at 1,360,000,000 | ✅ holds |
| OEIS A002858 (D. W. Wilson) | The terms form dense clumps separated by sparse gaps, with period 21.601584+ | 2π/(5λ − 4π) = 21.601584 with the refined λ: the period is the alias of the 5th harmonic of λ; \|S\|/K at 2π/21.601584 is 0.593 (at λ: 0.799) | ✅ holds |
| OEIS A002858 (McCranie 2008) | The ratio of that period (21.6+) to the mean gap (1 in 13.52) is very close to 8/5 | 21.601584 / 13.5186 = 1.59791 (8/5 = 1.6) | ℹ️ note |
| Steinerberger 2015 | λ ≈ 2.5714474995 makes Σ cos(λ·U(n)) ≈ −0.8·N | the argmax of \|Σ e^{iθU}\| over all 100,601,777 terms is θ = 2.57144749848 (printed value differs by 1.02e-9); \|S\|/K = 0.79857 there, 0.73560 at the printed value | ✅ holds |
| OEIS A100729, A100730 | Period of the first differences and fundamental difference of U(2, 2n+1) | n = 2..20: all match (shift register x^{v+1} + x^v + 1) | ✅ holds |
| OEIS A100729 (Akeran) | a(2^k − 1) = 3^(k+1) − 1 | a(3) = 26, a(7) = 80, a(15) = 242 | ✅ holds |

## Sources

- S. M. Ulam, *Problems in Modern Mathematics* (1964); B. Recamán, *Questions on a sequence of Ulam*, Amer. Math.
  Monthly 80 (1973).
- S. Steinerberger, *A hidden signal in the Ulam sequence*, Experimental Mathematics (2017), arXiv:1507.00267.
- P. Gibbs and J. McCranie, *The Ulam numbers up to one trillion* (2017).
- J. Schmerl and E. Spiegel, *The regularity of some 1-additive sequences*, J. Combin. Theory A 66 (1994).
- Wikipedia, *Ulam number* (wikitext in `ref/`); OEIS A002858, A072832, A033629, A100729, A100730, A307331
  (b-files in `ref/`).

## License

MIT © SEN LLC

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/ulam-sequence/
- 📝 記事: https://qiita.com/sen-ltd/items/2e0fbdf6f0c89a7c06f0
<!-- /sen-publish:links -->
