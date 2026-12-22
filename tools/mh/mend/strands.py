# (Build 331) hair and beards as real strand cards. Locks (gen.py) were near-solid leaf shapes, because the game cut every texture hard (see a2c in index.html);
# with soft edges working, a card can be what it is everywhere else: a thin sheet of separate hairs. Long cards combed from the crown to the hairline, in three
# layers (a dense one near the skin, a looser one over it, single stray hairs on top), each vertex carrying how deep in the hair it lies (ao).
#   python3 strands.py atlas | <ids...>     OUT=dir (default out/)
import os,sys,json,struct,math,numpy as np,cv2
from scipy.spatial import cKDTree
from body import load
OUT=os.environ.get('OUT','out/');os.makedirs(OUT,exist_ok=True)
ATL='hair3_d.webp'
def atlas(W=2048,H=1024,cols=8,seed=3):
    rng=np.random.default_rng(seed);cw=W//cols;S=2;L=np.zeros((H*S,W*S),np.float32);A=np.zeros((H*S,W*S),np.float32)
    N=[230,230,210,95,85,75,16,10]
    for c in range(cols):
        w=cw*S;h=H*S;l=np.zeros((h,w),np.float32);a=np.zeros((h,w),np.float32);n=N[c];dense=c<3
        ncl=rng.integers(5,8);cc=np.sort(rng.uniform(.12,.88,ncl));ct=rng.uniform(.78,1.12,ncl);cl=rng.uniform(.72,1.,ncl)
        for s in rng.permutation(n):
            u=.04+.92*(s+.5)/n+rng.normal(0,.006);k=int(np.argmin(np.abs(cc-u)));edge=abs(u-.5)*2
            ln=cl[k]*(1-.22*edge**2)*(1-rng.uniform(0,.42)**1.7*(1 if dense else 1.2));ln=float(np.clip(ln,.3,.985))
            lum=float(np.clip(ct[k]*rng.normal(.80,.085),.3,1.));wd=int(rng.choice([4,5,5,6,7])) if c<6 else int(rng.choice([3,4,4]))
            am=rng.uniform(.002,.013)*(1 if c<6 else 2.2);ph=rng.uniform(0,6.28);fr=rng.uniform(2,5);pull=.42 if c<6 else .1;st0=rng.uniform(0,.16)**1.0*(rng.random()<.8);ts=np.linspace(st0,max(st0+.2,ln),42);ln=ts[-1]
            x=u+(cc[k]-u)*pull*ts**1.5+am*np.sin(ph+ts*fr*2)*(.25+ts);x=np.clip(x,.012,.988)
            pt=np.stack([x*w,(1-ts)*h],1)
            for i in range(41):
                f=1-np.clip((ts[i]-(ln-.16))/.16,0,1);al=float(f**.8)*float(np.clip((ts[i]-st0)/.06+.15,0,1));ww=max(1,int(round(wd*(1-.55*(ts[i]/ln)**2))))
                p,q=[tuple(int(v*16) for v in pt[j]) for j in (i,i+1)]
                cv2.line(l,p,q,lum*(.93+.07*math.sin(ts[i]*17+ph)),ww,cv2.LINE_AA,4);cv2.line(a,p,q,al,ww,cv2.LINE_AA,4)
        L[:,c*w:(c+1)*w]=l;A[:,c*w:(c+1)*w]=a
    m=A>.05;n8=cv2.blur((L*m),(41,121));d8=cv2.blur(m.astype(np.float32),(41,121));bg=np.where(d8>1e-3,n8/np.maximum(d8,1e-3),.7);L=np.where(m,L,bg*.9)
    L=cv2.resize(L,(W,H),interpolation=cv2.INTER_AREA);A=cv2.resize(A,(W,H),interpolation=cv2.INTER_AREA)
    from PIL import Image
    r=(np.dstack([L,L,L,A]).clip(0,1)*255).astype(np.uint8);Image.fromarray(r,'RGBA').save(OUT+ATL,'WEBP',quality=88,method=6,exact=True)
    g=r[...,:3]*(A[...,None])+np.array([70,110,70])*(1-A[...,None]);cv2.imwrite(OUT+'atlas_prev.jpg',cv2.resize(g.astype(np.uint8),(1536,768),interpolation=cv2.INTER_AREA));print('atlas',os.path.getsize(OUT+ATL)//1024,'KB')
B=load('A');P=B['P'];N=B['N'];N=N/np.linalg.norm(N,axis=1,keepdims=True);I=B['I'];COL=B['COL'].astype(np.float64);tree=cKDTree(P)
CEN=np.array([0,1.68,.045]);CROWN=np.array([0,1.778,-.012]);BALL=np.array([0,1.685,.035]);UP=np.array([0,1.,0])
def dense(n=180000,seed=1):
    rng=np.random.default_rng(seed);a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]];cen=(a+b+c)/3;ok=(cen[:,1]>1.36)&(np.abs(cen[:,0])<.22)
    ar=np.linalg.norm(np.cross(b-a,c-a),axis=1)*ok;ti=rng.choice(len(I),n,p=ar/ar.sum());u=rng.random(n);v=rng.random(n);f=u+v>1;u[f]=1-u[f];v[f]=1-v[f];w=[(1-u-v)[:,None],u[:,None],v[:,None]]
    mix=lambda X:X[I[ti,0]]*w[0]+X[I[ti,1]]*w[1]+X[I[ti,2]]*w[2];nn=mix(N);nn/=np.linalg.norm(nn,axis=1,keepdims=True);return mix(P),nn,mix(COL)
DP,DN,DC=dense()
# (the mouth's inside, the eye sockets' backs and the like are not surface: keep only points whose normal faces away from the head's middle)
mk=((DP-np.array([0,1.63,.05]))*DN).sum(1)>-.01;mk&=~((np.abs(DP[:,0])<.034)&(DP[:,1]>1.565)&(DP[:,1]<1.64)&(DP[:,2]<.145)&(DP[:,2]>.03));DP,DN,DC=DP[mk],DN[mk],DC[mk];DT=cKDTree(DP)
def surf(p,k=8):
    d,j=DT.query(p,k=k);w=1/(d+1e-4)**2;w/=w.sum(-1,keepdims=True);q=(DP[j]*w[...,None]).sum(-2);n=(DN[j]*w[...,None]).sum(-2);return q,n/np.linalg.norm(n,axis=-1,keepdims=True)
def unit(v):return v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def az(p):return np.abs(np.arctan2(p[:,0],p[:,2]-CEN[2]))
def is_ear(p):return (np.abs(p[:,0])>.0757)&(p[:,1]<1.678)&(p[:,1]>1.60)&(p[:,2]>.026)&(p[:,2]<.074)
def scalp(p=DP):
    yl=np.interp(az(p),[0,.35,.7,.95,1.05,1.13,1.20,1.28,1.80,1.92,2.5,3.15],[1.741,1.739,1.728,1.714,1.690,1.664,1.656,1.680,1.680,1.655,1.618,1.594]);return (p[:,1]>yl)&~is_ear(p)
def beard_mask(p,kind):
    x,y,z=np.abs(p[:,0]),p[:,1],p[:,2];lip=(x<.030)&(y>1.5835)&(y<1.6062)&(z>.13)|((x<.036)&(y>1.589)&(y<1.599)&(z>.12))
    front=np.arctan2(x,z-.03)
    top=np.interp(front,[0,.18,.32,.45,.7,.95,1.2,1.35,1.5],[1.6165,1.6155,1.607,1.600,1.608,1.622,1.645,1.668,1.668]);bot=np.interp(front,[0,.5,1.,1.5],[1.528,1.536,1.560,1.585])
    m=(y<top)&(y>bot)&(z>.028)&~lip&~is_ear(p)
    m&=~((z<.080)&(y>1.592))   # not up over the ear
    if kind=='mous':m=(x<.040)&(y>1.5985-.35*np.maximum(0,x-.026))&(y<1.6165)&(z>.14)&~((x<.030)&(y<1.6062)&(y>1.5835))
    if kind=='goat':m&=(front<.5)
    return m
def poisson(mask,r,rng,dens=None):
    idx=np.flatnonzero(mask);rng.shuffle(idx);acc=[];cell={}
    for i in idx:
        p=DP[i];rr=r;k=tuple(np.floor(p/r).astype(int));ok=True
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                for dz in(-1,0,1):
                    for j in cell.get((k[0]+dx,k[1]+dy,k[2]+dz),()):
                        if ((DP[j]-p)**2).sum()<rr*rr:ok=False
        if ok:acc.append(i);cell.setdefault(k,[]).append(i)
    return np.array(acc)
def rot(d,n,a):return d*np.cos(a)[:,None]+np.cross(n,d)*np.sin(a)[:,None]
def wob(p,f,s=0.):return np.sin(p[:,0]*f+1.3+s)*np.sin(p[:,1]*f*1.1+2.1+s*1.7)*np.sin(p[:,2]*f*.9+.4+s*.6)
def tang(d,n):return unit(d-n*(d*n).sum(1,keepdims=True))
def flow(st,p,n,layer=1):
    x,y,z=p[:,0],p[:,1],p[:,2];rad=p-CROWN;rl=np.linalg.norm(rad,axis=1,keepdims=True);r=rad/(rl+1e-6);d=r+np.cross(UP,r)*.45*np.exp(-(rl/.05)**2)+np.array([0,-.5,0])
    f=(np.clip((z-.02)/.06,0,1)*np.clip((y-1.715)/.03,0,1))[:,None]
    if st in('crop','tonsure'):d=d+f*np.array([.75,-.05,.35])
    if st=='tousle':d=d+f*np.array([-.8,-.05,.3])
    if st=='long' and layer==0:   # under the parting the first layer runs straight back, so no scalp shows in it
        d=np.where(((z>-.03)&(y>1.70))[:,None],np.stack([x*2,-.1+0*x,-1.+0*x],1),np.stack([np.sign(x)*.05,-1+0*x,-.12+0*x],1))
    elif st=='long':
        part=np.sign(x+.012);fr=np.clip((z+.03)/.05,0,1)[:,None];d=d*(1-fr)+fr*np.stack([part*(.75+0*x),-.25+0*x,-1.0+0*x],1)
        d=np.where((y<1.70)[:,None],np.stack([part*.05,-1+0*x,-.12+0*x],1),d)
    if st in('beard','goat'):d=np.stack([x*4.,-1+0*x,.25+0*x],1)+np.where((np.abs(x)>.05)[:,None],np.array([0,-.2,.55]),0.);mo=(y>1.6035)&(np.abs(x)<.045)&(z>.14);d=np.where(mo[:,None],np.stack([np.sign(x+1e-5)*1.1,-.75+0*x,.0*x],1),d)
    if st=='mous':d=np.stack([np.sign(x+1e-5)*1.25,-.55-8*np.maximum(0,np.abs(x)-.02),0*x],1)
    d=tang(d,n);a={'tousle':.55,'long':.10,'beard':.32,'goat':.32,'mous':.15}.get(st,.22)*wob(p,42)*2+.3*(st=='tousle')*wob(p,95,2.);return rot(d,n,a)
def cut_y(st,p):
    a=az(p)
    if st=='bowl':return np.interp(a,[0,.6,1.2,1.7,2.4,3.15],[1.722,1.718,1.700,1.688,1.672,1.668])
    if st=='fringe':return np.interp(a,[0,.45,.8,1.2,1.7,2.4,3.15],[1.724,1.710,1.668,1.612,1.592,1.582,1.580])
    if st=='long':return np.full(len(p),1.505)
    return None
#      spacing base/top/stray, width, length range, segs, volume (how far the top layer stands off), overrun past the hairline
STY={'h3_crop':('crop',(.0085,.0078,.017),.021,(.050,.075),7,.0065,.013),'h3_tousle':('tousle',(.0085,.0075,.013),.020,(.060,.095),8,.013,.020),
 'h3_bowl':('bowl',(.0090,.0080,.018),.024,(.2,.2),20,.009,9),'h3_fringe':('fringe',(.0090,.0080,.016),.024,(.3,.3),26,.009,9),'h3_long':('long',(.0092,.0080,.014),.026,(.42,.48),30,.010,9),
 'h3_tonsure':('tonsure',(.0085,.0080,.018),.019,(.035,.05),6,.0045,.010),
 'b3_full':('beard',(.0054,.0052,.0095),.0125,(.022,.036),6,.0045,.014),'b3_short':('beard',(.0050,.0048,.010),.010,(.013,.019),4,.0035,.006),'b3_goat':('goat',(.0052,.005,.0095),.0115,(.024,.038),6,.005,.012),'b3_mous':('mous',(.0040,.0038,.010),.0085,(.015,.023),5,.0022,.005)}
def grow(st,roots,rn,LEN,seg,lift,vol,over,rng,mask_t,layer):
    n=len(roots);L=rng.uniform(*LEN,n);mu=(roots[:,1]>1.6035)&(np.abs(roots[:,0])<.045)&(roots[:,2]>.14);L=np.where(mu&(st in('beard','goat')),np.minimum(L,rng.uniform(.012,.018,n)),L);vol=np.where(mu,min(vol,.0022),vol);sl=L/seg;p=roots.copy();nn=rn.copy();be=st in('beard','goat','mous');d=flow(st,p,nn,layer);j=rng.normal(0,.10 if st!='tousle' else .25,n);d=rot(d,nn,j)
    ed=mask_t[1].query(p)[0];l0=np.minimum(lift,.0004+.35*ed) if not be else np.full(n,.0003)+0*lift;pts=[p+nn*l0[:,None]];ns=[nn];cur=pts[0].copy();ln=np.full(n,seg+1.);cy=cut_y(st,roots);cj=rng.normal(0,.0035,n)
    if st=='long':cj=rng.normal(0,.018,n)
    free=np.zeros(n)
    for k in range(1,seg+1):
        t=k/seg;q,qn=surf(cur);h=((cur-q)*qn).sum(1);f=flow(st,cur,qn,layer)
        hang=(((h>.022)|(cur[:,1]<1.612))&(st in('long','fringe'))|((h>.022)&(st=='bowl')))
        g=np.where(hang[:,None],np.array([0,-1.,0])*1.,f);b=.55 if not be else .7;d=unit(d*b+g*(1-b)+(np.array([0,-1,0])*.10 if be else 0))
        nx=cur+d*sl[:,None];q,qn=surf(nx);h=((nx-q)*qn).sum(1);off=l0+(vol*max(layer,.35)+.002)*min(1,t*seg*np.mean(sl)/.03)
        if be:off=l0+ (vol*(1+layer))*t**.8
        if st=='long':off=off+.006*np.clip((1.68-nx[:,1])/.04,0,1)
        nx=nx+qn*np.maximum(0,off-h)[:,None]
        if not be:   # short hair is pressed back to the head as it goes, so it follows the skull
            nx=nx-qn*(np.maximum(0,h-off)*.5*(~hang))[:,None]
        d=unit(nx-cur)
        dead=ln<seg+.5
        if cy is not None:
            c=cut_y(st,nx)+cj;hit=(nx[:,1]<c)&~dead;fr=np.clip((cur[:,1]-c)/np.maximum(1e-5,cur[:,1]-nx[:,1]),.05,1);ln=np.where(hit,k-1+fr,ln)
        else:
            o=mask_t[0].query(q)[0];lim=over*(.35+.9*rng.random(n));hit=(o>lim)&~dead;ln=np.where(hit,k-.5,ln)
        e=is_ear(nx)&(np.abs(nx[:,0])<.12)&~dead
        if st in('crop','tousle','tonsure','bowl'):ln=np.where(e,k-1+.6,ln)
        if st=='long':ln=np.where((az(nx)<1.02)&(nx[:,1]<1.722)&(nx[:,2]>.05)&~dead,0,ln)   # nothing hangs before the face
        cur=np.where((ln<k)[:,None],cur+(nx-cur)*np.clip(ln-(k-1),0,1)[:,None],nx);pts.append(cur.copy());ns.append(qn)
    return np.array(pts).transpose(1,0,2),np.array(ns).transpose(1,0,2),np.minimum(ln,seg)
def build(pid):
    st,sp,w0,LEN,seg,vol,over=STY[pid];rng=np.random.default_rng(abs(hash(pid))%1 + sum(map(ord,pid))*97);be=st in('beard','goat','mous')
    m=beard_mask(DP,st) if be else scalp()
    if st in('bowl','fringe'):m&=DP[:,1]>cut_y(st,DP)+.004
    if st=='tonsure':m&=np.linalg.norm(DP-np.array([0,1.792,.012]),axis=1)>.07
    near=np.linalg.norm(DP-np.array([0,1.66,.05]),axis=1)<.25;mt=(cKDTree(DP[m]),cKDTree(DP[~m&near]))
    VV=[];UU=[];TT=[];NN=[];AO=[];LO=[];nv=0;nc=0
    for layer,(s,cols) in enumerate(zip(sp,[(0,1,2),(3,4,5),(6,7)])):
        ri=poisson(m,s,rng);ri=ri[np.argsort(DP[ri][:,1])];r=DP[ri];rn=DN[ri]
        P_,Nn,ln=grow(st,r,rn,LEN,seg,.0035+.0016*layer,vol*[.35,1.,1.45][layer],over,rng,mt,[0,1.,1.5][layer])
        W=w0*[1.15,1.,1.][layer]*rng.uniform(.8,1.2,len(ri))
        for i in range(len(ri)):
            if ln[i]<1.2:continue
            K=int(math.ceil(ln[i]))+1;pts=P_[i,:K];n=Nn[i,:K];d=unit(np.gradient(pts,axis=0));sd=unit(np.cross(d,n));cu=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))])
            if cu[-1]<.004:continue
            v=cu/cu[-1]
            if cut_y(st,r[:1]) is not None:v=v*(.80 if st!='long' else .93)     # cut hair ends blunter
            w=W[i]*np.interp(v,[0,.12,.6,1],[.75,1,1,.85]);tw=rng.uniform(-.25,.25);c=int(rng.choice(cols));fl=rng.random()<.5
            a=pts-sd*w[:,None]*.5+n*(tw*w*.5)[:,None];b=pts+sd*w[:,None]*.5-n*(tw*w*.5)[:,None]
            # rounded toward the head's own ball, so light falls across all of it in one sweep; a little of each card's own tilt keeps it from looking moulded
            hb=unit(pts-(BALL if not be else np.array([0,1.60,.07])));lat=unit(pts*np.array([1,0,1])-np.array([0,0,.02]));q=np.clip((1.66-pts[:,1])/.05,0,1)[:,None] if st in('long','fringe') else 0
            nb=unit(n*.45+hb*.55);nb=unit(nb*(1-q)+lat*q) if st in('long','fringe') else nb;ti=rng.normal(0,.10)
            VV.append(np.stack([a,b],1).reshape(-1,3));NN.append(np.stack([unit(nb-sd*(.22-ti)),unit(nb+sd*(.22+ti))],1).reshape(-1,3))
            u0,u1=(c+.015)/8,(c+.985)/8
            if be and layer<2:z=rng.uniform(0,.5);u0,u1=(c+.015+.97*z)/8,(c+.015+.97*(z+.5))/8   # a beard's cards are narrow: half a column each, so its hairs aren't finer than the head's
            u0,u1=(u1,u0) if fl else (u0,u1);UU.append(np.stack([np.stack([np.full(K,u0),v],1),np.stack([np.full(K,u1),v],1)],1).reshape(-1,2))
            ao=(([.55,.84,1.] if not be else [.72,.9,1.])[layer]+.16*v)*np.interp(v,[0,.25],[.75 if not be else .9,1.])*(1+rng.normal(0,.07));AO.append(np.repeat(np.clip(ao,.2,1),2))
            LO.append(np.repeat(np.clip((1.63-pts[:,1])/.13,0,1) if st=='long' else np.clip((1.66-pts[:,1])/.1,0,1)*.6 if st=='fringe' else (np.clip((1.555-pts[:,1])/.04,0,1)*.4 if st=='beard' else np.zeros(K)),2))
            q0=nv+2*np.arange(K-1);TT.append(np.stack([np.stack([q0,q0+1,q0+2],1),np.stack([q0+1,q0+3,q0+2],1)],1).reshape(-1,3));nv+=2*K;nc+=1
    V=np.concatenate(VV);UV=np.concatenate(UU);T=np.concatenate(TT);NR=np.concatenate(NN);ao=np.concatenate(AO);lo=np.concatenate(LO)
    anc=tree.query(V)[1];ib=np.uint32 if len(V)>65535 else np.uint16
    arrs=[('anchor',anc.astype(np.uint16)),('off',(V-P[anc]).astype(np.float32)),('uv',np.round(UV.clip(0,1)*65535).astype(np.uint16)),('index',T.astype(ib)),('loose',lo.astype(np.float32)),('nor',np.round(NR.clip(-1,1)*127).astype(np.int8)),('ao',np.round(ao*255).astype(np.uint8))]
    Hd={'id':pid,'kind':'beard' if be else 'hair','tex':{'d':ATL},'strands':True,'v3':True,'nv':len(V)};o=0;lay={}
    for nm,a in arrs:lay[nm]=[o,str(a.dtype),list(a.shape)];o+=a.nbytes;o+=(-o)%4
    Hd['layout']=lay;hj=json.dumps(Hd).encode();hj+=b' '*((-len(hj))%4)
    with open(OUT+pid+'.bin','wb') as f:
        f.write(b'BMP1'+struct.pack('<I',len(hj))+hj)
        for nm,a in arrs:f.write(a.tobytes());f.write(b'\0'*((-a.nbytes)%4))
    print(pid,nc,'cards',len(V),'verts',len(T),'tris',os.path.getsize(OUT+pid+'.bin')//1024,'KB',flush=True)
if __name__=='__main__':
    for a in sys.argv[1:] or ['atlas']+list(STY):
        atlas() if a=='atlas' else build(a)
