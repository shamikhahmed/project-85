import json,numpy as np,struct
T='repo/makehuman/data/targets/'
V=[];F=[];FT=[];g=None;EYE={}
for l in open('base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]
    elif l.startswith('f ') and g=='body': F.append([int(p.split('/')[0])-1 for p in l.split()[1:]]); (EYE.setdefault(g,[]).extend(F[-1]) if 'eye' in g else 0)
V=np.array(V); RELIEF=.65; FACE_N=16; NOSE=.008; HAIR=[1.655,1.66,1.70,1.735,1.745,1.765,1.79,1.805,1.81]
def D(p):
    d=np.zeros_like(V)
    for l in open(T+p+'.target'):
        if l.startswith('#') or not l.strip(): continue
        a=l.split(); d[int(a[0])]+=[float(x) for x in a[1:4]]
    return d
uni=lambda n:D(f'macrodetails/universal-male-young-{n}')+.6*D(f'macrodetails/proportions/male-young-{n}-idealproportions')
for e,w in [('caucasian',.6),('asian',.3),('african',.1)]: V+=w*D(f'macrodetails/{e}-male-young')
A='averagemuscle-averageweight'; UA=uni(A)
V+=.3*UA+.42*uni('maxmuscle-averageweight')+.28*uni('maxmuscle-minweight')
V+=.1*D('torso/torso-muscle-dorsi-incr')+.35*D('torso/torso-muscle-pectoral-incr')+1.55*D('measure/measure-shoulder-dist-decr')+.35*D('torso/torso-vshape-decr')+.3*D('torso/torso-scale-horiz-incr')+.35*D('torso/torso-scale-depth-incr')-.35*D('measure/measure-calf-circ-incr')+.4*D('stomach/stomach-tone-incr')+.35*D('measure/measure-waist-circ-incr')*.5+1.1*D('measure/measure-neck-circ-decr')
both=lambda n:D('armslegs/l-'+n)+D('armslegs/r-'+n)
BASIS={'fat':uni('averagemuscle-maxweight')-UA,'thin':uni('averagemuscle-minweight')-UA,'muscle':uni('maxmuscle-averageweight')-UA,'slim':uni('minmuscle-averageweight')-UA,
 'belly+':.6*D('stomach/stomach-pregnant-incr')+.5*D('stomach/stomach-tone-decr'),'belly-':D('stomach/stomach-pregnant-decr')+.5*D('stomach/stomach-tone-incr'),
 'vee+':D('torso/torso-vshape-incr')+.5*D('torso/torso-muscle-dorsi-incr'),'vee-':D('torso/torso-vshape-decr')}
for k,n in dict(waist='waist-circ',hips='hips-circ',neck='neck-circ',arm='upperarm-circ',wrist='wrist-circ',thigh='thigh-circ',knee='knee-circ',calf='calf-circ',ankle='ankle-circ',shoulder='shoulder-dist').items():
    BASIS[k+'+']=D(f'measure/measure-{n}-incr'); BASIS[k+'-']=D(f'measure/measure-{n}-decr')
T_=lambda n:D('torso/torso-'+n)
BASIS['ribs+']=T_('scale-horiz-incr')*.6+T_('scale-depth-incr')*.8; BASIS['ribs-']=T_('scale-horiz-decr')*.6+T_('scale-depth-decr')*.8
BASIS['pec+']=T_('muscle-pectoral-incr'); BASIS['pec-']=T_('muscle-pectoral-decr')
BASIS['fore+']=both('lowerarm-fat-incr')+both('lowerarm-muscle-incr'); BASIS['fore-']=both('lowerarm-fat-decr')+both('lowerarm-muscle-decr')
sk=json.load(open('default.mhskel')); wt=json.load(open('default_weights.mhw'))['weights']
J={k:V[v].mean(0) for k,v in sk['joints'].items()}
JV=sk['joints']; B=sk['bones']
used=sorted({i for f in F for i in f}); print('verts',len(used),'faces',len(F))
ymin=V[used][:,1].min(); H=V[used][:,1].max()-ymin; S=1.85/H
print('height',H)
P=(V-[0,ymin,0])*S
J={k:(v-[0,ymin,0])*S for k,v in J.items()}
np.savez('mid.npz',P=P,used=np.array(used)); json.dump({k:list(v) for k,v in J.items()},open('joints.json','w'))
for b in ['root','spine05','spine04','spine03','spine02','spine01','neck01','head','clavicle.L','shoulder01.L','upperarm01.L','upperarm02.L','lowerarm01.L','lowerarm02.L','wrist.L','metacarpal1.L','finger3-1.L','finger3-2.L','finger3-3.L','finger1-1.L','pelvis.L','upperleg01.L','upperleg02.L','lowerleg01.L','lowerleg02.L','foot.L','toe1-1.L']:
    if b in B: print(b,B[b]['parent'],np.round(J[B[b]['head']],3),np.round(J[B[b]['tail']],3))

# ---- merged rig
import re
names=['pelvis','spineA','spineB','chest','neck','head']
FG=[f'f{k}{c}' for k in '2345' for c in 'ABC']
side=['clav','uarm','farm','ftwist','hand',*FG,'tA','tB','thigh','shin','foot','toe']
allb=names+[s+'.L' for s in side]+[s+'.R' for s in side]; I={n:i for i,n in enumerate(allb)}
def cls(b):
    m=re.match(r'(.*)\.(L|R)$',b); n,s=(m[1],'.'+m[2]) if m else (b,'')
    if n in('root','spine05','pelvis'): return 'pelvis'
    if n in('spine04','spine03'): return 'spineA'
    if n=='spine02': return 'spineB'
    if n in('spine01','breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n in('clavicle','shoulder01'): return 'clav'+s
    if n.startswith('upperarm'): return 'uarm'+s
    if n=='lowerarm01': return 'farm'+s
    if n=='lowerarm02': return 'ftwist'+s
    if n=='wrist' or n.startswith('metacarpal'): return 'hand'+s
    m=re.match(r'finger(\d)-(\d)',n)
    if m:
        if m[1]=='1': return ('tA' if m[2]=='1' else 'tB')+s
        return 'f'+m[1]+'ABC'[int(m[2])-1]+s
    if n.startswith('upperleg'): return 'thigh'+s
    if n.startswith('lowerleg'): return 'shin'+s
    if n=='foot': return 'foot'+s
    if n.startswith('toe'): return 'toe'+s
    return 'head'
N=len(P); W=np.zeros((N,len(allb)))
for b,l in wt.items():
    for i,w in l: W[i,I[cls(b)]]+=w
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
used=np.array(used)
def rings(idx):
    nb={i:set() for i in idx}
    for f in F:
        for a in range(4): nb[f[a]].update((f[a-1],f[(a+1)%4]))
    return [np.array(sorted(nb[i]-{i})) for i in idx]
nbl=rings(used)
def smooth(P,amt,it):
    for _ in range(it):
        Q=P.copy()
        for i,n in zip(used,nbl):
            if amt[i]>0: Q[i]=P[i]+amt[i]*.6*(P[n].mean(0)-P[i])
        P=Q
    return P
hw=W[:,I['head']]
nip=None
face=np.clip((hw-.55)/.3,0,1)
RAW=P.copy()
# a little more muscle relief, away from hands, feet and head
ch=[i for i in used if W[i,I['chest']]>.4 and .06<P[i,0]<.16 and 1.28<P[i,1]<1.42]; nz=rings(used); pos={i:k for k,i in enumerate(used)}
den=np.array([np.linalg.norm(P[nz[pos[i]]]-P[i],axis=1).mean() for i in ch]); tip=P[ch[int(den.argmin())]]; print('nipple',tip)
near=np.exp(-.5*((np.hypot(np.abs(P[:,0])-tip[0],P[:,1]-tip[1])/.019)**2))*(P[:,2]>.03); P=smooth(P,np.clip(near*2,0,1)*(W[:,I['chest']]>.3),60)
bodyw=np.clip(1-hw*2-sum(W[:,I[b+e]] for b in ['hand',*FG,'tA','tB','foot','toe'] for e in ['.L','.R'])*2,0,1)*(np.isin(np.arange(N),used))
low=smooth(P,bodyw,14); PRE=P.copy(); P=P+(P-low)*(RELIEF-.5*RELIEF*np.clip((W[:,I['thigh.L']]+W[:,I['thigh.R']]+W[:,I['pelvis']]),0,1))[:,None]*bodyw[:,None]
Q_=PRE.copy()
for _ in range(14):
    Q_=smooth(Q_,bodyw,1)
    Q_=Q_-(smooth(Q_,bodyw,1)-Q_)*1.06
MELT=(Q_-P)*bodyw[:,None]
# ---- a calm face: cut eyes and mouth out, close the skin over them, then soften nose and brow
from collections import Counter,defaultdict
eJ=J[sk['bones']['eye.L']['tail']]; mJ=None
nose_z=P[used][(hw[used]>.9)][:,2].max(); nose=[i for i in used if hw[i]>.9 and P[i,2]>nose_z-1e-6][0]
my=P[nose,1]-.037; print('eye',eJ,'nose',P[nose],'mouth y',my)
ax=np.abs(P[:,0])
gone=(hw>.5)&(P[:,2]>.06)&((((ax-eJ[0])/.0205)**2+((P[:,1]-eJ[1]-.001)/.0125)**2<1)|((ax/.031)**2+((P[:,1]-my)/.0135)**2<1)|((ax/.017)**2+((P[:,1]-P[nose,1]+.008)/.009)**2<1))
F=[f for f in F if not any(gone[i] for i in f)]
# what hung behind the openings goes too: keep the biggest connected piece
par=list(range(N))
def root(i):
    while par[i]!=i: par[i]=par[par[i]]; i=par[i]
    return i
for f in F:
    for i in f[1:]: par[root(i)]=root(f[0])
big=Counter(root(f[0]) for f in F).most_common(1)[0][0]; F=[f for f in F if root(f[0])==big]
E_=Counter(tuple(sorted((f[a-1],f[a]))) for f in F for a in range(4)); way={}
for f in F:
    for a in range(4):
        if E_[tuple(sorted((f[a-1],f[a])))]==1: way[f[a]]=f[a-1]   # hole edge, turned round
loops=[]
while way:
    a=next(iter(way)); lp=[a]
    while lp[-1] in way: 
        q_=way.pop(lp[-1])
        if q_==a: break
        lp.append(q_)
    loops.append(lp)
print('holes',[(len(l),np.round(P[l].mean(0),3).tolist()) for l in loops])
K=5; add=[]; base=N
for l in loops:
    n_=len(l); c0=P[l].mean(0); prev=l
    for k in range(1,K+1):
        t=k/(K+.35); cur=list(range(base+len(add),base+len(add)+n_)); add+=[P[i]*(1-t)+c0*t for i in l]
        F+=[[prev[a],prev[(a+1)%n_],cur[(a+1)%n_],cur[a]] for a in range(n_)]; prev=cur
    c1=base+len(add); add.append(c0)
    F+=[[prev[a],prev[(a+1)%n_],prev[(a+2)%n_],c1] for a in range(0,n_-1,2)]+([[prev[-1],prev[0],c1,c1]] if n_%2 else [])
F=[f for f in F]
new=len(add); P=np.vstack([P,add]); Wn=np.zeros((new,W.shape[1])); Wn[:,I['head']]=1; W=np.vstack([W,Wn]); N=len(P); hw=W[:,I['head']]; face=np.concatenate([face,np.ones(new)])
used=np.array(sorted({i for f in F for i in f})); nbl=rings(used); print('bad quads',sum(len(set(f))<4 for f in F),'new',new)
hole=np.zeros(N); hole[base:]=1
P=smooth(P,hole,120)
c_=np.array([0,1.735,.055]); ax=np.abs(P[:,0])
ear=np.clip((ax-.064)/.006,0,1)*(P[:,1]>1.69)*(P[:,1]<1.79)*(P[:,2]<.09)
hd=np.clip((hw-.6)/.3,0,1)*np.clip((P[:,1]-1.60)/.03,0,1)
fr=np.clip((P[:,2]-.04)/.04,0,1)
# the head as a distance from its middle, blurred by angle: a sculptor's face, no holes or lines
hv=np.array([i for i in used if hd[i]>.02]); src=np.array([i for i in used if hd[i]>.3 and ear[i]<.2])
A=np.bincount(np.array(F).ravel(),minlength=N)*0.0
for f in F:
    q4=P[f]; ar=np.linalg.norm(np.cross(q4[2]-q4[0],q4[3]-q4[1]))/8
    for i in f: A[i]+=ar
def ball(i): d=P[i]-c_; r=np.linalg.norm(d,axis=1); return d/r[:,None],r
ds,rs=ball(src); As=A[src].copy(); pn=np.array([0,1.708,.182])-c_; pn/=np.linalg.norm(pn)
def far(d):
    out=np.zeros(len(d))
    for lo in range(0,len(d),500):
        q=d[lo:lo+500]; ang=np.degrees(np.arccos(np.clip(q@ds.T,-1,1)))
        def blur(sig): w=np.exp(-.5*(ang/sig)**2)*As; return (w*rs).sum(1)/w.sum(1)
        near=np.exp(-.5*(np.degrees(np.arccos(np.clip(q@pn,-1,1)))/10)**2)
        out[lo:lo+500]=blur(12)*(1-near)+blur(8)*near
    return out
fz=np.clip((P[:,2]-.06)/.06,0,1); low_y=1.635-.03*fz
k_=hd*(1-np.clip(ear*1.6,0,1))*np.clip((P[:,1]-low_y)/.04,0,1); k_=k_*k_*(3-2*k_)
k_=smooth(np.stack([k_]*3,1),np.isin(np.arange(N),used)*1.0,6)[:,0]*(ear<.05)
P0=P.copy(); dv,rv=ball(hv); P[hv]=c_+dv*far(dv)[:,None]
for _ in range(45):
    P=smooth(P,k_*(hd>.3)*1.5,14); dv,rv=ball(hv); P[hv]=c_+dv*far(dv)[:,None]
kk=k_[:,None]; P=P0*(1-kk)+P*kk
P=smooth(P,hd*(1-ear)*np.clip(1-ear*2,0,1),5)
chin=np.exp(-.5*(np.linalg.norm(P-np.array([0,1.638,.155]),axis=1)/.028)**2); P=smooth(P,np.clip(chin*1.6,0,1)*(hw>.3),28)

rp={}
for s in 'LR':
    h=lambda b:J[B[b+'.'+s]['head']]; t=lambda b:J[B[b+'.'+s]['tail']]
    rp[s]=dict(clav=h('clavicle'),sh=h('upperarm01'),el=h('lowerarm01'),ftw=h('lowerarm02'),wr=h('wrist'),kn2=h('finger2-1'),kn3=h('finger3-1'),kn5=h('finger5-1'),**{f'f{k}{c}':h(f'finger{k}-{i+1}') for k in '2345' for i,c in enumerate('ABC')},t1=h('finger1-1'),t2=h('finger1-2'),hip=h('upperleg01'),knee=h('lowerleg01'),ank=h('foot'),toe=h('toe3-1') if ('toe3-1.'+s) in B else h('toe1-1'))
rest={'bones':allb,'pelvis':list(J[B['spine05']['head']]),'spineA':list(J[B['spine04']['head']]),'spineB':list(J[B['spine02']['head']]),'chest':list(J[B['spine01']['head']]),'neck':list(J[B['neck01']['head']]),'head':list(J[B['head']['head']]),'L':{k:[round(float(x),4) for x in v] for k,v in rp['L'].items()}}
for k in ['pelvis','spineA','spineB','chest','neck','head']: rest[k]=[round(float(x),4) for x in rest[k]]
# normals
def normals(P):
    n=np.zeros_like(P)
    for f in F:
        a=np.cross(P[f[2]]-P[f[0]],P[f[3]]-P[f[1]])
        for i in f: n[i]+=a
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
NN=normals(P)
np.savez('rig.npz',P=P,W=W,NN=NN,used=used,F=np.array(F)); json.dump(rest,open('rest.json','w'))
print(json.dumps(rest)[:900])

# ---- muscles, in the rest pose (left side, mirrored). Each: list of (centre, radii, facing or None, min dot)
L=rest['L']; sh=np.array(L['sh']); el=np.array(L['el']); wr=np.array(L['wr']); hip=np.array(L['hip']); kn=np.array(L['knee']); an=np.array(L['ank'])
Pm=P.copy(); Pm[:,0]=np.abs(P[:,0]); Nm=NN.copy(); Nm[:,0]=NN[:,0]*np.where(P[:,0]>=0,1,-1)
sm=lambda x,a,b: np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
def bw(*b): return sum(W[:,I[x+'.L']]+W[:,I[x+'.R']] if x+'.L' in I else W[:,I[x]] for x in b)
def along(a,b):
    d=b-a; t=((Pm-a)@d)/(d@d); return t
def limb(a,b,t0,t1,dirv,dot0,dot1,soft=.07):
    t=along(a,b); d=(b-a)/np.linalg.norm(b-a); r=Pm-a-np.outer(((Pm-a)@d),d); r/=np.maximum(np.linalg.norm(r,axis=1,keepdims=True),1e-9)
    dv=np.array(dirv,float); dv-=d*(dv@d); dv/=np.linalg.norm(dv)
    return sm(t,t0-soft,t0+soft)*(1-sm(t,t1-soft,t1+soft))*sm(r@dv,dot0,dot1)
def ell(c,r,face=None,d0=0,d1=.4,s=.25):
    q=np.sqrt((((Pm-np.array(c))/np.array(r))**2).sum(1)); m=1-sm(q,1-s,1+s)
    if face is not None: f=np.array(face,float); f/=np.linalg.norm(f); m=m*sm(Nm@f,d0,d1)
    return m
arm=sm(bw('uarm'),.35,.65); tor=1-sm(bw('uarm','farm','thigh','head','neck'),.4,.7); leg=sm(bw('thigh'),.3,.6)
MUS={}
y=Pm[:,1]; x=Pm[:,0]; z=Pm[:,2]
chest_low=1.315+.035*np.clip((x-.09)/.09,0,1)+.02*np.clip((.05-x)/.05,0,1)
MUS['chest']=ell([.10,1.395,.09],[.135,.105,.15],[0,0,1],.18,.5,.2)*sm(y,chest_low-.012,chest_low+.014)*(1-sm(bw('uarm'),.35,.75))*sm(x,.002,.014)
MUS['frontDelt']=limb(sh,el,-.12,.38,[.1,.1,1],.25,.6)*sm(bw('uarm','clav'),.4,.7)
MUS['sideDelt']=limb(sh,el,-.18,.40,[.8,.7,0],.55,.85)*sm(bw('uarm','clav'),.4,.7)
MUS['rearDelt']=limb(sh,el,-.12,.38,[.1,.1,-1],.25,.6)*sm(bw('uarm','clav'),.4,.7)
tb=along(sh,el); wb=np.sin(np.pi*np.clip((tb-.30)/.66,0,1))**.7
db=(el-sh)/np.linalg.norm(el-sh); rb=Pm-sh-np.outer((Pm-sh)@db,db); rb/=np.maximum(np.linalg.norm(rb,axis=1,keepdims=True),1e-9); vb=np.array([-.2,.3,1.]); vb-=db*(vb@db); vb/=np.linalg.norm(vb)
MUS['biceps']=sm(rb@vb-(1-wb)*.9,.2,.55)*sm(wb,.02,.4)*arm
MUS['triceps']=limb(sh,el,.32,.92,[.1,-.5,-1],.1,.5)*arm
MUS['forearms']=limb(el,wr,.06,.8,[0,0,1],-2,-1.5)*sm(bw('farm','ftwist'),.4,.7)
MUS['lats']=ell([.125,1.27,-.07],[.10,.155,.16],[.55,0,-1],.05,.4)*tor
MUS['midBack']=ell([.05,1.40,-.12],[.09,.13,.12],[0,0,-1],.2,.5)*tor
MUS['traps']=np.maximum(ell([.07,1.535,-.03],[.10,.055,.08],[0,.6,-.8],.1,.4),ell([.02,1.47,-.1],[.06,.10,.1],[0,0,-1],.2,.5))*(1-sm(bw('uarm','head'),.4,.7))
MUS['lowerBack']=ell([.045,1.13,-.10],[.055,.11,.1],[0,0,-1],.2,.5)*tor
MUS['abs']=ell([.035,1.15,.10],[.058,.17,.12],[0,0,1],.25,.6,.15)*tor*sm(y,1.045,1.07)
MUS['obliques']=ell([.125,1.13,.03],[.065,.105,.11],[1,0,.35],.2,.55)*tor
MUS['glutes']=ell([.09,.955,-.09],[.115,.10,.12],[.2,0,-1],.05,.4)
MUS['quads']=limb(hip,kn,.12,.92,[.15,0,1],.1,.5)*leg
MUS['hamstrings']=limb(hip,kn,.26,.92,[0,0,-1],.2,.55)*leg
MUS['adductors']=limb(hip,kn,.10,.55,[-1,0,0],.55,.85)*leg
MUS['calves']=limb(kn,an,.06,.58,[0,0,-1],.05,.45)*sm(bw('shin'),.5,.8)
mus=list(MUS); M=np.array([np.where(np.isin(np.arange(N),used),MUS[k],0) for k in mus])
M=smooth(np.ascontiguousarray(M.T),np.isin(np.arange(N),used)*1.0,5).T; M=np.clip(M*1.12,0,1); M*=np.where(M<.04,0,1)
# shorts: waist to mid thigh
sh0=np.clip(np.minimum((y-.70)/.08,(1.045+.02*np.clip(-z*8,-1,1)-y)/.08)+.5,0,1)*(bw('pelvis','thigh','spineA')>.4)
# ---- creases: how hollow the surface is, for soft shading
cav=np.zeros(N)
for i,nn in zip(used,nbl): cav[i]=((P[nn].mean(0)-P[i])@NN[i])
cs=smooth(np.stack([cav]*3,1),np.isin(np.arange(N),used)*1.0,3)[:,0]
edge=np.array([np.linalg.norm(P[nn]-P[i],axis=1).mean() for i,nn in zip(used,nbl)]); ce=np.zeros(N); ce[used]=cs[used]/np.maximum(edge,1e-4)
print('cav',np.percentile(ce[used],[5,50,95]))
C8=np.round(np.clip(.5+ce[used]*2.6,0,1)*255).astype('u1')
C8=np.round(128+(C8.astype(float)-128)*(1-np.clip(hd[used]*1.5,0,1))).astype('u1')
# ---- short hair: above a line that runs from the forehead over the ears to the neck
ey=J['l-eye____'] if 'l-eye____' in J else np.array([.03,1.735,.12])
eyv=[i for i in used if W[i,I['head']]>.9 and P[i,1]>1.6]; top=P[eyv,1].max(); zf=P[eyv,2].max(); zb=P[eyv,2].min()
print('head top',top,'z',zb,zf)
t_=np.clip((P[:,2]-zb)/(zf-zb),0,1)
line=np.interp(t_,[0,.18,.36,.46,.60,.72,.80,.90,1],HAIR)
hair=np.clip((P[:,1]-line)/.007+.5,0,1)*(W[:,I['head']]>.5)
hair=np.zeros(N); 
inear=np.zeros(N)
# ---- export
rm=-np.ones(N,int); rm[used]=np.arange(len(used)); n=len(used)
pos=P[used]; q=np.round(pos*16000).astype('<i2')
topk=np.argsort(-W[used],1)[:,:4]; tw=np.take_along_axis(W[used],topk,1); tw/=tw.sum(1,keepdims=True); tw8=np.round(tw*255).astype(int); tw8[:,0]+=255-tw8.sum(1)
quads=np.array([[rm[i] for i in f] for f in F],'<u2')
b8=lambda a:np.round(np.clip(a,0,1)*255).astype('u1')
blob=q.tobytes()
while len(blob)%4: blob+=b'\0'
blob+=topk.astype('u1').tobytes()+tw8.astype('u1').tobytes()+b8(M[:,used]).tobytes()+b8(sh0[used]).tobytes()+C8.tobytes()
if len(blob)%2: blob+=b'\0'
blob+=quads.tobytes()
# ---- shapes: how the body changes, one way each
MELT=np.vstack([MELT,np.zeros((N-len(MELT),3))])/S; BASIS['melt']=MELT
sole=[i for i in used if P[i,1]<.03]
shapes=[]; blob2=b''
R0=lambda V2:{**{k:V2[JV[B[b]['head']]].mean(0) for k,b in [('pelvis','spine05'),('spineA','spine04'),('spineB','spine02'),('chest','spine01'),('neck','neck01'),('head','head')]},
  'L':{k:V2[JV[B[b+'.L']['head']]].mean(0) for k,b in [('clav','clavicle'),('sh','upperarm01'),('el','lowerarm01'),('ftw','lowerarm02'),('wr','wrist'),('kn2','finger2-1'),('kn3','finger3-1'),('kn5','finger5-1'),*[(f'f{k}{c}',f'finger{k}-{i+1}') for k in '2345' for i,c in enumerate('ABC')],('t1','finger1-1'),('t2','finger1-2'),('hip','upperleg01'),('knee','lowerleg01'),('ank','foot'),('toe','toe3-1')]}}
r5=lambda v:[round(float(x),5) for x in v]
for k,d in BASIS.items():
    d=np.vstack([d,np.zeros((max(0,N-len(d)),3))])*S; d=d-[0,d[sole,1].mean(),0]
    hs=np.clip((P[:,1]-1.62)/.05,0,1)*np.clip((hw-.5)/.3,0,1); mv=d[[i for i in used if P[i,1]>1.80]].mean(0); d[:len(hs)]=d[:len(hs)]*(1-hs[:,None])+mv*hs[:,None]
    # left and right alike
    e=d[used]; m=np.abs(e).max(); nz=np.where(np.linalg.norm(e,axis=1)>max(m/254,.00012))[0]
    j=R0(d); shapes.append({'name':k,'n':len(nz),'max':float(m),'J':{a:(r5(v) if a!='L' else {c:r5(x) for c,x in v.items()}) for a,v in j.items()}})
    blob2+=nz.astype('<u2').tobytes()+np.round(e[nz]/m*127).astype('i1').tobytes()
    if len(blob2)%2: blob2+=b'\0'
out={**rest,'n':n,'quads':len(quads),'muscles':mus,'shapes':shapes}
import gzip,sys
R_='/home/claude/project-85/'
open(R_+'public/body.bin','wb').write(blob+blob2); json.dump(out,open(R_+'src/move3d/rest.json','w'))
print(n,len(quads),len(blob),len(blob2),len(gzip.compress(blob+blob2)),'offset shapes',len(blob))
