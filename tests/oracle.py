"""Rebuild the circuit for each intervention. Eliminate stars using positive
conductances and recover potentials by reversing the elimination order.
Small cases use exact rational arithmetic. The field sample uses floats.
"""

from copy import deepcopy
from fractions import Fraction
from itertools import combinations
import json
import math
from pathlib import Path
from random import Random
import subprocess


ROOT = Path(__file__).resolve().parents[1]
SEED = 240193
N_RANDOM = 200


def require(ok, context):
    if not ok:
        raise AssertionError(context)


def cli(*args, data=None, reject=False):
    cmd = ['node', 'cli.mjs', *args]
    result = subprocess.run(cmd, cwd=ROOT, input=json.dumps(data), text=True,
                            capture_output=True, timeout=60)
    if reject:
        require(result.returncode == 1 and result.stderr.strip(), (cmd, result.stderr))
        return
    require(result.returncode == 0, (cmd, result.stderr))
    return None if '--verify' in args else json.loads(result.stdout)


def close(value, reference):
    return (type(value) in (float, int) and math.isfinite(value)
            and abs(value - float(reference)) <= 1e-8 * max(1, abs(float(reference))))


def edges(case, ids, exact=False):
    grid = case['grid']
    costs = [x for row in grid for x in row]
    for cell in ids:
        costs[cell] = 1
    width = len(grid[0])
    for i, cost in enumerate(costs):
        if not cost:
            continue
        for j in (i-width, i-1 if i % width else -1):
            if j >= 0 and costs[j]:
                denom = cost + costs[j]
                yield i, j, Fraction(2, denom) if exact else 2/denom


def circuit(case, ids, exact=True):
    a, b = case['source'], case['sink']
    neighbors = [{} for row in case['grid'] for _ in row]
    for i, j, g in edges(case, ids, exact):
        neighbors[i][j] = neighbors[j][i] = g
    history = []
    # Eliminating one internal node joins all remaining incident nodes.
    # Parallel conductances add, including a pre-existing direct link.
    for k, star in enumerate(neighbors):
        if k in (a, b) or not star:
            continue
        total = sum(star.values())
        history.append((k, star, total))
        for j in star:
            del neighbors[j][k]
        for i, j in combinations(star, 2):
            new = neighbors[i].get(j, 0) + star[i]*star[j]/total
            neighbors[i][j] = neighbors[j][i] = new
    voltage = [0]*len(neighbors)
    voltage[a] = 1/neighbors[a][b]
    for k, star, total in reversed(history):
        voltage[k] = sum(voltage[j]*g for j, g in star.items())/total
    return voltage


def check_field(case, ids, observed=None):
    if observed is None:
        observed = cli('--field', data=dict(input=case, ids=ids))
    exact = len(case['grid'])*len(case['grid'][0]) <= 20
    ref = circuit(case, ids, exact)
    v, flow = observed['potential'], observed['current']
    a, b = case['source'], case['sink']
    require(len(v) == len(flow) == len(ref), 'field length')
    require(close(observed['r'], ref[a]), 'field resistance')
    require(all(map(close, v, ref)), 'field voltage')
    balance, current = [0]*len(v), [0]*len(v)
    energy = 0
    for i, j, g in edges(case, ids):
        f = (v[i]-v[j])*g
        balance[i] += f
        balance[j] -= f
        current[i] += abs(f)/2
        current[j] += abs(f)/2
        energy += (v[i]-v[j])*f
    require(close(energy, ref[a]), 'power')
    current[a] = current[b] = 1
    for i in range(len(v)):
        require(close(balance[i], int(i == a)-int(i == b)), ('current balance', i))
        require(close(flow[i], current[i]), ('throughput', i))


def expectation(case):
    allowed = sorted(case['allowed'])
    r = {ids: circuit(case, ids)[case['source']]
         for k in range(3) for ids in combinations(allowed, k)}
    require(all(value <= r[()] for value in r.values()), 'monotonicity')
    return r


def check_report(case, report, scores):
    require(report['input'] == case, 'input')
    require(close(report['base'], scores[()]), 'base resistance')
    buckets = {}
    for k, field in enumerate(['singles', 'pairs'], 1):
        options = [ids for ids in scores if len(ids) == k]
        buckets[k] = options
        require(len(options) == len(report[field]), field)
        for ids, result in zip(options, report[field], strict=True):
            require(ids == tuple(result['ids']), ('ID coverage', ids))
            require(close(result['r'], scores[ids]), ('wrong score', ids, result, scores[ids]))

    def pick(options):
        limit = min(scores[ids] for ids in options) + max(1, scores[()])/10**10
        return min(ids for ids in options if scores[ids] <= limit)

    singles, pairs = buckets[1], buckets[2]
    first = pick(singles) if singles else None
    if pairs:
        best = pick(pairs)
        greedy = pick([ids for ids in pairs if first[0] in ids])
        second = pick([ids for ids in singles if ids != first])
        standalone = tuple(sorted(first + second))
    else:
        best = greedy = standalone = first
    for name, ids in [('best', best), ('greedy', greedy), ('standalone', standalone)]:
        obj = report[name]
        if ids is None:
            require(obj is None, name)
        else:
            require(tuple(obj['ids']) == ids and close(obj['r'], scores[ids]), (name, ids, obj))


def cases():
    yield dict(grid=[[1, 20, 40, 1], [0, 8, 9, 0]],
               source=0, sink=3, allowed=[5, 6, 2, 1])
    yield dict(grid=[[1, 8, 1], [8, 0, 8], [1, 8, 1]],
               source=0, sink=8, allowed=[1, 3, 5, 7])
    yield dict(grid=[[1, 1, 1], [0, 90, 0], [0, 4, 0]],
               source=0, sink=2, allowed=[4, 7])
    yield dict(grid=[[1, 1], [1, 1]], source=0, sink=3, allowed=[])
    yield dict(grid=[[1, 100], [0, 1]], source=0, sink=3, allowed=[1])
    rng = Random(SEED)
    for _ in range(N_RANDOM):
        h, w = rng.randint(2, 4), rng.randint(2, 5)
        # Grow one connected patch and leave the other cells blocked.
        active = {rng.randrange(h*w)}
        size = rng.randint(max(2, h*w//2), h*w)
        while len(active) < size:
            fringe = [i for i in range(h*w) if i not in active and any(
                abs(i//w-j//w) + abs(i%w-j%w) == 1 for j in active)]
            active.add(rng.choice(fringe))
        a, b = rng.sample(sorted(active), 2)
        cells = [rng.choice([1, 2, 3, 8, 100, rng.randint(4, 99)]) if j in active else 0
                 for j in range(h*w)]
        pool = [i for i, cost in enumerate(cells) if cost > 1 and i not in (a, b)]
        allowed = rng.sample(pool, min(len(pool), rng.randint(4, 8)))
        yield dict(grid=[cells[j:j+w] for j in range(0, h*w, w)],
                   source=a, sink=b, allowed=allowed)


def corrupt(case, report, scores):
    cli('--verify', '-', data=report)
    damaged = deepcopy(report)
    damaged['pairs'][0]['r'] += 0.5
    omitted = deepcopy(report)
    omitted['pairs'].pop()
    reranked = deepcopy(report)
    reranked['best'] = next(x for x in report['pairs'] if x != report['best'])
    for broken in [damaged, omitted, reranked]:
        cli('--verify', '-', data=broken, reject=True)
        try:
            check_report(case, broken, scores)
        except AssertionError:
            continue
        raise AssertionError('missed corrupted report')
    view = cli('--field', data=dict(input=case, ids=[]))
    check_field(case, [], view)
    view['current'][1] += 0.2
    try:
        check_field(case, [], view)
    except AssertionError:
        return
    raise AssertionError('missed corrupted current')


def field_sample():
    case = cli('--example', 'fieldCase')
    report = cli('-', data=case)
    scores = {ids: circuit(case, ids, exact=False)[case['source']]
              for k in range(3) for ids in combinations(sorted(case['allowed']), k)}
    check_report(case, report, scores)
    check_field(case, [])
    check_field(case, report['best']['ids'])
    return len(scores)


def main():
    inputs = list(cases())
    circuits = shared = blocked = checked = 0
    # Anchor the oracle to series, parallel and dead-end circuits.
    require(circuit(inputs[1], ())[0] == 9, "two equal arms in parallel")
    require(circuit(inputs[2], (4, 7))[0] == 2, "dangling branch")
    require(circuit(inputs[3], ())[0] == 1, "unit square")
    require(circuit(inputs[4], ())[0] == 101, "series path")
    for offset in range(0, len(inputs), 12):
        batch = inputs[offset:offset+12]
        reports = cli('--batch', data=batch)
        for i, (case, report) in enumerate(zip(batch, reports, strict=True), offset):
            scores = expectation(case)
            try:
                check_report(case, report, scores)
            except AssertionError as error:
                raise AssertionError((i, case, error.args)) from error
            if i == 1:
                require(report['best']['ids'] == [1, 5], 'lexicographic tie')
                require(scores[1, 5] == scores[3, 7] == Fraction(36, 11), 'equal arms')
            if i == 0:
                corrupt(case, report, scores)
            if i < 5 or i % 31 == 0:
                probes = [[]]
                if report['best']:
                    probes.append(report['best']['ids'])
                for ids in probes:
                    check_field(case, ids)
                    checked += 1
            circuits += len(scores)
            shared += sum(tuple(sorted([u, v])) in scores for u, v, g in edges(case, []))
            blocked += int(any(0 in row for row in case['grid']))
    require(shared > 100, 'shared-edge coverage')
    print(json.dumps(dict(seed=SEED, fullReports=len(inputs), rationalCircuits=circuits,
                          adjacentPairs=shared, blockedGrids=blocked, smallFields=checked,
                          fieldCircuits=field_sample(), fieldViews=2,
                          rejected=['wrong_score', 'missing_pair', 'wrong_best', 'wrong_current']),
                     sort_keys=True))


if __name__ == '__main__':
    main()
