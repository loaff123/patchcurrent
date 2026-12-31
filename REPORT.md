# Patchcurrent technical report

## What a current map leaves open

Two cells spanning a narrow crossing can be unremarkable individually. Reducing just one cost leaves a large resistance on the shared edge. Reducing both can open a new route. A bright current cell, conversely, may already have good alternatives. The question here is how much a particular change lowers the **two-terminal effective resistance** of the entire network.

[Circuitscape](https://circuitscape.org/) covers general connectivity modelling. The [manual, calculation options](https://docs.circuitscape.org/Circuitscape.jl/latest/assets/Circuitscape.jl.pdf) describes four-neighbour and average-resistance settings. I use those choices explicitly. Patchcurrent adds a compact all-pairs intervention experiment with inspectable alternatives, current redistribution and a finite cost sensitivity study. There is no benchmark claim against Circuitscape. Community workshop use is an intended application, untested with users.

## From the raster to all pairs

A side-sharing pair of open cells i,j has conductance g = 2/(cᵢ+cⱼ). Assign one unit of input current to A and ground B. Solving the grounded graph Laplacian L v = e_A gives R = v_A. Each node's current display is half the sum of absolute incident flows g(vᵢ−vⱼ), except the two terminals which display one. Blocked cells have no edges and display zeros.

The open graph must be connected. Grounding makes L positive definite. The implementation leaves grounded and blocked rows as independent identity rows with zero forcing. In row-major order the half bandwidth is at most the raster width. A banded Cholesky factorisation gives v and the inverse columns needed at affected edge endpoints. The grounded column is defined as zero. The selected map is solved afresh so current layers can be checked against the low-rank ranking.

For each option, collect the union of incident edges. Let U contain their signed incidence columns with the ground entry removed. D is diagonal with positive conductance increments. Compute each increment from the final endpoint costs, including both endpoints of a shared edge exactly once. Woodbury gives the decrease in effective resistance

    ΔR = (Uᵀv)ᵀ (D⁻¹ + Uᵀ L⁻¹ U)⁻¹ (Uᵀv).

The inner matrix is positive definite even for dependent incidence columns. Its order is at most eight. A small Cholesky solve gives the squared norm used for ΔR. For n cells, width w, k candidate cells and m required inverse columns, factorisation and solves cost O(nw² + mnw). Evaluating all pairs costs O(k²) with a bounded per-pair matrix. Storage is O(n² + k²) because dense arrays simplify indexing at the enforced 400-cell limit.

All feasible pairs are scored in double precision. Numeric lexicographic order breaks ties within 10⁻¹⁰ × max(1, initial R) of the minimum. An optimum is conditional on this tolerance, the supplied grid and exactly two equal-cost actions, or fewer if unavailable. No extrapolation to larger budgets is assumed. CSV records the baseline with both IDs blank. Infeasible inputs fail before solving. CLI verification replays and compares the parsed report exactly under the same runtime. It does not establish data provenance.

## Melbourne data and sensitivity

Zanaga et al. (2022), [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium.

I selected a mixed urban and vegetated window after viewing several clips near Melbourne. It is an illustration. Reprojection to WGS 84 / UTM zone 55S (EPSG:32755), clipping to easting 313000–314800 and northing 5830000–5831400 metres, and mode resampling of the original resolution produce an 18-column, 14-row array of 100 m cells. IDs 55 and 232 are illustrative terminals. The [reconstruction script](tests/landcover.py) checks the source SHA-256 and compares every class-derived cost and candidate ID. Run with GDAL 3.10.3 and a local copy of the [original tile](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S39E144_Map.tif).

```sh
python3 tests/landcover.py ESA_WorldCover_10m_2021_v200_S39E144_Map.tif
```

| Class | Count | Assumed resistance | Eligible |
|---|---:|---:|---|
| 10 Tree cover | 99 | 1 | No |
| 30 Grassland | 39 | 9 | Yes |
| 40 Cropland | 2 | 25 | Yes |
| 50 Built-up | 110 | 90 | No |
| 60 Bare or sparse vegetation | 2 | 32 | Yes |

The costs represent a hypothetical preference for tree cover. Real grassland may itself have high conservation value. Aggregation can erase narrow features. Routes cannot leave the window. No local movement, site condition, cost or tenure data inform these assignments.

With grassland costs {3,6,9,18} and built-up costs {30,60,90,100}, hold the other classes and eligibility fixed. For each setting s and pair p, measure the shortfall in percentage points as 100 × (Rₛ(p) − min Rₛ)/Rₛ(initial). Choose the pair minimising the maximum shortfall, breaking ties within 10⁻⁸ percentage points by ID. Five different pairs win across the settings. The default 180,217 loses up to 2.57460 points. The minimax choice 163,181 loses at most 1.32400 points, worst at grassland 6 and built-up 30. The [direct recalculation](evidence/sensitivity.json) checks all 14,448 pairs over the 16 settings. This bound applies only to those settings.

## Validation

| Check | Acceptance rule | Result |
|---|---|---|
| Independent star elimination | ≥180 complete small reports, scaled error ≤10⁻⁸ and winning IDs match | [205 reports](evidence/oracle.json), 2,698 rational circuits, including 449 adjacent pairs. All 947 Melbourne circuits also checked with floating-point star elimination |
| Potentials and through-current | Conservation, electrical power and independent voltage reconstruction | 21 small and 2 Melbourne field comparisons passed |
| Analytic stress | Series formula for 209 open cells and 200 candidates | [19,900 pairs](evidence/core.json) matched. Adjacent upgrades include their shared edge once |
| Negative controls | Reject damaged reports, impossible topology and bad fields | Wrong score, missing pair, wrong winner, corrupted current, unknown field flag and malformed grids detected |
| Full range | 12 trials, nearest-rank p95 under 2 s, process peak under 400 MiB | 120.25 ms p95 and 107.86 MiB peak RSS |
| Static site at project path | Keyboard, mobile, downloads, no unexpected requests, console errors or axe violations | [Chromium 156](evidence/browser.txt) at 1280, 390 and 320 px, 36 axe scans, 18 JSON replays, CSV and sensitivity exports compared to CLI |

The [benchmark](tests/bench.mjs) generates 220 grids of 7–10 columns by 6–9 rows, 10–18 candidates and no blocked cells (seed 204801). Each method selects two cells. Independent ranking takes the two best individual gains, greedy fixes the best single cell then scores all its partners, and the current heuristic takes the two eligible cells carrying the most initial current. Scores come from the same table and simple methods receive no extra interventions. Comparisons treat differences within 10⁻⁸ × max(1, initial R) as ties.

| Method | Worse than joint | Tied | Opening example reduction | Melbourne reduction |
|---|---:|---:|---:|---:|
| Highest current | 207 | 13 | 19.03% | 10.28% |
| Independent | 86 | 134 | 14.59% | 11.76% |
| Greedy | 12 | 208 | 19.03% | 11.76% |
| Joint search | 0 | 220 | 30.76% | 11.76% |

These are synthetic trial frequencies. Greedy matched joint search in most trials. The default synthetic crossing was deliberately chosen to show interaction. See [raw gaps and counterexamples](evidence/baseline.json). A separate seed, 240193, controls the small rational checks including blocked cells.

For timing, both implementations evaluated the entire same list of singles and pairs on a single thread, alternating order. One used updates and the other rebuilt a circuit and current field per option. Across 23,900 baseline and intervention scores the suite took 130.11 ms with updates and 1,808.92 ms with fresh solves. Maximum absolute difference divided by max(1, reference R) was 2.12 × 10⁻¹³ across the suite and two examples. Fresh solves also generate the current arrays. Timing compares these implementations and does not measure a greedy-only shortcut. The twelve full 20×20 trials with 200 eligible cells followed the comparisons. The reported p95 is their maximum. Runtime depends on hardware and load. [Raw timings and environment](evidence/bench.json) use Node 24.22.3 on x64 Linux, AMD EPYC 9V74. Python 3.12.14 ran the oracle.

Review found a misspelled selection key could silently show the original field. The CLI now requires exactly input and ids. A modal heading skipped a level in the first accessibility check and was corrected. Automated Chromium tests use emulated viewports. Physical devices and assistive technology remain untested.

## Implementation and rights

engine.mjs handles topology, circuit calculations and scores. study.mjs runs the cost sweep. The CLI and browser share these files, the strict parser and examples. The browser sends no grid to a server. The original source and constructed examples use MIT. The adapted Melbourne data retain the CC BY 4.0 terms above. The browser checks install Playwright and its core (Apache-2.0), axe-core (MPL-2.0) and optional macOS fsevents (MIT) from the lockfile. No dependency code, GIS tools or raw tiles are distributed with the site.
