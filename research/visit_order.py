"""Forward and reverse recurrence in the same 600 unmodified sample pairs."""
from pathlib import Path
import argparse,hashlib,csv,json
import numpy as np
from collections import Counter
from detector import observe,points,nearby,line_mask
from signals import normalize
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'public/data/visit-order.json'
def data(name):
    return json.loads((ROOT/'public/data'/(name+'.json')).read_bytes())

def summarize(entries):
    totals=sum((p[0] for p in entries),Counter())
    results={}
    for model in ['peaks','masked','selected']:
        q={}
        for label in ['forward','reverse']:
            p=model+'_'+label
            n=totals[p+'_tested'];k=totals[p+'_hit']
            q[label]=dict(test=n,found=k,fraction=k/n)
        results[model]=q
    results['median_sigma_ratio_second_to_first']=float(np.median([p[1] for p in entries]))
    results['n_pairs']=len(entries)
    return results
def audit():
    out={};allpairs=[]
    archive={r['producturi'].split('/')[-1]:r for r in data('sky-inventory')['items']}
    for tile,spec in data('sections').items():
        for k in ['array','rows','native']:
            f=spec[k]
            assert hashlib.sha256((ROOT/f['path']).read_bytes()).hexdigest()==f['sha256']
        frames=np.load(ROOT/spec['array']['path'],allow_pickle=False,mmap_mode='r')
        rows=data_rows(spec['rows']['path'])
        baseline={row['id']:row for row in csv.DictReader((ROOT/spec['native']['path']).read_text(encoding='utf8').splitlines())}
        pairs=[]
        for row,cube in zip(rows,frames,strict=True):
            v,s=normalize(cube[:,::-1,:]);q=Counter()
            for label,(a,b) in [('forward',v),('reverse',v[::-1])]:
                p,t=points(a),points(b)
                score=observe([a,b])
                if label=='forward':
                    prior=baseline[row['id']]
                    for key in ('checked','confirmed','first_peaks','second_peaks','recurring'):
                        assert int(prior[key])==score[key],(row['id'],key)
                q['peaks_'+label+'_tested']=len(p)
                q['peaks_'+label+'_hit']=sum(nearby(x,t) for x in p)
                # Mask the source date only, following the project's direction.
                mask=line_mask(a)
                q['masked_'+label+'_tested']=sum(not mask[y,x] for x,y,_ in p)
                q['masked_'+label+'_hit']=score['recurring']
                q['selected_'+label+'_tested']=score['checked']
                q['selected_'+label+'_hit']=score['confirmed']
            pairs.append((q,float(s[1]/s[0])))
        out[tile]=summarize(pairs)
        out[tile]['product_exposures_seconds']=[archive[spec[z]['name']]['exposureSeconds'] for z in ['first','second']]
        allpairs.extend(pairs)
    out['all']=summarize(allpairs)
    for k,r in out.items():
        print(k,round(r['median_sigma_ratio_second_to_first'],3),*[(key,*[round(r[key][z]['fraction'],4) for z in ['forward','reverse']]) for key in ['peaks','masked','selected']])
    assert len(allpairs)==600
    return dict(scope='600 existing sample pairs in five sections. Forward starts at the first visit. Reverse starts at the second. Each lookup uses the same three-pixel tolerance. No one-to-one constraint is imposed.',
                limits='Raw peaks have no line mask. Masked uses the starting image mask. Selected keeps at most two starting peaks and the published cuts. Product durations cannot give the exposure at a particular pixel.',
                inputs={key:hashlib.sha256((ROOT/'public/data'/key).read_bytes()).hexdigest()
                        for key in ['sections.json','sky-inventory.json']},results=out)
def data_rows(p):
    return sorted(json.loads((ROOT/p).read_bytes()),key=lambda x:x['row'])
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true')
    args=parser.parse_args()
    result=json.dumps(audit(),separators=(',',':'),allow_nan=False)+'\n'
    if args.write:
        OUT.write_text(result,encoding='utf8',newline='\n')
    elif OUT.read_text(encoding='utf8')!=result:
        raise ValueError('The visit order check differs from the saved evidence')
