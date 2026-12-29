"""R18 correction check. Does light along a band near a catalogued star account for the measured rise at R?

Offline NumPy replay. Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.
No network and no catalog query: three Gaia DR3 entries are recorded below as they were returned on that date.
"""
from pathlib import Path
from hashlib import sha256
from datetime import date
import argparse
import json
import math
import os

os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
import numpy as np

ROOT=Path(__file__).resolve().parent.parent
WEB=ROOT/'public'
FOUND='Found in an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28.'
# Gaia DR3 gaia_source rows from one cone query around R made during that review. Positions and proper
# motions are as listed at reference epoch 2016.0. The project's own Gaia DR4 searches used a 5 arcsec radius.
EPOCH=2016.0
STAR=dict(catalog='Gaia DR3',sourceId='1652299521073043456',ra=264.65778170977035,dec=72.99274399400468,gMag=13.955782,
          pmra=-3.225272381782861,pmdec=9.38049703846322,referenceEpoch=EPOCH,queried='2026-12-28')
# The two other stars brighter than G 15 in that query, which reached 108 arcsec from R. They serve as
# negative controls for the band direction.
CONE=108
OTHERS=[dict(sourceId='1652299589792519680',ra=264.60111891372765,dec=72.99810250848154,gMag=13.814145,pmra=-13.28039575852236,pmdec=74.0242697689634),
        dict(sourceId='1652300998541793536',ra=264.6749575094306,dec=72.99164741331882,gMag=14.7286625,pmra=4.9051593435716105,pmdec=6.753590687360153)]
PINNED=['public/data/revisit.json','public/cutouts/P1-4580-1874.npy','public/review/revisit/P1-4580-1874.npy']
# The coadd reference point is read from the source table. That table had no earlier pin.
SOURCES='7476a86fee6c94cf2645ad656f35d987aa87491ae7da4e80e18c30dc37ccf1e0'
TOLERANCE=0.5
STEPS=(10,14,18,22,26,30,36)
RADIUS,RING=3.0,(7.0,11.0)
ARCSEC=math.degrees(1)*3600
Y,X=np.mgrid[0:128,0:128]

def read(file):
    return json.loads((ROOT/file).read_text('utf8'))

def checksum(file):
    return sha256((ROOT/file).read_bytes()).hexdigest()

def inputs():
    # Three files are pinned for W37 already. Stop if any byte differs.
    pinned=read('research/audit-inputs.json')['W37']
    chosen={**{key:pinned[key] for key in PINNED},'research/sources.json':SOURCES}
    for key,value in chosen.items():
        if checksum(key)!=value:
            raise ValueError('Input changed: '+key)
    return chosen

def f(n,digits=6):
    return round(float(n),digits)

def years(day):
    # Julian years from J2016.0 to 00:00 UTC on the observation date. A day moves these stars by under 0.3 mas.
    return (date.fromisoformat(day).toordinal()-date(2016,1,1).toordinal()-.5)/365.25

def propagate(star,elapsed):
    # Linear proper motion in degrees. pmra already includes cos(dec). No parallax or radial velocity.
    return (star['ra']+star['pmra']*elapsed/3.6e6/math.cos(math.radians(star['dec'])),star['dec']+star['pmdec']*elapsed/3.6e6)

def gnomonic(ra,dec,ra0,dec0):
    # Tangent-plane coordinates in arcseconds, east and north positive at the tangent point.
    a,d,d0=math.radians(ra-ra0),math.radians(dec),math.radians(dec0)
    scale=math.sin(d0)*math.sin(d)+math.cos(d0)*math.cos(d)*math.cos(a)
    return (math.cos(d)*math.sin(a)/scale*ARCSEC,(math.cos(d0)*math.sin(d)-math.sin(d0)*math.cos(d)*math.cos(a))/scale*ARCSEC)

def separation(ra1,dec1,ra2,dec2):
    a1,d1,a2,d2=map(math.radians,(ra1,dec1,ra2,dec2))
    h=math.sin((d2-d1)/2)**2+math.cos(d1)*math.cos(d2)*math.sin((a2-a1)/2)**2
    return 2*math.asin(math.sqrt(h))*ARCSEC

def section(rec,flip):
    # A record id is section, column origin and row origin. Display rows run opposite to coadd rows.
    _,x0,y0=rec['id'].split('-')
    return int(x0)+rec['x'],(int(y0)+127-rec['y']) if flip else (int(y0)+rec['y'])

def fit(records,tangent,flip):
    pixels=np.array([section(r,flip) for r in records],float)
    sky=np.array([gnomonic(r['ra'],r['dec'],*tangent) for r in records])
    design=np.c_[sky,np.ones(len(sky))]
    coef,*_=np.linalg.lstsq(design,pixels,rcond=None)
    rms=float(np.sqrt(((pixels-design@coef)**2).mean()))
    scale=1/math.sqrt(abs(np.linalg.det(coef[:2].T)))
    return rms,scale,coef

def display(ra,dec,tangent,coef,origin):
    # Sky position to the displayed window of one record. Row 0 is at the top.
    px,py=np.r_[gnomonic(ra,dec,*tangent),1.0]@coef
    return float(px-origin[0]),float(127-(py-origin[1]))

def ridge(img,cx,cy,both=False):
    # Brightest two-pixel-wide straight band, ignoring the compact source at the study position.
    # Angles step by 0.5 degrees and offsets by 0.5 pixels. Ties keep the first candidate.
    z=img-np.median(img)
    keep=np.hypot(X-cx,Y-cy)>6
    z=np.clip(z,None,np.percentile(z[keep],99.5))
    best=near=(-math.inf,None,None)
    for angle in np.arange(0,180,0.5):
        t=np.radians(angle)
        proj=X*-np.sin(t)+Y*np.cos(t)
        for rho in np.arange(proj.min(),proj.max(),0.5):
            m=(np.abs(proj-rho)<1.0)&keep
            if m.sum()<90:
                continue
            v=z[m].mean()
            if v>best[0]:
                best=(float(v),float(angle),float(rho))
            if v>near[0] and abs(cx*-np.sin(t)+cy*np.cos(t)-rho)<=12:
                near=(float(v),float(angle),float(rho))
    return (best,near) if both else best

def normal(angle):
    t=math.radians(angle)
    return -math.sin(t),math.cos(t)

def miss(point,angle,rho):
    # Signed distance in pixels from a point to the center line of a band.
    nx,ny=normal(angle)
    return point[0]*nx+point[1]*ny-rho

def placements(center,angle,star,steps=STEPS):
    # Step along the band away from the star. Every control keeps the study position's distance from the band.
    t=math.radians(angle)
    ux,uy=math.cos(t),math.sin(t)
    away=-1.0 if (star[0]-center[0])*ux+(star[1]-center[1])*uy>0 else 1.0
    return [(step,center[0]+away*step*ux,center[1]+away*step*uy) for step in steps]

def aperture(img,x,y):
    dist=np.hypot(X-x,Y-y)
    return float((img[dist<=RADIUS]-np.median(img[(dist>=RING[0])&(dist<=RING[1])])).sum())

def line(xs,ys):
    # Ordinary least squares in closed form. The last value is the standard error of the line at x = 0.
    n=len(xs)
    mx,my=sum(xs)/n,sum(ys)/n
    sxx=sum((a-mx)**2 for a in xs)
    slope=sum((a-mx)*(b-my) for a,b in zip(xs,ys))/sxx
    intercept=my-slope*mx
    scatter=math.sqrt(sum((b-intercept-slope*a)**2 for a,b in zip(xs,ys))/(n-2)) if n>2 else float('nan')
    return slope,intercept,scatter*math.sqrt(1/n+mx*mx/sxx)

def constancy(values,scatter):
    # Chi-square of the values about their weighted mean. The weights come from a descriptive scatter.
    weights=[1/s**2 for s in scatter]
    mean=sum(w*v for w,v in zip(weights,values))/sum(weights)
    return mean,sum(w*(v-mean)**2 for w,v in zip(weights,values)),len(values)-1

def checks():
    # Synthetic values only. No sky pixels and no catalog rows enter these checks.
    tangent=(40.0,-20.0)
    assert gnomonic(*tangent,*tangent)==(0.0,0.0)
    east,north=gnomonic(40.0,-20.0+10/3600,*tangent)
    assert abs(east)<1e-9 and abs(north-10)<1e-6
    east,north=gnomonic(40.0+10/3600/math.cos(math.radians(-20.0)),-20.0,*tangent)
    assert abs(east-10)<1e-6 and abs(north)<1e-3
    moved=propagate(dict(ra=10.0,dec=60.0,pmra=1000.0,pmdec=-500.0),2.0)
    assert abs((moved[0]-10.0)*3600-4)<1e-9 and abs((moved[1]-60.0)*3600+1)<1e-9
    assert abs(separation(10.0,60.0,10.0,60.0+1/3600)-1)<1e-9
    assert abs(years('2026-01-01')-(3653-.5)/365.25)<1e-12
    # A known plate with east to the left and a reversed row axis is recovered from five positions.
    plate=lambda ra,dec:(40000.0-gnomonic(ra,dec,*tangent)[0]/.055,300.0+gnomonic(ra,dec,*tangent)[1]/.055)
    sky=[(40.3127,-19.7231),(40.3391,-19.7017),(40.3644,-19.7389),(40.3008,-19.6874),(40.3515,-19.7102)]
    records=[]
    for ra,dec in sky:
        px,py=plate(ra,dec)
        x0,y0=int(px//128)*128,int(py//128)*128
        records.append(dict(id='S-%d-%d'%(x0,y0),ra=ra,dec=dec,x=px-x0,y=127-(py-y0)))
    rms,scale,coef=fit(records,tangent,True)
    assert rms<1e-6 and abs(scale-.055)<1e-9 and fit(records,tangent,False)[0]>1
    shown=display(40.3266,-19.7155,tangent,coef,(0,0))
    assert abs(shown[0]-plate(40.3266,-19.7155)[0])<1e-6 and abs(shown[1]-(127-plate(40.3266,-19.7155)[1]))<1e-6
    # A drawn band at an angle unlike the observed one is recovered. Controls step away from the star along it.
    center,angle=(100,40),127.0
    rho=miss(center,angle,0.0)-3.0
    img=np.exp(-.5*((X*normal(angle)[0]+Y*normal(angle)[1]-rho)/1.5)**2)
    _,found,offset=ridge(img,*center)
    assert abs(found-angle)<=0.5 and abs(offset-rho)<=1.0
    t=math.radians(angle)
    star=(center[0]-150*math.cos(t)-3.0*normal(angle)[0],center[1]-150*math.sin(t)-3.0*normal(angle)[1])
    assert abs(miss(star,angle,rho))<1e-9
    spots=placements(center,angle,star)
    assert [s for s,_,_ in spots]==list(STEPS) and all(12<=x<=115 and 12<=y<=115 for _,x,y in spots)
    assert all(abs(miss((x,y),angle,rho)-miss(center,angle,rho))<1e-9 for _,x,y in spots)
    gaps=[math.hypot(x-star[0],y-star[1]) for _,x,y in spots]
    assert all(b>a for a,b in zip(gaps,gaps[1:])) and gaps[0]>math.hypot(center[0]-star[0],center[1]-star[1])
    assert placements(center,angle,(2*center[0]-star[0],2*center[1]-star[1]))[0][1]>center[0]>spots[0][1]
    assert aperture(np.full((128,128),.25),40.3,61.7)==0
    assert aperture(img,*spots[0][1:])>aperture(img,spots[0][1]+20*normal(angle)[0],spots[0][2]+20*normal(angle)[1])
    slope,intercept,error=line([1,2,3,4],[5,7,9,11])
    assert abs(slope-2)<1e-12 and abs(intercept-3)<1e-12 and error<1e-12
    slope,intercept,error=line([0,1,2],[0,1,0])
    assert abs(slope)<1e-12 and abs(intercept-1/3)<1e-12 and abs(error-math.sqrt(5)/3)<1e-12
    assert constancy([1,1,1],[.1,.2,.3])[1:]==(0.0,2) and abs(constancy([0,2],[1,1])[1]-2)<1e-12

def build():
    pinned=inputs()
    visit=read('public/data/revisit.json')
    records=visit['records']
    target=next(r for r in records if r['label']=='R')
    rx,ry=target['x'],target['y']
    name,x0,y0=target['id'].split('-')
    origin=(int(x0),int(y0))
    # Both visits of this sky cell share one reference point.
    frames=[v['wcs'] for k,v in read('research/sources.json').items() if k[:-1]==name]
    tangent=(frames[0]['ra_ref'],frames[0]['dec_ref'])
    assert len(frames)==2 and all((w['ra_ref'],w['dec_ref'])==tangent for w in frames)
    fits={flip:fit(records,tangent,flip) for flip in (True,False)}
    rms,scale,coef=fits[True]
    assert rms<.01 and fits[False][0]>10
    pairs=[np.load(WEB/p['path'][1:],allow_pickle=False).astype(float) for p in target['inputs']]
    images=[a[i][::-1] for a in pairs for i in (0,1)]
    dates=[e['date'] for e in target['epochs']]
    assert dates==visit['dates'] and len(images)==4
    sums=[aperture(img,rx,ry) for img in images]
    for value,epoch in zip(sums,target['epochs']):
        # The fixed aperture must reproduce the published three-pixel sums before any control is read.
        assert abs(value-epoch['apertures']['3']['sum'])<1e-6
    def seen(star,day):
        ra,dec=propagate(star,years(day))
        return dict(date=day,yearsSinceReferenceEpoch=f(years(day),4),ra=f(ra,9),dec=f(dec,9),separationArcsec=f(separation(target['ra'],target['dec'],ra,dec),4),
                    displayPixel=[f(v,3) for v in display(ra,dec,tangent,coef,origin)]),display(ra,dec,tangent,coef,origin)
    lines,local=zip(*(ridge(img,rx,ry,both=True) for img in images))
    near=[dict(date=day,angleDegrees=angle,height=f(height),fromR=f(miss((rx,ry),angle,rho),3))
          for day,(height,angle,rho) in zip(dates,local)]
    bands,observed_star=[],[]
    for day,(height,angle,rho) in zip(dates,lines):
        row,pixel=seen(STAR,day)
        observed_star.append(row)
        gap=miss(pixel,angle,rho)
        bands.append(dict(date=day,angleDegrees=angle,height=f(height),fromR=f(miss((rx,ry),angle,rho),3),
            missAtStarPixels=f(gap,3),missAtStarArcsec=f(gap*scale,3),withinTolerance=bool(abs(gap*scale)<=TOLERANCE)))
    others=[]
    for star in OTHERS:
        rows=[seen(star,day) for day in dates]
        gaps=[miss(pixel,angle,rho) for (_,pixel),(_,angle,rho) in zip(rows,lines)]
        others.append(dict(catalog=STAR['catalog'],**star,separationArcsec=rows[-1][0]['separationArcsec'],displayPixel=rows[-1][0]['displayPixel'],
            missPixels=[f(g,1) for g in gaps],missArcsec=[f(g*scale,2) for g in gaps]))
    first,last=dates[2],dates[3]
    _,angle,rho=lines[3]
    at_band,star_pixel=seen(STAR,last)
    rows=[]
    for step,cx,cy in placements((rx,ry),angle,star_pixel):
        assert 12<=cx<=115 and 12<=cy<=115
        values=[aperture(img,cx,cy) for img in images]
        rows.append(dict(step=step,x=f(cx,3),y=f(cy,3),sums=[f(v) for v in values],change=f(values[3]-values[2])))
    steps,changes=[float(r['step']) for r in rows],[r['change'] for r in rows]
    slope,intercept,error=line(steps,changes)
    without=line(steps[1:],changes[1:])
    leave_out=[dict(droppedStep=row['step'],predictedAtR=f(line(steps[:i]+steps[i+1:],changes[:i]+changes[i+1:])[1]))
               for i,row in enumerate(rows)]
    # Construct masks using full-precision coordinates, before display rounding.
    distances=[np.hypot(X-cx,Y-cy) for _,cx,cy in placements((rx,ry),angle,star_pixel)]
    target_pixels=np.hypot(X-rx,Y-ry)<=RADIUS
    shared=[int(np.count_nonzero((a<=RADIUS)&(b<=RADIUS))) for a,b in zip(distances,distances[1:])]
    annulus=[int(np.count_nonzero(target_pixels&(d>=RING[0])&(d<=RING[1]))) for d in distances]
    observed=sums[3]-sums[2]
    here=math.radians(target['dec'])
    k=next(r for r in records if r['label']=='K')
    k_sums=[e['apertures']['3']['sum'] for e in k['epochs']]
    k_scatter=[e['apertures']['3']['scatter'] for e in k['epochs']]
    mean,chi,freedom=constancy(k_sums,k_scatter)
    return dict(check='star-check',context='R18',found=FOUND,
        question='How much of the measured rise from '+first+' to '+last+' at R is also present in nearby comparison regions?',
        inputs=pinned,units='Native array sums. Pixels in the displayed 128 × 128 window, x right and y down, zero based.',
        star=dict(**STAR,separationArcsec=at_band['separationArcsec'],separationAtReferenceEpochArcsec=f(separation(target['ra'],target['dec'],STAR['ra'],STAR['dec']),4),
            eastArcsec=f((at_band['ra']-target['ra'])*math.cos(here)*3600,2),northArcsec=f((at_band['dec']-target['dec'])*3600,2),displayPixel=at_band['displayPixel'],atObservation=observed_star,
            note='Catalog row as listed on the query date. The position is moved by its proper motion from epoch '+str(EPOCH)+' to 00:00 UTC on each observation date. Separation and offsets are from the published position of R on '+last+'. This script does not query the catalog.'),
        projectSearch=dict(catalog='Gaia DR4',radiusArcsec=5,source='/data/revisit-trials.json',
            note='The project’s own cone searches around K and R used a 5 arcsec radius. This star is farther from R than that.'),
        fit=dict(method='Gnomonic projection about the coadd reference point, then an affine least-squares fit from tangent-plane arcseconds to coadd pixels using the five published positions. The display reverses the row axis.',
            tangentPoint=dict(ra=tangent[0],dec=tangent[1],source='research/sources.json',section=name),
            positions=len(records),rmsPixels=f(rms,4),arcsecPerPixel=f(scale,4),rmsWithoutRowFlip=f(fits[False][0],2)),
        target=dict(label='R',x=rx,y=ry,dates=dates,sums=[f(v) for v in sums],change=f(observed)),
        tolerance=dict(arcsec=TOLERANCE,pixels=f(TOLERANCE/scale,2),
            note='A band counts as anchored on the star on a date when its center line passes within this distance of the star’s position on that date. The tolerance was set after the misses were computed.'),
        bands=bands,
        localSearch=dict(withinPixels=12,bands=near,
            limit='A restricted search returns a maximum even in noise. It cannot establish a band detection or its origin.'),
        otherStars=dict(coneRadiusArcsec=CONE,note='The three stars listed are the only ones brighter than G 15 within '+str(CONE)+' arcsec of R in the cone query of '+STAR['queried']+'. These two are moved by their own proper motions. No fitted band points at either.',stars=others),
        controls=dict(band=last,compare=[first,last],apertureRadius=RADIUS,annulus=list(RING),perpendicularOffset=f(miss((rx,ry),angle,rho),3),
            direction='Stepped along the '+last+' band away from the star, at R’s own distance from the band.',dates=dates,rows=rows,
            overlap=dict(rPixels=int(target_pixels.sum()),adjacentSharedPixels=shared,rPixelsInBackground=annulus),
            quietDate=dates[0],largestOnQuietDate=f(max(abs(r['sums'][0]) for r in rows))),
        extrapolation=dict(model='Ordinary least squares line through change against step, read at step 0.',
            slopePerPixel=f(slope),predictedAtR=f(intercept),standardErrorAtR=f(error),observedAtR=f(observed),ratio=f(intercept/observed,3),
            leaveOneOut=leave_out,
            withoutNearestControl=dict(droppedStep=rows[0]['step'],slopePerPixel=f(without[0]),predictedAtR=f(without[1]),standardErrorAtR=f(without[2])),
            note='The standard error is the line-fit error at step 0 from the scatter of the controls about the line. It excludes correlations between overlapping regions, model choice and calibration errors.'),
        positionK=dict(label='K',dates=dates,sums=k_sums,scatter=k_scatter,weightedMean=f(mean),chiSquare=f(chi,3),degreesOfFreedom=freedom,
            method='Chi-square of the four published radius-3 sums about their weighted mean, with weights from the published local scatter.',
            limit='The scatter is the project’s descriptive local scatter, 1.4826 times the MAD of nearby apertures. It is not a calibrated uncertainty, so no probability is attached.'),
        search='Strongest straight band per date, plus a separate search restricted to lines passing within 12 pixels of R. Angles step by 0.5 degrees and offsets by 0.5 pixels. Pixels within a radius of six pixels around R are ignored.',
        limits='A single design chosen after inspection reproduces most of the October 29 to November 6 increase. '
            'This supports contamination, but the physical cause and any change in intrinsic brightness remain uncertain. '
            'The comparison regions share pixels. There is no calibrated bound on an intrinsic change. '
            'In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec. This script runs one grid. '
            'The sky-to-pixel fit uses five positions and the coadd reference point, not the full archive WCS. Proper motion is linear, with no parallax. Control apertures can contain faint sources.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write',action='store_true',help='Save the check to the public evidence table.')
    parser.add_argument('--synthetic-only',action='store_true',help='Exercise the projection, band search, control placement and line fit without reading sky data.')
    args=parser.parse_args()
    checks()
    print('Synthetic projection, band, control placement, aperture and line fit passed.',flush=True)
    if not args.synthetic_only:
        results=build()
        target=WEB/'data/star-check.json'
        text=json.dumps(results,ensure_ascii=False,separators=(',',':'),allow_nan=False)+'\n'
        if args.write:
            target.write_text(text,encoding='utf8',newline='\n')
        elif target.read_text(encoding='utf8')!=text:
            raise ValueError('Evidence differs from the published result')
        e,k=results['extrapolation'],results['positionK']
        print('Star',results['star']['separationArcsec'],'arcsec from R. Controls predict',e['predictedAtR'],'with line-fit error',e['standardErrorAtR'],
              'against',e['observedAtR'],'observed. Without the nearest control',e['withoutNearestControl']['predictedAtR'])
        print('Band misses at the star in arcsec:',[b['missAtStarArcsec'] for b in results['bands']],'K chi-square',k['chiSquare'],'for',k['degreesOfFreedom'])
