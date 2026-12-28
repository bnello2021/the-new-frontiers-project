"""R06, R14 and R16 correction check. How much do the reviewer counts depend on the match radius?

Offline replay with the Python standard library.
Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.
Reviewers answered in 12.8-pixel grid cells. A mark is scored at its cell center.
"""
from pathlib import Path
from hashlib import sha256
from itertools import combinations,permutations
import argparse
import json
import math

ROOT=Path(__file__).resolve().parent.parent
WEB=ROOT/'public'
CELL=12.8
PUBLISHED=8.0
RADII=(8.0,9.06,10.0,12.8)
REVIEWERS=('claude','gemini')
# reviews.json is pinned for W27 in audit-inputs.json. The exact table is pinned here at its v1.10.0 bytes.
EXACT='ab606b4cf3ac47d4869ac037fa1fe39f7f2111ebcfe2b5bf7df0e41c5034b13f'

def read(file):
    return json.loads((ROOT/file).read_text('utf8'))

def checksum(file):
    return sha256((ROOT/file).read_bytes()).hexdigest()

def inputs():
    pinned={'public/data/reviews.json':read('research/audit-inputs.json')['W27']['public/data/reviews.json'],
            'public/data/conditional-exact.json':EXACT}
    for key,value in pinned.items():
        if checksum(key)!=value:
            raise ValueError('Input changed: '+key)
    return pinned

def f(n,digits=6):
    return round(float(n),digits)

def center(cell):
    # Same convention as public/review/score.mjs. Columns A to J, rows 0 to 9 from the top.
    return ((ord(cell[0])-64.5)*CELL-.5,(int(cell[1])+.5)*CELL-.5)

def located(cells,truth,radius):
    """Targets credited under a one-to-one match. Stop if the largest match could credit different targets."""
    points=[center(c) for c in cells]
    names=sorted(truth)
    for size in range(min(len(points),len(names)),0,-1):
        found=set()
        for chosen in combinations(names,size):
            for order in permutations(range(len(points)),size):
                if all(math.hypot(points[p][0]-truth[t][0],points[p][1]-truth[t][1])<=radius for p,t in zip(order,chosen)):
                    found.add(chosen)
                    break
        if len(found)>1:
            raise ValueError('Ambiguous credit')
        if found:
            return set(found.pop())
    return set()

def checks():
    # Arithmetic only. No review data enter these checks.
    assert all(abs(a-b)<1e-9 for a,b in zip(center('A0')+center('J9'),(5.9,5.9,121.1,121.1)))
    truth={'A':[5.9,5.9],'B':[40.0,40.0]}
    assert located(['A0'],truth,8)=={'A'} and located(['J9'],truth,8)==set()
    assert located(['A0','A0'],truth,8)=={'A'}
    assert located(['A0','D3'],{'A':[5.9,5.9],'B':[44.3,44.3]},8)=={'A','B'}
    assert located(['A0'],{'A':[5.9,5.9+8.5]},8)==set() and located(['A0'],{'A':[5.9,5.9+8.5]},9.06)=={'A'}

def build():
    pinned=inputs()
    scenes=[r for r in read('public/data/reviews.json') if r['group']=='benchmark']
    targets=sum(len(r['truth']) for r in scenes)
    assert len(scenes)==120 and targets==120
    rows=[]
    for radius in RADII:
        hits={k:0 for k in REVIEWERS}
        both=neither=0
        for r in scenes:
            sets={k:located(r[k]['cells'],r['truth'],radius) for k in REVIEWERS}
            if radius==PUBLISHED:
                # The published rule must reproduce every recorded hit list before other radii are read.
                assert all(sets[k]==set(r[k]['hits']) for k in REVIEWERS)
            for k in REVIEWERS:
                hits[k]+=len(sets[k])
            both+=len(sets['claude']&sets['gemini'])
            neither+=len(set(r['truth'])-sets['claude']-sets['gemini'])
        rows.append(dict(radiusPixels=radius,**hits,sharedHits=both,sharedMisses=neither))
    assert all(a[k]<=b[k] for a,b in zip(rows,rows[1:]) for k in REVIEWERS)
    cells=[chr(65+i)+str(j) for i in range(10) for j in range(10)]
    unreachable=[]
    for r in scenes:
        for name in sorted(r['truth']):
            x,y=r['truth'][name]
            nearest=min(math.hypot(center(c)[0]-x,center(c)[1]-y) for c in cells)
            if nearest>PUBLISHED:
                unreachable.append(dict(case=r['case'],target=name,nearestCenterPixels=f(nearest,2)))
    exact=read('public/data/conditional-exact.json')
    observed=rows[0]['sharedMisses']
    assert exact['observed']==observed
    tail=lambda n:sum(p for k,p in exact['probabilities'].items() if int(k)>=n)
    assert abs(tail(observed)-exact['upperFraction'])<1e-9
    return dict(check='scoring-sensitivity',context=['R06','R14','R16'],found='Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.',
        question='How much do the reviewer counts and the shared-miss tail depend on the scoring rule?',
        inputs=pinned,scenes=len(scenes),targets=targets,
        rule=dict(published='A marked grid cell is scored at its center. A planted midpoint within eight pixels earns credit once.',
            scorer='/review/score.mjs',cellPixels=CELL,publishedRadiusPixels=PUBLISHED,cellHalfDiagonalPixels=f(math.hypot(CELL/2,CELL/2),2),
            note='A target can lie up to the half-diagonal from the center of its own cell, farther than the published radius.'),
        radii=rows,
        radiusNotes={'8':'Published rule.','9.06':'Just beyond the cell half-diagonal.','10':'An intermediate radius.','12.8':'One cell width.'},
        unreachable=unreachable,
        exactTail=dict(source='/data/conditional-exact.json',shuffle=exact['description'],observedSharedMisses=observed,atLeastObserved=f(tail(observed),9),
            ifOneSharedMissFewer=dict(sharedMisses=observed-1,atLeast=f(tail(observed-1),9)),
            note='Both tails come from the published exact distribution at the eight-pixel rule. The second asks what the tail would be if one shared miss fewer had been observed.'),
        limits='Retrospective re-scoring of single recorded responses. Radii other than eight pixels were chosen after seeing the results and are not alternative published scores. A wider radius also credits more chance matches. '
            'Shared hits and shared misses at wider radii are counts only. The exact distribution was not recomputed for them. '
            'Reported in review, not reproduced by this script: the tail was 3% to 8% under shuffles that also condition on sky section or planted brightness. '
            'The excess of shared misses stayed positive under every rule tried there. These counts describe this benchmark and cannot estimate unseen objects on the sky.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Save the check to the public evidence table.')
    args=parser.parse_args()
    checks()
    results=build()
    target=WEB/'data/scoring-sensitivity.json'
    text=json.dumps(results,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n'
    if args.write:
        target.write_text(text,encoding='utf8',newline='\n')
    elif target.read_text(encoding='utf8')!=text:
        raise ValueError('Evidence differs from the published result')
    for row in results['radii']:
        print(row['radiusPixels'],'px: Claude',row['claude'],'Gemini',row['gemini'],'shared hits',row['sharedHits'],'shared misses',row['sharedMisses'])
    print('Unreachable at the published radius:',results['unreachable'])
    print('Exact tail at',results['exactTail']['ifOneSharedMissFewer']['sharedMisses'],'shared misses:',results['exactTail']['ifOneSharedMissFewer']['atLeast'])
