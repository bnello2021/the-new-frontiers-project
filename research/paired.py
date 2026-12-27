"""Blinded matched companion comparison. See paired-plan.md for the fixed design."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scenes import read, SEED, SLABS
from signals import add_features, X, Y
from detector import pick, maxima, ridge_pair, line_mask, nearby, MATCH, ALT_GAP
from study import writerows, HERE
from panels import assign_cases, render, label, draw_axes

NAMES=('base','wide','local','combined','one','three')


def versions(row, pixels):
    both,truth,_,params=add_features(pixels,row)
    single,b,_,bp=add_features(pixels,{**row,'kind':1,'track':0})
    assert truth['B']==b['B'] and bp['B']==params['B']
    if row['track']:
        angle,mid,width,strength=params['line']
        # Use exactly the first visit's original artificial line, even when A is absent.
        dist=(X-63.5)*np.cos(angle)+(Y-63.5)*np.sin(angle)-mid
        single[0]+=np.exp(-0.5*(dist/width)**2)*strength
    if row['kind']==1:
        assert np.array_equal(single,both)
    return [(single,b),(both,truth)]


def evaluate(image,b):
    raw=maxima(ridge_pair(image),1,4)
    line=line_mask(image[0])
    clean=[p for p in raw if not line[p[1],p[0]]]
    offers=[pick(raw),pick(raw,ALT_GAP),pick(clean),pick(clean,ALT_GAP),
            pick(raw,limit=1),pick(raw,limit=3)]
    return {name:int(nearby(b,choices,MATCH)) for name,choices in zip(NAMES,offers)}


def detector_test(samples,out):
    tests=[]
    for t in SLABS:
        for row,raw in read(samples,t):
            if row['kind']!=2:
                continue
            pairs=versions(row,raw)
            truth=pairs[1][1]
            d=math.dist(truth['A'],truth['B'])
            for condition,(pixels,b) in zip(('solo','paired'),pairs):
                tests.append(dict(id=row['id'],section=t,line=row['track'],distance=round(d,5),
                                 condition=condition,**evaluate(pixels,b['B'])))
    assert len(tests)==400
    writerows(out/'paired.csv',tests)
    for k in NAMES:
        a=[t[k] for t in tests[::2]]
        b=[t[k] for t in tests[1::2]]
        print(k,'solo',sum(a),'paired',sum(b),'lost',sum(x>y for x,y in zip(a,b)),
              'gained',sum(x<y for x,y in zip(a,b)))


def layout(samples):
    seq=assign_cases(samples)
    both=[(i,row,raw) for i,(row,raw,sky) in enumerate(seq,1) if not sky and row['kind']==2]
    solo=[(i,row,raw) for i,(row,raw,sky) in enumerate(seq,1) if not sky and row['kind']==1]
    assert len(both)==len(solo)==40
    rng=random.Random(SEED+1401)
    rng.shuffle(both)
    rng.shuffle(solo)
    order=[]
    for j in range(4):
        items=[(k%2==j%2,c) for k,c in enumerate(both[10*j:10*j+10])]
        items.extend((None,c) for c in solo[2*j:2*j+2])
        rng.shuffle(items)
        order.extend(items)
    return order


def packets(samples,out,art):
    sm,regular,head=[ImageFont.load_default(size=k) for k in (14,17,21)]
    records=[]
    order=layout(samples)
    files=[]
    for turn in (0,1):
        for i,(first,(old,row,image)) in enumerate(order):
            slot=i%12
            code=f'{i+201:03d}'
            if not slot:
                full=Image.new('RGB',(1512,1136),'#071625')
                paint=ImageDraw.Draw(full)
            condition='control' if first is None else ('paired' if first!=bool(turn) else 'solo')
            data,truth=versions(row,image)[int(condition=='paired')]
            ox,oy=504*(i%3),284*(slot//3)
            paint.rounded_rectangle((ox+3,oy+2,ox+500,oy+279),radius=7,fill='#10283a')
            label(paint,ox+250,oy+21,code,head,'#ffd790')
            label(paint,ox+135,oy+21,'1',regular)
            label(paint,ox+385,oy+21,'2',regular)
            for j in [0,1]:
                left,top=ox+25+247*j,oy+50
                full.paste(render(data[j],220),(left,top))
                draw_axes(paint,left,top,220,sm)
            name=f'pair-{turn*4+i//12+1:02d}.jpg'
            records.append(dict(case=code,original=f'{old:03d}',condition=condition,round=turn+1,
                                id=row['id'],track=row['track'],truth=truth,sheet=name))
            if slot==11:
                f=art/name
                full.save(f,quality=95,subsampling=0)
                files.append(dict(file=name,size=f.stat().st_size,sha256=hashlib.sha256(f.read_bytes()).hexdigest()))
    (out/'paired-key.json').write_bytes((json.dumps(records,indent=1)+'\n').encode())
    (art/'manifest.json').write_bytes((json.dumps(files,indent=1)+'\n').encode())
    print(len(records),'presentations,',len(files),'sheets,',sum(t['size']for t in files),'bytes')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('sheets',type=Path)
    parser.add_argument('--samples',type=Path,default=HERE/'samples')
    opt=parser.parse_args()
    for folder in (opt.out,opt.sheets):
        folder.mkdir(exist_ok=True,parents=True)
    packets(opt.samples,opt.out,opt.sheets)
    detector_test(opt.samples,opt.out)
