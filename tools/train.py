"""Small local latent semantic index. Retrain after changing the research corpus.
Uses the catalog titles, subject tags and short notes, never user queries.
Python 3.12 / numpy 2.2.6. No network. Uses one BLAS thread by default.
"""
from collections import Counter
from pathlib import Path
import os, json, re, unicodedata
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np

ROOT=Path(__file__).resolve().parent.parent/'public/data'
docs=json.loads((ROOT/'catalog.json').read_bytes())
def terms(value):
    value=unicodedata.normalize('NFKD', value.lower()).encode('ascii','ignore').decode()
    return re.findall(r'[a-z0-9]+',value)

# A low-rank topic space is used for related links. Exact lexical matches stay primary.
def features(r):
    return Counter(terms(' '.join([r['title']]*3+[r['subject']]*2+r['topics']+[r['note'] or '',r['ai'] or ''])))
rows=[features(r) for r in docs]
df=Counter(t for row in rows for t in row)
vocab=sorted(t for t,v in df.items() if 3<=v<=len(rows)*.28 and len(t)>2 and not t.isnumeric())
m=np.array([[row.get(t,0) for t in vocab] for row in rows],dtype='f8')
weights=np.array([np.log((1+len(rows))/(1+df[t])) for t in vocab])
m=np.log1p(m)*weights
m=m/np.maximum(np.linalg.norm(m,axis=1,keepdims=True),1e-9)
# Symmetric eigendecomposition of the smaller Gram matrix.
values,u=np.linalg.eigh(m.T@m)
basis=u[:,-32:]
for column in basis.T:
    column*=np.sign(column[np.argmax(np.abs(column))]) or 1
def unit(x):return x/np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-9)
def quant(x):return np.int16(np.rint(127*x)).tolist()
model={'method':'tfidf-lsa-32','terms':dict(zip(vocab,quant(unit(basis)),strict=True)),
       'vectors':dict(zip([r['id'] for r in docs],quant(unit(m@basis)),strict=True))}
output=ROOT/'related.json'
output.write_bytes((json.dumps(model,separators=(',',':'))+'\n').encode())
print('terms',len(vocab),'documents',len(rows),'bytes',output.stat().st_size)
