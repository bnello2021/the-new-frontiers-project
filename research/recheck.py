"""Repeat the calculations and compare the released results. No network access.
Omit --archive to use just the five NumPy files. Temporary products are removed.
"""
import argparse
import filecmp
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from archive import HERE, SLABS


def recheck(archive,workspace,cowls,sectors=False):
    if sectors and not (archive and cowls):
        raise SystemExit('--sectors also needs --archive and --cowls')
    r=HERE/'results'
    public=HERE.parent/'public'
    mismatches=[]
    checked=0
    def run(name,*args):
        subprocess.run([sys.executable,'-B',str(HERE/(name+'.py')),*map(str,args)],check=True,
                       env={**os.environ,'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1'})
    def verify(p,ref):
        nonlocal checked
        if p.suffix in {'.json','.csv'}:
            match=p.read_text(encoding='utf8')==ref.read_text(encoding='utf8')
        else:
            match=filecmp.cmp(p,ref,shallow=False)
        checked+=1
        if not match:
            print('Changed',ref.name)
            mismatches.append(ref.name)
    def directory(out,ref):
        assert out.is_dir() and any(out.iterdir())
        for p in out.iterdir():
            if p.is_file():
                verify(p,ref/p.name)
                p.unlink()
    with TemporaryDirectory(dir=workspace,prefix='roman-test-') as td:
        dest=Path(td)
        output=dest/'results'
        site=dest/'public'
        art=site/'review'
        if archive:
            # Verify one block of samples at a time. Delete it immediately.
            for t in SLABS:
                run('scenes',archive,dest/'samples','--tiles',t)
                directory(dest/'samples',HERE/'samples')
        run('study','--out',output,*(['--archive',archive] if archive else []))
        run('panels',art,output)
        directory(art,public/'review')
        run('paired',output,art/'paired')
        directory(art/'paired',public/'review/paired')
        run('rank','fit',output)
        run('rank','test',output)
        if archive:
            run('stress',archive,output)
            run('profile_test',archive,output,'--results',output)
            run('natural',archive,output,'--results',output,'--public',site)
            run('transfer',archive,output,'--results',output)
            run('isothermal',archive,output,'--results',output,'--example-dir',site/'examples')
            if cowls:
                run('external',archive,cowls,output,'--results',output,'--example-dir',site/'examples')
                if sectors:
                    run('check_sector_fit')
                    run('sectors',archive,cowls,output,'--results',output,'--example-dir',site/'examples')
                    run('scale',archive,cowls,output,'--results',output,'--example-dir',site/'examples')
            run('export',archive,site,'--results',output)
            for sub in ('data','examples','cutouts'):
                directory(site/sub,public/sub)
        directory(output,r)
    if mismatches:
        raise SystemExit('Some products differed. Check dependency versions and compare discrete counts. '+str(mismatches))
    print('Verified',checked,'artifacts. Text comparisons ignore platform line endings.')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive',type=Path,help='Directory containing verified .strip files')
    parser.add_argument('--workspace',type=Path,help='Existing parent directory for temporary output')
    parser.add_argument('--cowls',type=Path,help='Optional pinned COWLS catalog to also repeat the external check')
    parser.add_argument('--sectors',action='store_true',help='Also verify R11 to R13 with the separate C3 strips')
    opts=parser.parse_args()
    recheck(opts.archive,opts.workspace,opts.cowls,opts.sectors)
