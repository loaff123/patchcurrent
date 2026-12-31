"""Verify the bundled clip against the original local ESA tile. Needs GDAL."""
import hashlib
import json
import pathlib
import subprocess
import sys

tile = pathlib.Path(sys.argv[1])
digest = hashlib.sha256(tile.read_bytes()).hexdigest()
if digest != '1602e341e33cf03ccac68ab85fef82f20ee00cc2ea752798ac52d520d8b6e96a':
    raise ValueError('Unexpected S39E144 WorldCover 2021 v200 tile')
cmd = ['gdalwarp', '-q', '-ovr', 'NONE', '-t_srs', 'EPSG:32755', '-te',
       '313000', '5830000', '314800', '5831400', '-ts', '18', '14',
       '-r', 'mode', '-of', 'XYZ', str(tile), '/vsistdout/']
raw = subprocess.check_output(cmd, text=True)
cells = [int(row.split()[2]) for row in raw.splitlines()]
cost = {10: 1, 30: 9, 40: 25, 50: 90, 60: 32}
grid = [[cost[x] for x in cells[i:i+18]] for i in range(0, 252, 18)]
case = dict(grid=grid, source=55, sink=232,
            allowed=[i for i, x in enumerate(cells) if x in (30, 40, 60)])
if sys.argv[2:] == ['--print']:
    print(json.dumps(case, separators=(',', ':')))
else:
    bundled = json.loads(subprocess.check_output(['node','cli.mjs','--example','fieldCase']))
    if case != bundled:
        raise ValueError('WorldCover example mismatch')
    print('Verified all 252 reclassified cells and eligibility')
