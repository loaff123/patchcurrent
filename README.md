# Patchcurrent

[Open Patchcurrent · 在线实验台](https://loaff123.github.io/patchcurrent/)

Choosing the two strongest individual patches reduces modelled resistance by 14.59% in the opening example. Picking the best cell and then its best partner gets 19.03%. Evaluating the pair together finds a crossing worth **30.76%**.

Patchcurrent is a small landscape connectivity workbench for field teams, classrooms and community mapping workshops. Compare every eligible pair on a resistance grid, inspect how current shifts, and see how the ranking changes when land-cover costs are uncertain. Calculations run locally. [简体中文](#景观连通性实验台)

## Try the map

Serve this directory with `python3 -m http.server 8000 --bind 127.0.0.1` and open <http://127.0.0.1:8000/>. No build or remote map service is required.

1. Start on the synthetic grid. Switch between **Greedy** and **Joint search**. Compare **Current before** and **Current after**. The map uses a square-root colour scale.
2. Clear the selection. Pick cell 37 and ask for its best partner. The benefit of changing 37 and 38 together exceeds the sum of changing each separately by 2.02 resistance units. Click a dotted cell or use arrow keys and Space. Swipe the map sideways on a narrow screen.
3. Select **Melbourne**. Vary the grassland and built-up costs. Try **Minimise loss** to see the pair with the smallest maximum shortfall across the 16 settings. The settings download contains every pair's worst loss. The regular JSON and CSV downloads contain **all alternatives for the current costs**, regardless of the highlighted pair.
4. Use **Edit JSON** or **Load file** for a custom grid. Importing a report recomputes from the input. Keep field records and personal data out of examples you share.

## Run the Melbourne example offline

Run `node cli.mjs` with Node 22.18 or newer. No runtime dependencies. The 252 cells are derived from ESA WorldCover. With the example assumptions, cells 180 and 217 reduce effective resistance from 14.07483 to 12.41893. All three selection methods in the interface agree here.

```sh
node cli.mjs --example fieldCase > landscape.json
node cli.mjs landscape.json > report.json
node cli.mjs --verify report.json
node cli.mjs --csv report.json > plans.csv
node cli.mjs --study > study.json
echo '{"input":{"grid":[[1,100],[1,1]],"source":0,"sink":3,"allowed":[1]},"ids":[1]}' | node cli.mjs --field
```

The last command returns resistance 1 within rounding, plus one potential and through-current per cell. A compact input for the normal solver follows.

```json
{"grid":[[1,8,1],[8,0,8],[1,8,1]],"source":0,"sink":8,"allowed":[1,3,5,7]}
```

Both routes tie in this example. The first winning pair by numeric ID is [1,5], with resistance 36/11.

- Use 2–20 rows and 2–20 columns. Integers 1–100 are relative costs. Zero blocks a cell completely. All nonzero cells must form one side-connected component.
- IDs start at 0 and run left to right across successive rows. Choose distinct open terminals and 0–200 distinct, non-terminal candidate IDs with cost above 1.
- Each intervention sets a cell to 1. Pick two when available, otherwise use the single option or return null for no options. Only side neighbours connect. An edge has the average resistance of its endpoints.
- The CLI accepts 16 MiB of UTF-8 JSON and the browser 8 MiB. Batch input is an array of up to 100 grids with the sum of squared candidate counts at most 300,000. See `node cli.mjs --help`.

## Reproduce

Run `sh tests/run.sh` for offline checks using Node and Python 3.11+. For the performance, sensitivity and browser suites, install Chromium and run `npm ci --ignore-scripts` followed by `BENCH=1 BROWSER=1 sh tests/run.sh`. Set `CHROMIUM` if the executable is outside /usr/bin/chromium. The [technical report](REPORT.md) covers the solver, independent checks, data extraction and limits.

This exercise measures a circuit property under assumed costs. It does not estimate wildlife movement, the ecological value of grasslands, land availability or restoration feasibility. [Code under MIT and data terms](LICENSE).

© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [Zanaga et al., ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Melbourne example was clipped, reprojected, aggregated and assigned illustrative costs.

## 景观连通性实验台

当预算只能改变两块地时，逐块排名会遗漏相邻地块的互补效果。默认合成案例中，独立排名、逐步贪心和联合搜索分别使等效阻力降低 14.59%、19.03% 和 30.76%。清空选择后，点选 37 号地块并添加最佳搭档，再对比改造前后的电流。键盘可用方向键和空格，小屏可左右滑动地图。

切换到墨尔本示例，调整草地与建成区的假设阻力。系统对 16 组假设逐一寻找最优地块对，再计算固定选择在各情景中少获得多少个百分点的降幅。「最小化损失」选择最大损失最小的一对。常规 JSON 和 CSV 导出当前假设下的全部备选，情景下载另存跨假设比较。导入旧报告会根据输入重新计算。

使用 Node 22.18 或更新版本执行 `node cli.mjs` 即可离线运行墨尔本样例，无需安装依赖。上方命令可导出输入、完整报告、表格和敏感性结果。也可运行 `python3 -m http.server 8000 --bind 127.0.0.1` 并访问本机 8000 端口，点击「简中」。使用 Python 3.11+ 和 Node 运行 `sh tests/run.sh` 可离线复核。

网格宽高各 2–20，阻力为 1–100 的整数，0 表示阻隔。可通行区域必须共边连通。编号从左上角 0 开始逐行递增。两个端点须不同且可通行。候选地块最多 200 个，不能重复、包含端点或使用阻力小于 2 的地块。每次将选中地块的阻力降到 1，最多选两块。

墨尔本地表类别来自上方署名的 ESA WorldCover 数据，经过重投影、聚合和重新赋值。阻力、端点和干预方案均为教学假设。模型不衡量草地的保护价值，不能据此预测动物迁移或决定实际用地。
