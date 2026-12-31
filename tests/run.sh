#!/bin/sh
set -eu
mkdir -p dist
node cli.mjs >dist/demo.json
cmp evidence/demo.json dist/demo.json
node cli.mjs --example fieldCase >dist/example.json
node cli.mjs dist/example.json >dist/report.json
node cli.mjs --verify dist/report.json
node cli.mjs --csv dist/report.json >dist/plans.csv
node cli.mjs --study >dist/study.json
node -e 'const r=require("./dist/report.json");r.pairs[5].r+=1;console.log(JSON.stringify(r))' >dist/broken.json
if node cli.mjs --verify dist/broken.json >dist/failure.log 2>&1; then exit 1; fi
grep -Fx 'Report differs from replay' dist/failure.log
node tests/core.mjs >dist/core.json
cat dist/core.json
python3 -B tests/oracle.py >dist/oracle.json
cat dist/oracle.json
if [ -n "${TILE:-}" ]; then python3 -B tests/landcover.py "$TILE" >dist/clip.txt;cat dist/clip.txt; fi
if [ "${BENCH:-0}" = 1 ]; then
  node tests/bench.mjs
  node tests/sensitivity.mjs >dist/sensitivity.json
  cat dist/sensitivity.json
fi
if [ "${BROWSER:-0}" = 1 ]; then
  node tests/browser.mjs >dist/browser.txt
  cat dist/browser.txt
fi
