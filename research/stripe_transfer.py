"""W41. Test a stripe on a different Roman visit. Eight fixed comparisons, no network."""
import argparse
import json
from urllib.parse import urlsplit

from streak import AP, CORE, RING, TEST, TRAIN, WEB, X, Y, checksum, f, np, read, stripe

PLAN = '3a6e954ba1983b29de810da21f6a02e3b789da0464fffa1cb810032c802d2a18'
COMMIT = 'b0b768726c9f15c4d1cc4ed7da0e0cee66259517'
W37 = '740735b42cba4213e57425b5c576b609fa89637402380494a9ed5b42d86f281c'
REPO = 'https://github.com/bnello2021/the-new-frontiers-project'
DATES = ['2026-10-07', '2026-10-14', '2026-10-29', '2026-11-06']


def verify():
    if checksum('research/transfer-plan.md') != PLAN or checksum('research/streak.py') != W37:
        raise ValueError('The locked plan or geometry implementation differs.')
    pins = read('research/audit-inputs.json')['W41']
    paths = {'public' + urlsplit(t['url']).path: t['sha256']
             for t in read('public/packets/W41.json')['inputs']}
    if len(paths) != 12 or paths != pins:
        raise ValueError('W41 packet changed.')
    for path, expected in pins.items():
        if checksum(path) != expected:
            raise ValueError('Changed input ' + path)
    return pins


def geometry(line):
    return (line['angle'], line['offset'], line['width']) if 'angle' in line else None


def distance(a, b):
    d = abs(a - b)
    return min(d, 180 - d)


def shape_from(others):
    """Axial medoid of three ordered training visits. min() breaks ties by input order."""
    assert len(others) == 3
    if any(v is None for v in others):
        return None
    angles = [t[0] for t in others]
    angle = min(angles, key=lambda a: sum(distance(a, b) for b in angles))
    shifts = [-d if abs(theta - angle) > 90 else d for theta, d, _ in others]
    return angle, sorted(shifts)[1], sorted(t[2] for t in others)[1]


def descriptor(params):
    if params is None:
        return None
    theta, shift, width = params
    boundaries = [key for key, flag in [('offset', abs(shift) == 5), ('width', width in (1, 3))] if flag]
    return dict(angle=theta, offset=shift, width=width, boundaries=boundaries)


def train(block, params, positive_score=True):
    """No pixel from the validation annulus or center is available to the fit."""
    meta = {'shape': descriptor(params), 'usable': False}
    if params is None:
        return {**meta, 'reason': 'missing training candidate'}, None
    template, dist, left = stripe(*params)
    width = params[2]
    sky_mask = TRAIN & (dist >= 2.5 * width)
    fit = TRAIN & (dist <= width)
    sides = (fit & left, fit & ~left)
    counts = [int(np.count_nonzero(m)) for m in (sky_mask, *sides)]
    meta.update(skyPixels=counts[0], fitPixels=counts[1:])
    if min(counts) < 5:
        return {**meta, 'reason': 'insufficient training support'}, None
    sky = np.median(block[sky_mask])
    heights = [np.median((block[m] - sky) / template[m]) for m in sides]
    height = min(heights)
    meta.update(background=f(sky), heights=list(map(f, heights)), height=f(height))
    if height <= 0 or not positive_score:
        return {**meta, 'reason': 'nonpositive height or score'}, None
    return {**meta, 'usable': True}, (sky, height * template)


def score(block, transfer, candidate, positive_score):
    """Fit each model separately. Score all three predictions on identical pixels."""
    outer = np.where(TRAIN, block, np.nan)
    assert np.isfinite(outer[TRAIN]).all() and np.isfinite(block[TEST]).all()
    first, fixed = train(outer, transfer)
    second, local = train(outer, candidate, positive_score)
    base = np.median(outer[TRAIN])
    stats = dict(transferred=first, sameDate=second, constant=f(base), passed=False,
                 beatsSameDate=False, losses={}, testPixels=[0, 0])
    blank = np.zeros_like(block)

    def reject(reason):
        return {**stats, 'reason': reason}, blank

    if transfer is None:
        return reject(first['reason'])
    _, distance_to_line, negative = stripe(*transfer)
    test = TEST & (distance_to_line <= 1.5 * transfer[2])
    sides = [test & negative, test & ~negative]
    stats['testPixels'] = [int(m.sum()) for m in sides]
    if min(stats['testPixels']) < 5:
        return reject('insufficient validation support')

    def losses(model):
        sky, field = (base, blank) if model is None else model
        return np.array([np.median(np.abs(block[m] - sky - field[m])) for m in sides])

    def record(name, errs):
        stats['losses'][name] = dict(a=f(errs[0]), b=f(errs[1]), mean=f(errs.mean()))

    null, same = losses(None), losses(local)
    record('constant', null)
    record('sameDate', same)
    if fixed is None:
        return reject(first['reason'])
    trial = losses(fixed)
    record('transferred', trial)
    wins = trial < null
    stats.update(improved=wins.tolist(), beatsSameDate=bool(trial.mean() < same.mean()))
    if not all(wins):
        failed = 'both sides' if not any(wins) else ('side B' if wins[0] else 'side A')
        return reject('did not improve on ' + failed)
    return {**stats, 'passed': True, 'reason': 'improved on both sides'}, fixed[1]


def aperture(block):
    return (block[AP] - np.median(block[RING])).sum()


def synthetic():
    assert not (CORE & (TEST | TRAIN)).any() and not (TRAIN & TEST).any()
    assert shape_from([(178, -2, 3), (0, 2, 2), (2, 2, 1)]) == (0, 2, 2)
    assert shape_from([(60, 2, 1), (0, 0, 3), (120, 1, 2)])[0] == 60
    assert shape_from([None, (0, 1, 2), (0, 0, 1)]) is None
    geometry0 = (38, 1, 2)
    pixels = 0.15 + stripe(*geometry0)[0]
    result, field = score(pixels, geometry0, geometry0, True)
    assert result['passed'] and not result['beatsSameDate']
    assert result['transferred']['usable']
    changed = pixels.copy()
    changed[CORE] += 900
    other, correction = score(changed, geometry0, geometry0, True)
    assert result == other and np.array_equal(field, correction)
    assert abs(aperture(changed - correction) - aperture(pixels - field) - 900 * AP.sum()) < 1e-8
    masked = pixels.copy()
    masked[CORE] = np.nan
    assert score(masked, geometry0, geometry0, True)[0] == result
    constant = np.full_like(pixels, 4.0)
    flat, zero = score(constant, geometry0, geometry0, True)
    assert not flat['passed'] and not zero.any() and flat['losses']['constant']['mean'] == 0
    missing, _ = score(pixels, None, geometry0, True)
    assert not missing['passed']
    poor, _ = score(pixels, geometry0, geometry0, False)
    assert poor['losses']['constant'] == poor['losses']['sameDate']


def build():
    pins = verify()
    source = read('public/data/revisit.json')['records']
    prior = read('public/data/streak.json')['measurements']
    pending = []
    for label in ('R', 'C3'):
        position = next(t for t in source if t['label'] == label)
        previous = [t for t in prior if t['label'] == label]
        assert [t['date'] for t in previous] == DATES == [e['date'] for e in position['epochs']]
        assert all('public' + p['path'] in pins for p in position['inputs'])
        arrays = [np.load(WEB / p['path'][1:], allow_pickle=False) for p in position['inputs']]
        frames = np.concatenate(arrays)[:, ::-1, :]
        assert frames.shape == (4, 128, 128)
        for k, old in enumerate(previous):
            block = frames[k, Y + position['y'], X + position['x']].astype('f8')
            assert np.isfinite(block).all()
            dates = [i for i in range(4) if i != k]
            shape = shape_from([geometry(previous[i]['line']) for i in dates])
            candidate = old['line']
            stats, correction = score(np.where(CORE, np.nan, block), shape,
                                      geometry(candidate), candidate['score'] > 0)
            stats['sameDate']['acceptedInW37'] = candidate['accepted']
            row = dict(label=label, date=DATES[k], training=[DATES[i] for i in dates], **stats)
            pending.append((row, old, block, correction))

    # Read the central aperture only after freezing every out-of-sample decision.
    assert len(pending) == 8
    rows = []
    for row, old, block, correction in pending:
        original = aperture(block)
        assert abs(original - old['original']['aperture']) < 1e-8
        adjusted = aperture(block - correction)
        same_date = old['corrected']['aperture']
        row['sums'] = dict(original=f(original), sameDate=same_date, transferred=f(adjusted),
                           sameDateChange=old['difference'], transferredChange=f(adjusted - original))
        rows.append(row)

    summary = {}
    for label in ('R', 'C3'):
        group = [r for r in rows if r['label'] == label]
        assert len(group) == 4
        summary[label] = dict(
            n=len(group), passed=sum(r['passed'] for r in group),
            beatsSameDate=sum(r['beatsSameDate'] for r in group),
            boundary=sum(bool((r['transferred']['shape'] or {}).get('boundaries')) for r in group),
            contrast={key: f(group[3]['sums'][key] - group[2]['sums'][key])
                      for key in ('original', 'sameDate', 'transferred')})
    return dict(task='W41', context='R18', plan=REPO + '/blob/' + COMMIT + '/research/transfer-plan.md',
                planSHA256=PLAN, inputs=pins, widthUnit='pixels (Gaussian sigma)',
                angle='Degrees from right toward down, axial modulo 180. Positive normal points along (-sin, cos).',
                score='Median absolute error in each half of a common validation mask. Pass requires a strict improvement over a constant on both sides. Comparisons use unrounded losses.',
                sameDate='Losses use the W37 candidate before validation, or a constant if unsupported. Aperture sums use the original W37 decision.',
                sums='Radius 3 pixels, sky annulus 7 to 11 pixels, native array sums. Contrast is November 6 minus October 29.',
                limits='Selected coadds, shared training visits, no calibrated flux uncertainty or separate detector images. Repetition alone cannot identify an object or distinguish detector and sky features.',
                summary=summary, measurements=rows)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--synthetic-only', action='store_true')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    synthetic()
    print('Passed axial wrap, sign, flat, missing, crossing line and hidden-center controls.')
    if not args.synthetic_only:
        dataset = build()
        output = json.dumps(dataset, ensure_ascii=False, allow_nan=False, separators=(',', ':')) + '\n'
        path = WEB / 'data/transfer.json'
        if args.write:
            path.write_text(output, encoding='utf8', newline='\n')
        elif path.read_text('utf8') != output:
            raise ValueError('W41 evidence differs from the published result.')
        print(json.dumps(dataset['summary']))
