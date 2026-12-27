"""Make blinded paired displays. Local contrast stretch is for viewing only."""
from pathlib import Path
import argparse, json, hashlib, csv, random
from collections import Counter
from PIL import Image, ImageDraw, ImageFont
import numpy as np
from archive import HERE,SLABS
from signals import add_features,normalize
from scenes import read
from detector import observe

def assign_cases(samples):
    # Exactly four per controlled cell. Also twelve other unaltered scenes per region.
    cases=[]
    for tile in SLABS:
        counts=Counter()
        untouched=0
        for row,img in read(samples,tile):
            key=(row['kind'],row['track'])
            if counts[key]<4:
                counts[key]+=1
                cases.append((row,img,False))
            elif untouched<12:
                cases.append((row,img,True))
                untouched+=1
        assert untouched==12 and len(counts)==6 and set(counts.values())=={4}
    random.Random(68121).shuffle(cases)
    return cases

def render(data,side):
    # Ascending normalized brightness. No local enhancement near additions.
    shade=np.clip(.115+.35*np.arcsinh(data/3),0,1)
    return Image.fromarray(np.uint8(np.round(shade*255))).resize((side,side),Image.Resampling.BICUBIC).convert('RGB')

def label(draw,x,y,txt,font,col='#ccdae1'):
    draw.text((x,y),txt,fill=col,font=font,anchor='mm')

def draw_axes(draw,x,y,n,font):
    for j in range(10):
        s=(j+.5)*n/10
        label(draw,x+s,y-10,'ABCDEFGHIJ'[j],font)
        label(draw,x-10,y+s,str(j),font)
        # Short edge ticks only. No lines over the scientific features.
        draw.line((x+j*n/10,y+n+1,x+j*n/10,y+n+4),fill='#7696aa')
        draw.line((x+n+1,y+j*n/10,x+n+4,y+j*n/10),fill='#7696aa')

def generate(samples,output,answers):
    cases=assign_cases(samples)
    output.mkdir(exist_ok=True,parents=True)
    answers.mkdir(exist_ok=True,parents=True)
    index=[]
    for i,(row,img,sky)in enumerate(cases):
        letter=f"{i+1:03d}"
        if sky:
            data,_=normalize(img[:,::-1,:])
            truth={}
        else:
            data,truth,_,_=add_features(img,row)
        if i%12==0:
            full=Image.new("RGB",(1512,1136),'#071625')
            paint=ImageDraw.Draw(full)
            sm=ImageFont.load_default(size=14)
            regular=ImageFont.load_default(size=17)
            head=ImageFont.load_default(size=21)
        ox,oy=504*(i%3),284*((i%12)//3)
        paint.rounded_rectangle((ox+3,oy+2,ox+500,oy+279),radius=7,fill="#10283a")
        label(paint,ox+250,oy+21,letter,head,"#ffd790")
        label(paint,ox+135,oy+21,'1',regular)
        label(paint,ox+385,oy+21,'2',regular)
        for n in [0,1]:
            left,top=ox+25+247*n,oy+50
            full.paste(render(data[n],220),(left,top))
            draw_axes(paint,left,top,220,sm)
        filename=f'field-{i//12+1:02d}.jpg'
        if i%12==11:
            full.save(output/filename,quality=95,subsampling=0)
        index.append(dict(case=letter,id=row['id'],sheet=filename,group='unmodified' if sky else 'benchmark',
                         track=0 if sky else row['track'],kind=0 if sky else row['kind'],truth=truth))
    (answers/'panel-key.json').write_text(json.dumps(index,indent=1)+'\n',encoding='utf8')
    files=[dict(file=f.name,size=f.stat().st_size,sha256=hashlib.sha256(f.read_bytes()).hexdigest())for f in sorted(output.glob("field-*.jpg"))]
    (output/'manifest.json').write_text(json.dumps(files,indent=1)+'\n',encoding='utf8')
    print(len(cases),'paired panels',len(files),'sheets',sum(r['size']for r in files),'bytes')
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('dest',type=Path)
    p.add_argument('labels',type=Path)
    p.add_argument('--samples',type=Path,default=HERE/'samples')
    a=p.parse_args()
    generate(a.samples,a.dest,a.labels)

