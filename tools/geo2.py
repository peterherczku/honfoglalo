import json, math, re, unicodedata
from shapely.geometry import shape, box, Point
from shapely.ops import unary_union, polylabel
from shapely import affinity
D='/tmp/geo/'
fs=json.load(open(D+'hk/varmegyek-magyarorszag-1910.geojson'))['features']+json.load(open(D+'hk/varmegyek-horvat-szlavon-1910.geojson'))['features']
lat0=math.radians(46.9);c=math.cos(lat0)
LON0,LON1,LAT0,LAT1=14.0,26.9,43.85,49.95
W=1500;k=W/((LON1-LON0)*c);H=(LAT1-LAT0)*k
def P(x,y): return ((x-LON0)*c*k,(LAT1-y)*k)
def proj(g): return affinity.affine_transform(g,[c*k,0,0,-k,-LON0*c*k,LAT1*k])
def polys(g): return [g] if g.geom_type=='Polygon' else [q for q in getattr(g,'geoms',[]) if q.geom_type=='Polygon']
def path(g,tol=0.6,minA=4):
    g=g.simplify(tol,preserve_topology=True);out=[]
    for pg in polys(g):
        if pg.area<minA: continue
        out.append('M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in list(pg.exterior.coords)[:-1])+'Z')
    return ''.join(out)
def lpath(g,tol=0.8):
    g=g.simplify(tol)
    ls=[g] if g.geom_type=='LineString' else list(getattr(g,'geoms',[]))
    out=[]
    for l in ls:
        if l.geom_type=='LinearRing' or l.geom_type=='LineString':
            if l.length<5: continue
            out.append('M'+'L'.join(f'{x:.1f},{y:.1f}' for x,y in l.coords))
    return ''.join(out)
def slug(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    return re.sub('[^a-z]+','',s)[:10]
groups={};cro={};seat={}
for f in fs:
    p=f['properties'];n=p['name'].replace(' vármegye','')
    if n.startswith('Fiume'): n='Modrus-Fiume'
    groups.setdefault(n,[]).append(shape(f['geometry']).buffer(0))
    cro[n]=p['orszagcsoport']!='magyarorszag'
    if p['name'].replace(' vármegye','')==n: seat[n]=p['szekhely']
regs={}
for n,gs in groups.items():
    g=proj(unary_union(gs)).buffer(0)
    # drop specks
    ps=[q for q in polys(g) if q.area>3]
    g=unary_union(ps)
    regs[slug(n)]=(n,g)
assert len(regs)==len(groups)
hun=unary_union([g for _,g in regs.values()]).buffer(0.3).buffer(-0.3)
out={'w':W,'h':round(H,1),'regions':[]}
bx,by=P(19.04,47.50);out['bp']=[round(bx,1),round(by,1)]
for i,(n,g) in regs.items():
    nb=[j for j,(m,g2) in regs.items() if j!=i and g.buffer(1.5).intersects(g2)]
    pg=max(polys(g),key=lambda q:q.area)
    pl=polylabel(pg,0.5)
    out['regions'].append({'id':i,'name':n,'seat':seat.get(n,''),'hr':cro[n],'d':path(g),'x':round(pl.x,1),'y':round(pl.y,1),'nb':nb,'a':round(g.area)})
out['hun']=path(hun,0.5,30)
crou=unary_union([g for n,g in regs.values() if cro[n]])
out['inner']=lpath(crou.buffer(0.5).boundary.intersection(unary_union([g for n,g in regs.values() if not cro[n]]).buffer(2)),0.8)
view=proj(box(9,39,32,55))
cs=json.load(open(D+'countries.geojson'))
land=unary_union([proj(shape(f['geometry']).buffer(0)) for f in cs['features'] if proj(shape(f['geometry']).buffer(0)).intersects(view)])
sea=view.difference(land).intersection(proj(box(10,40,30,53)))
out['sea']=path(sea.difference(hun.buffer(1)),0.8,20)
out['borders']=''
rv=json.load(open(D+'rivers.geojson'));rl=[]
vb=proj(box(12,42,29,51.5))
for f in rv['features']:
    p=f['properties'];g=proj(shape(f['geometry']))
    if g.intersects(vb) and p.get('scalerank',9)<=8: rl.append((p.get('name'),g.intersection(vb)))
out['rivers']=[{'n':n,'d':lpath(g,0.8)} for n,g in rl if lpath(g,0.8)]
lk=json.load(open(D+'lakes.geojson'));ll=[]
for f in lk['features']:
    g=proj(shape(f['geometry']).buffer(0))
    if g.intersects(vb): ll.append((f['properties'].get('name'),g.intersection(vb)))
out['lakes']=[{'n':n,'d':path(g,0.4)} for n,g in ll if path(g,0.4)]
# deco
import random;random.seed(7)
hb=hun.buffer(10);seab=sea.buffer(6)
avoid=[box(0,0,130,140),box(0,H-110,290,H+20)]
deco=[];tries=0
while len(deco)<620 and tries<40000:
    tries+=1
    x=random.uniform(-500,W+500);y=random.uniform(-320,H+320);pt=Point(x,y)
    if hb.contains(pt) or seab.contains(pt) or any(a.contains(pt) for a in avoid):continue
    if any((x-a)**2+(y-b)**2<26**2 for a,b,_ in deco):continue
    lon=LON0+x/(c*k);lat=LAT1-y/k
    alps= lon<16.6 and lat>45.6
    dinar= lat<45.3 and lon<19.5
    balk= lat<44.6
    carp= (lat>49.1 and 19<lon<24.5) or (lon>25.4 and 45.6<lat<48.5)
    if alps or dinar or carp or (balk and random.random()<.5): t='m' if random.random()<.75 else 'p'
    else: t=random.choice('ttpf')
    deco.append((round(x),round(y),t))
out['deco']=deco
json.dump(out,open('/tmp/work2/map.json','w'),ensure_ascii=False)
print(W,out['h'],len(out['regions']),len(out['sea']),len(json.dumps(out)))
for r in sorted(out['regions'],key=lambda r:r['a']): print(r['id'],r['name'],r['seat'],r['a'],len(r['nb']))
