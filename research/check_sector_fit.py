"""Mechanism checks using synthetic inputs only."""
import numpy as np
from sector_fit import ALLOWED,AXES,A,METHODS,N,X,Y,ringfits,variants

def main():
    # Fixed center and sampled rings. Changing only omitted measurements
    # must not alter the corresponding fit, even through robust weights.
    rng=np.random.default_rng(987)
    sample=rng.uniform(-1,1,(45,N))
    before=ringfits(sample)
    for j,i in enumerate(AXES,1):
        assert ALLOWED[j,i]==ALLOWED[j,i+N//2]==0
        copy=sample.copy()
        copy[:,ALLOWED[j]==0]+=58
        after=ringfits(copy)
        assert np.array_equal(before[j],after[j])
        assert not np.allclose(before[0],after[0])
    # An exact constant plus quadrupole should be recovered by all fits.
    model=np.array([4.,1.25,-.9])
    assert np.allclose(ringfits((A@model)[None,:]),model,rtol=1.e-9)
    # Swapping dates exchanges the estimates. The other date cannot
    # leak into a foreground correction. A blank input stays unchanged.
    image=rng.standard_normal((2,128,128)).astype('f4')
    image+=90*np.exp(-np.hypot(X-63,Y-63)/6)
    original=image.copy()
    v,_=variants(image)
    reverse,_=variants(image[::-1])
    image[1]=0.
    mixed,centers=variants(image)
    assert centers[1] is None
    for name in METHODS:
        assert np.array_equal(v[name][0],reverse[name][1])
        assert np.array_equal(v[name][0],mixed[name][0])
        assert not mixed[name][1].any()
        assert np.all(v[name][0]<=original[0])
        assert np.array_equal(v[name][0,:4],original[0,:4])
    print('Verified 12 sector exclusions, exact harmonic fits, per-date estimation, blank and edge behavior.')

if __name__=='__main__':
    main()
