"""(Build 331) the plate harness, modelled: every plate a sheet with rolled or folded edges, domed rivets, straps with buckles, on one texture atlas whose occlusion is
baked in Blender (bake_harness.py). Shapes follow a mid-15th-century field harness: globose breastplate and plackart, hooped fauld with tassets, domed pauldrons
with lames, winged couters and poleyns, closed greaves, lamed sabatons.
   python3 harness.py OUTDIR BODYDIR        writes harness_{body,arms,legs}.bin and atlas.npz (what lies where on the atlas)"""
import sys,json,math,numpy as np
from scipy.spatial import ConvexHull,cKDTree
from scipy.ndimage import gaussian_filter1d,gaussian_filter
from parts import write
from body import load
OUT,BD=sys.argv[1:3];unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12);ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((np.asarray(x,float)-a)/(b-a),0,1))
NTH=96;TH=2*np.pi*np.arange(NTH)/NTH
class Tube:
    """a limb or the trunk as taut sections square to an axis: R(t,th), th from e1 toward e2"""
    def __init__(s,V,A,B,ref,t0,t1,sel,n=40,sm=(2.,2.5),half=.016):
        s.A=A;s.L=np.linalg.norm(B-A);s.d=(B-A)/s.L;s.e1=unit(ref-s.d*(ref@s.d));s.e2=np.cross(s.d,s.e1);s.ts=np.linspace(t0,t1,n);X=V[sel]-A;h=X@s.d/s.L;P=np.stack([X@s.e1,X@s.e2],1);R=[]
        for t in s.ts:
            q=P[np.abs(h-t)*s.L<half];
            if len(q)<6:R.append(np.full(NTH,np.nan));continue
            H=q[ConvexHull(q).vertices];nx=np.roll(H,-1,0)-H;nn=np.stack([nx[:,1],-nx[:,0]],1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9;dd=(H*nn).sum(1);D=np.stack([np.cos(TH),np.sin(TH)],1);c=D@nn.T;R.append(np.where(c>1e-6,np.maximum(dd,.004)/np.maximum(c,1e-6),9).min(1))
        R=np.array(R);g=~np.isnan(R[:,0]);R=np.stack([np.interp(s.ts,s.ts[g],R[g,k]) for k in range(NTH)],1);s.R=gaussian_filter(np.maximum(R,gaussian_filter(R,sm,mode=('nearest','wrap'))),(sm[0]*.6,sm[1]*.6),mode=('nearest','wrap'))
    def r(s,t,th):
        a=(np.asarray(th)%(2*np.pi))/(2*np.pi)*NTH;i=np.floor(a).astype(int);f=a-i;q=np.clip((np.asarray(t)-s.ts[0])/(s.ts[1]-s.ts[0]),0,len(s.ts)-1.001);k=q.astype(int);g=q-k;R=s.R
        return (R[k,i%NTH]*(1-f)+R[k,(i+1)%NTH]*f)*(1-g)+(R[k+1,i%NTH]*(1-f)+R[k+1,(i+1)%NTH]*f)*g
    def at(s,t,th,r):t=np.asarray(t)[...,None];return s.A+s.d*(t*s.L)+(s.e1*np.cos(th)[...,None]+s.e2*np.sin(th)[...,None])*np.asarray(r)[...,None]
ROLL=[(.0004,.0001),(.0024,.0012),(.0031,.0032),(.0014,.0054),(-.0014,.0040)];LIP=[(0,0),(.0004,-.0012),(-.0010,-.0026),(-.012,-.0028)]
class Suit:
    def __init__(s,nm):s.V=[];s.N=[];s.U=[];s.W=[];s.F=[];s.n=0;s.nm=nm;s.rects=[];s.k=0
    def push(s,P,N,U,W,q):
        s.V.append(P);s.N.append(N);s.U.append(U);s.W.append(W);s.F.append(q+s.n);s.n+=len(P)
    def grid(s,G,W,uv,flip=None,ref=None):
        R,C=G.shape[:2];du=np.gradient(G,axis=1);dv=np.gradient(G,axis=0);n=unit(np.cross(du,dv))
        if ref is not None:n*=np.sign((n*ref).sum(-1).mean()+1e-12)
        a=(np.arange(R-1)[:,None]*C+np.arange(C-1)[None]).ravel();q=np.concatenate([np.stack([a,a+1,a+C+1],1),np.stack([a,a+C+1,a+C],1)]);V=G.reshape(-1,3);M=n.reshape(-1,3);g=np.sign((np.cross(V[q[:,1]]-V[q[:,0]],V[q[:,2]]-V[q[:,0]])*M[q].mean(1)).sum(1).mean())
        q=q if g>0 else q[:,::-1];s.push(V,M,uv.reshape(-1,2),np.broadcast_to(W,(R,C,W.shape[-1])).reshape(-1,W.shape[-1]),q);return n
    def rect(s,w,h,kind,info=None):   # a place on the atlas for something w x h metres; the packer fills it in later, the same for every build
        key=s.nm+str(s.k);s.k+=1;r=ATL.get(key)
        if r is None:r=ATL[key]=dict(w=w,h=h,kind=kind,info=info or {},x=0,y=0)
        return r
    def plate(s,T,tb,tt,thc,span,clr,W,NU=14,NV=30,roll='tb',ridge=None,rivets=(),kind='steel',extra=None,mirror=False,line=0,strapends=False,G=None,out=None,full=None):
        """tb/tt: bottom/top as numbers or f(v in -1..1); span: total angle, number or f(u in 0..1); clr: clearance, number or f(t,dth)"""
        if G is not None:t=np.zeros(G.shape[:2]);NU,NV=G.shape[0]-1,G.shape[1]-1;return s._skin(G,out,W,t,NU,NV,roll,bool(full),rivets,kind,line)
        f=lambda x,*a:x(*a) if callable(x) else np.full(np.shape(a[0]),float(x))
        NU=max(2,int(round(NU*.62)));NV=max(4,int(round(NV*.72))) if NV>18 else NV;u=np.linspace(0,1,NU+1);v=np.linspace(-1,1,NV+1);U,Vv=np.meshgrid(u,v,indexing='ij');b=f(tb,Vv);t_=f(tt,Vv);t=b+(t_-b)*U;dth=Vv*f(span,U)/2;th=thc+dth;r=T.r(t,th)+f(clr,t,dth)
        if ridge:r=r+ridge[1]*np.exp(-np.abs(dth/ridge[0])**1.35)*(ridge[2](t) if len(ridge)>2 else 1)
        if extra is not None:r=r+extra(t,dth)
        G=T.at(t,th,r);full=f(span,np.array([.5]))[0]>6.28
        out=T.at(t,th,r*0+1)-T.at(t,th,r*0);return s._skin(G,out,W,t,NU,NV,roll,full,rivets,kind,line)
    def _skin(s,G,out,W,t,NU,NV,roll,full,rivets,kind,line):
        w=np.linalg.norm(np.diff(G,axis=1),axis=2).sum(1).max();h=np.linalg.norm(np.diff(G,axis=0),axis=2).sum(0).max()
        R=s.rect(w+.012,h+.012,kind,dict(roll=roll,full=full,line=line));cu=np.concatenate([np.zeros((NU+1,1)),np.cumsum(np.linalg.norm(np.diff(G,axis=1),axis=2),1)],1);cu=cu-cu[:,-1:]/2+w/2;cv=np.concatenate([np.zeros((1,NV+1)),np.cumsum(np.linalg.norm(np.diff(G,axis=0),axis=2),0)],0)
        uv=np.stack([cu+.006,cv+.006],-1);n=s.grid(G,W(t),R_uv(R,uv),ref=out)
        # edges: b bottom, t top, s the two sides (not on a closed tube)
        eds=[('b',G[0],n[0],unit(G[0]-G[1]),W(t)[0],uv[0]),('t',G[-1],n[-1],unit(G[-1]-G[-2]),W(t)[-1],uv[-1])]+([] if full else [('s',G[:,0],n[:,0],unit(G[:,0]-G[:,1]),W(t)[:,0],uv[:,0]),('s',G[:,-1],n[:,-1],unit(G[:,-1]-G[:,-2]),W(t)[:,-1],uv[:,-1])])
        for e,p,nn,o,ww,euv in eds:
            o=unit(o-nn*(o*nn).sum(1,keepdims=True));L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))])
            for nmz,prof in ((('roll',ROLL),) if e in roll and kind=='steel' else ())+(('lip',LIP),):
                pr=np.array(prof)*(1 if nmz=='roll' or kind=='steel' else np.array([1,1.4]));X=p[None]+o[None]*pr[:,0,None,None]+nn[None]*pr[:,1,None,None];Lr=s.rect(L[-1]+.004,.016,'edge' if nmz=='roll' else ('lip' if kind=='steel' else 'strapedge'));pl=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pr,axis=0),axis=1))])
                uvv=np.stack(np.broadcast_arrays(L[None]+.002,np.minimum(pl,.014)[:,None]+.001),-1);cen=p[None]+(-.004*o+(.0028 if nmz=='roll' else .02)*nn)[None];s.grid(X,np.broadcast_to(ww[None],X.shape[:2]+ww.shape[-1:]),R_uv(Lr,uvv),ref=(X-cen) if nmz=='roll' else np.broadcast_to((o-nn*.6)[None],X.shape))
        for rv in rivets:   # (u, v) on the plate, size
            uu,vv=rv[0],rv[1];sz=rv[2] if len(rv)>2 else .0042;i=min(NU,max(0,int(round(uu*NU))));j=min(NV,max(0,int(round((vv+1)/2*NV))));s.rivet(G[i,j],n[i,j],W(t)[i,j],sz,rv[3] if len(rv)>3 else 'steel');R['info'].setdefault('riv',[]).append((float(uv[i,j,0]),float(uv[i,j,1]),sz))
        return G,n
    def rivet(s,p,n,w,sz,kind='steel'):
        a=unit(np.cross(n,[.3,1,.2]));b=np.cross(n,a);K=6;pr=[(1.15,-.0002),(.92,.42*sz),(.48,.74*sz),(0.02,.84*sz)];z=np.linspace(0,2*np.pi,K+1);X=np.array([p+(a*np.cos(z)[:,None]+b*np.sin(z)[:,None])*sz*q+n*(h) for q,h in pr]);R=s.rect(.016,.016,'latten' if kind=='latten' else 'rivet') if (s.nm,'r'+kind) not in SHARE else SHARE[(s.nm,'r'+kind)];SHARE[(s.nm,'r'+kind)]=R
        rr=np.array([q for q,_ in pr])*.0065;uv=np.stack([.008+rr[:,None]*np.cos(z),.008+rr[:,None]*np.sin(z)],-1);s.grid(X,np.broadcast_to(w,X.shape[:2]+w.shape[-1:]),R_uv(R,uv),ref=np.broadcast_to(n,X.shape)*1.+(X-p)*50)
    def buckle(s,p,n,tg,w,sz=.013):
        n=unit(n);tg=unit(tg-n*(tg@n));ax=np.cross(n,tg);K=6;R=SHARE.get((s.nm,'bk')) or s.rect(.016,.016,'latten');SHARE[(s.nm,'bk')]=R
        def bar(path,r,closed):
            path=np.array(path);t=unit(np.roll(path,-1,0)-np.roll(path,1,0)) if closed else unit(np.gradient(path,axis=0));e=np.broadcast_to(n,path.shape);e=unit(e-t*(e*t).sum(1,keepdims=True));f=np.cross(t,e);z=np.linspace(0,2*np.pi,K+1);X=np.array([path+(e*np.cos(a)+f*np.sin(a))*r for a in z]);X=np.concatenate([X,X[:,:1]],1) if closed else X;c=np.concatenate([path,path[:1]]) if closed else path;uv=np.stack(np.broadcast_arrays(np.linspace(.003,.013,X.shape[1])[None],np.linspace(.003,.013,K+1)[:,None]),-1);s.grid(X,np.broadcast_to(w,X.shape[:2]+w.shape[-1:]),R_uv(R,uv),ref=X-c[None])
        q=[(-.8,-1.15),(.55,-1.25),(1.05,-.8),(1.05,.8),(.55,1.25),(-.8,1.15)];bar([p+tg*x*sz+ax*y*sz+n*.0022 for x,y in q],.0017,True);bar([p-tg*.8*sz+n*.0030,p+tg*.2*sz+n*.0042,p+tg*1.12*sz+n*.0036],.0012,False)
ATL={};SHARE={};SZ=2048;PPM=[1000.]
def R_uv(R,uv):return np.stack([(R['x']+uv[...,0]*PPM[0])/SZ,1-(R['y']+uv[...,1]*PPM[0])/SZ],-1)
def pack():   # shelves, tallest first; the finest scale that fits
    ks=sorted(ATL,key=lambda k:-ATL[k]['h'])
    for ppm in range(2600,300,-20):
        x=y=3;sh=0;ok=True
        for k in ks:
            w=int(math.ceil(ATL[k]['w']*ppm))+4;h=int(math.ceil(ATL[k]['h']*ppm))+4
            if x+w>SZ:x=3;y+=sh;sh=0
            if y+h>SZ or w>SZ-6:ok=False;break
            ATL[k]['x']=x+1;ATL[k]['y']=y+1;x+=w;sh=max(sh,h)
        if ok:PPM[0]=float(ppm);print('atlas at',ppm,'px per metre,',len(ks),'pieces');return
def suit(b,bi):
    J={k:np.array(v,float) for k,v in json.load(open(f'{BD}/body{bi}.json'))['J'].items()};B=load(b);V=B['P'];nm=list(B['names']);nj=len(nm);ix=lambda n:nm.index(n)
    ws=lambda ns:sum(np.where(np.isin(B['J'][:,k],[ix(n) for n in ns if n in nm]),B['W'][:,k],0) for k in range(4))
    def one(n):
        w=np.zeros(nj);w[ix(n)]=1;return lambda t:np.broadcast_to(w,np.shape(t)+(nj,))
    def two(a,c,t0,t1):
        wa=np.zeros(nj);wc=np.zeros(nj);wa[ix(a)]=1;wc[ix(c)]=1;return lambda t:(1-ss(t0,t1,t))[...,None]*wa+ss(t0,t1,t)[...,None]*wc
    def mix(d):
        w=np.zeros(nj)
        for n,x in d.items():w[ix(n)]=x
        return lambda t:np.broadcast_to(w,np.shape(t)+(nj,))
    # ------------------------------------------------ trunk: t is height in metres above the hips joint / L, th 0 = front, +pi/2 = the body's left (+x)
    S=Suit('B');hy=J['Hips'][1];ny=J['Neck'][1];A=np.array([0,hy,.012]);Bt=np.array([0,ny,.012]);L=ny-hy;y_=lambda y:(y-hy)/L
    arm=ws(['LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand']);nk=ws(['Neck','Head'])
    T=Tube(V,A,Bt,np.array([0,0,1.]),y_(.66),y_(1.52),(arm<.25)&(nk<.5)&(np.abs(V[:,0])<.215),n=60,sm=(2.2,3.));sg0=1 if T.e2[0]>0 else -1
    # the chest is one globe: no hollow between breast and belly, fullest at mid chest, drawn in at the waist
    yw=1.075;clrT=.0215
    glob=lambda t,d:.017*np.exp(-((t*L+hy-1.255)/.115)**2)*np.cos(np.clip(d,-1.5,1.5)*.9)**2
    env=lambda t,d:np.maximum(0,_front(t)-T.r(t,d))*np.exp(-(d/.75)**2)
    fr=T.r(np.linspace(y_(1.0),y_(1.47),60),np.zeros(60));yy=np.linspace(1.0,1.47,60);tg=np.interp(yy,[1.0,1.075,1.16,1.25,1.33,1.40,1.47],np.interp([1.0,1.075,1.16,1.25,1.33,1.40,1.47],yy,fr));_p=lambda t:np.interp(np.asarray(t)*L+hy,yy,np.maximum(gaussian_filter1d(fr,7,mode='nearest'),fr*.99));_front=_p
    brW=two('Spine1','Spine2',y_(1.13),y_(1.28));hipW=mix({'Hips':.78,'Spine':.22});wst=two('Spine','Spine1',y_(1.05),y_(1.12))
    flg=lambda t:.013*np.exp(-np.clip((np.asarray(t)*L+hy-yw+.012)/.016,0,9)**2)     # the waist's flange, over which the fauld hangs
    S.plate(T,lambda v:np.full(np.shape(v),y_(yw)),lambda v:y_(1.424+.030*np.abs(v)**1.6),0,lambda u:2*np.interp(u,[0,.45,.62,.8,1],[1.52,1.50,1.17,.80,.66]),lambda t,d:clrT+glob(t,d)+env(t,d)+flg(t),brW,NU=40,NV=52,roll='tbs',ridge=(.10,.0055,lambda t:ss(y_(1.10),y_(1.2),t)),rivets=[(.05,x,.0036) for x in (-.93,-.6,.6,.93)]+[(.93,-.80,.0045,'latten'),(.93,.80,.0045,'latten')],line=1)
    S.plate(T,lambda v:np.full(np.shape(v),y_(yw-.004)),lambda v:y_(1.150+.085*np.clip(1-np.abs(v)/.42,0,1)**1.5+.012*np.exp(-((np.abs(v)-.62)/.12)**2)),0,3.02,lambda t,d:clrT+.0042+glob(t,d)+env(t,d)+flg(t),wst,NU=22,NV=52,roll='tbs',ridge=(.10,.005),rivets=[(.92,0,.0052,'latten'),(.10,-.55),(.10,0),(.10,.55),(.10,-.9),(.10,.9)],line=1)
    S.plate(T,lambda v:np.full(np.shape(v),y_(yw)),lambda v:y_(1.462-.020*(1-np.abs(v)**1.5)),np.pi,lambda u:2*np.interp(u,[0,.45,.6,.8,1],[1.74,1.72,1.38,.95,.76]),lambda t,d:.0185+.006*np.exp(-((t*L+hy-1.33)/.09)**2)+flg(t),two('Spine1','Spine2',y_(1.13),y_(1.28)),NU=38,NV=52,roll='tbs',ridge=(.12,-.004),rivets=[(.05,-.8),(.05,.8),(.05,-.4),(.05,.4)],line=1)
    for sg in(-1,1):   # side straps and buckles, shoulder straps
        for yb in(1.115,1.205):S.strapq(T,y_(yb),y_(yb+.021),sg*np.pi/2+.10*sg,.74,.0345,wst if yb<1.15 else brW,sg)
        th=np.linspace(0,1,13);p0=np.array([sg*.103,1.437,None],object)
    fl=lambda y:.0235+.010*ss(1.06,.90,y)
    for k in range(5):   # the fauld: five hoops, each lapped by the one above, flaring over the hips
        a=1.079-k*.036;bb=a-.050;S.plate(T,lambda v,bb=bb,k=k:y_(bb-(.006*k/4)*np.cos(v*np.pi/2)),y_(a),0,3.06,lambda t,d,k=k:fl(t*L+hy)+.0032*(4-k)*.5+.0028*(1-ss(y_(a-.02),y_(a),t))*0,hipW if k else mix({'Hips':.6,'Spine':.4}),NU=7,NV=46,roll='b',rivets=[(.62,-.955,.0032),(.62,.955,.0032)],line=0)
        if k<4:S.plate(T,lambda v,bb=bb:y_(bb)+0*v,y_(a),np.pi,3.20,lambda t,d,k=k:fl(t*L+hy)-.0065+.0032*(4-k)*.5,hipW if k else mix({'Hips':.6,'Spine':.4}),NU=7,NV=46,roll='b',rivets=[(.62,-.94,.0032),(.62,.94,.0032)])
    # ------------------------------------------------ arms and legs, one side modelled, the other mirrored
    SA=Suit('A');SL=Suit('L');P_=S
    for sd,xs in(('Left',1),):
        a0,a1,a2,a3=J[sd+'Arm'],J[sd+'ForeArm'],J[sd+'Hand'],J.get(sd+'HandMiddle1',J[sd+'Hand']+np.array([.09,0,0]));up=np.array([0,1.,0]);UA=Tube(V,a0,a1,up,-.62,1.2,ws([sd+'Arm',sd+'Shoulder'])>.45,n=44,sm=(2.6,2.6));FA=Tube(V,a1,a2,up,-.3,1.2,ws([sd+'ForeArm',sd+'Hand'])>.4,n=36);HA=Tube(V,a2,a3,up,-.5,1.3,ws([sd+'Hand'])>.35,n=30,half=.012)
        X=lambda t:.021*np.exp(-((t+.03)/.17)**2)
        PW=two(sd+'Shoulder',sd+'Arm',-.28,.02);aw=one(sd+'Arm');fw=one(sd+'ForeArm')
        # pauldron: a domed main plate with a haute edge at the neck, a gardebrace over its front, three lames down the arm
        H0=dict(sym=True)
        S.plate(UA,lambda v:-.36+.07*np.abs(v)**2,lambda v:.20-.05*np.cos(v*np.pi/2)+.02*np.abs(v),0,lambda u:np.interp(u,[0,.5,1],[2.75,3.45,3.7]),lambda t,d:.0225+X(t)*np.maximum(0,np.cos(d))**.7+.012*ss(-.28,-.36,t),PW,NU=22,NV=40,roll='tbs',ridge=(.16,.0055,lambda t:ss(.2,.05,t)),rivets=[(.90,0,.0042),(.86,.55,.0036),(.86,-.55,.0036),(.10,0,.0045,'latten')],line=1)
        for k in range(3):a=.150+k*.082;S.plate(UA,a,lambda v,a=a:a+.112-.012*np.cos(v*np.pi/2),0,3.35-k*.28,.0195-k*.0016,aw,NU=7,NV=34,roll='t',rivets=[(.5,0,.0034),(.45,.88,.003),(.45,-.88,.003)])
        # rerebrace, couter with its lames and wing, vambrace, gauntlet
        SA.plate(UA,.34,.85,0,6.2832,.0115,aw,NU=16,NV=44,roll='tb',rivets=[(.25,.5,.0032),(.75,.5,.0032)],line=1)
        cp=lambda t,d:.0165*np.exp(-((t-.99)/.10)**2)*np.maximum(0,np.cos(d))**1.5
        EW=two(sd+'Arm',sd+'ForeArm',.93,1.05)
        SA.plate(UA,.80,.905,np.pi*.92,4.6,.0165,aw,NU=6,NV=34,roll='b',rivets=[(.5,.9,.003),(.5,-.9,.003)])
        SA.plate(UA,lambda v:.86+.02*np.abs(v),lambda v:1.115-.02*np.abs(v),np.pi*.92,3.9,lambda t,d:.0215+cp(t,d),EW,NU=18,NV=38,roll='tbs',ridge=(.16,.006),rivets=[(.5,.93,.0045,'latten'),(.5,-.93,.0045,'latten')],line=1)
        SA.wing(a1+np.array([.0,.0,.0]),np.array([.0,-.25,1.]),np.array([1.,0,0]),UA.r(1.,np.arctan2(UA.e2@unit(np.array([0,-.25,1.])),UA.e1@unit(np.array([0,-.25,1.]))))+.030,.054,.044,.018,EW(np.array([.99]))[0])
        SA.plate(FA,.085,.175,np.pi*.95,4.6,.0150,fw,NU=6,NV=34,roll='t',rivets=[(.5,.9,.003),(.5,-.9,.003)])
        SA.plate(FA,.10,.90,0,6.2832,lambda t,d:.0098+.0035*ss(.25,.1,t),fw,NU=22,NV=44,roll='tb',ridge=(.10,.0022),rivets=[(.2,.5,.0032),(.8,.5,.0032),(.2,-.5,.0032),(.8,-.5,.0032)],line=1)
        for tb in(.27,.62):SA.strapq(FA,tb,tb+.05,np.pi*1.5,2.3,.0172,fw,1)
        SA.plate(FA,lambda v:.735+.05*np.cos(v*np.pi/2)*0,1.0,0,6.2832,lambda t,d:.0135+.0165*ss(.97,.735,t),fw,NU=12,NV=44,roll='b',rivets=[(.75,-.5,.003),(.75,.5,.003)],line=1)
        hw=one(sd+'Hand')
        for k in range(3):a=-.08+k*.26;SA.plate(HA,a,a+.34,0,2.35-k*.12,lambda t,d,k=k:.0100-k*.0012,hw,NU=6,NV=24,roll='t',ridge=(.2,.0022),rivets=[(.4,.86,.0026),(.4,-.86,.0026)])
        SA.plate(HA,.70,1.10,0,2.1,.0068,hw,NU=8,NV=30,roll='t',ridge=(.2,.003),rivets=[(.62,x,.0030,'latten') for x in(-.72,-.26,.26,.72)])
        # legs
        l0,l1,l2=J[sd+'UpLeg'],J[sd+'Leg'],J[sd+'Foot'];fwd=np.array([0,0,1.]);UL=Tube(V,l0,l1,fwd,-.25,1.2,(ws([sd+'UpLeg',sd+'Leg'])>.5),n=44,half=.026);LL=Tube(V,l1,l2,fwd,-.2,1.08,ws([sd+'Leg',sd+'UpLeg',sd+'Foot'])>.5,n=44,half=.026);uw=one(sd+'UpLeg');lw=one(sd+'Leg');o=np.arctan2(UL.e2[0],UL.e1[0]);os_=1 if UL.e2[0]>0 else -1
        TW=two('Hips',sd+'UpLeg',-.10,.16)
        S.plate(UL,.035,lambda v:.335+.075*np.cos(v*np.pi/2)**.8,.44*os_,lambda u:np.interp(u,[0,.7,1],[1.62,1.75,1.6]),lambda t,d:.0400+.0165*ss(.22,.04,t)+.006*ss(.4,1.,np.abs(d)),TW,NU=16,NV=30,roll='tbs',ridge=(.12,.0085),rivets=[(.10,-.55,.0042),(.10,.55,.0042)],line=1)
        for q in(-.5,.5):S.strapr(UL,-.055,.075,.44*os_+q,.017,.0590,TW)
        SL.plate(UL,lambda v:.17+.07*v*os_*-1*0+.04*(1-np.cos(v*np.pi/2)),.865,.12*os_,lambda u:np.interp(u,[0,1],[3.9,3.6]),.0115,uw,NU=22,NV=40,roll='tbs',ridge=(.12,.0085),rivets=[(.93,.8,.0032),(.93,-.8,.0032)],line=1)
        for tb in(.40,.66):SL.strapq(UL,tb,tb+.047,np.pi,2.7,.0085,uw,os_)
        KW=two(sd+'UpLeg',sd+'Leg',.94,1.05)
        SL.plate(UL,.815,.925,0,3.45,.0165,uw,NU=6,NV=34,roll='b',ridge=(.13,.005),rivets=[(.5,.9,.003),(.5,-.9,.003)])
        SL.plate(UL,lambda v:.875+.015*np.abs(v),lambda v:1.105-.015*np.abs(v),0,3.3,lambda t,d:.0215+.0185*np.exp(-((t-.985)/.075)**2)*np.maximum(0,np.cos(d))**1.5,KW,NU=18,NV=38,roll='tbs',ridge=(.13,.007),rivets=[(.5,.93,.0045,'latten'),(.5,-.93,.0045,'latten')],line=1)
        SL.wing(l1+np.array([0,0,.012]),np.array([1.,0,.1]),np.array([0,0,1.]),UL.r(1.,np.arctan2(UL.e2[0],UL.e1[0]))+.0245,.052,.046,.012,KW(np.array([.99]))[0])
        SL.plate(LL,.045,.140,0,3.45,.0165,lw,NU=6,NV=34,roll='t',ridge=(.13,.005),rivets=[(.5,.9,.003),(.5,-.9,.003)])
        SL.plate(LL,.085,.875,0,6.2832,lambda t,d:.0118+.010*np.maximum(0,-np.cos(d))*ss(.7,.1,t),lw,NU=26,NV=46,roll='tb',ridge=(.14,.0062,lambda t:ss(.9,.75,t)),rivets=[(.2,.5,.0032),(.7,.5,.0032),(.2,-.5,.0032),(.7,-.5,.0032)],line=1)
        for tb in(.25,.58):SL.strapq(LL,tb,tb+.045,np.pi*.5*os_,.9,.0145,lw,1)
        # sabaton: lames over the foot from the ankle to a pointed cap
        tb_=J[sd+'ToeBase'];fd=unit((tb_-l2)*[1,0,1]);tip=V[ws([sd+'Foot',sd+'ToeBase'])>.5];tz=tip[np.argmax(tip@fd)];fa=np.array([l2[0],0,l2[2]])+fd*0+np.array([0,l2[1]-.030,0]);fb=np.array([tz[0],tz[1]-.004,tz[2]]);fb=fa+(fb-fa);ft=Tube(V,fa,fb,np.array([0,1.,0]),-.30,1.02,ws([sd+'Foot',sd+'ToeBase'])>.45,n=40,half=.013,sm=(2.,2.4));FW=two(sd+'Foot',sd+'ToeBase',.52,.70)
        cf=lambda t,d:.0115
        for k in range(5):a=.17+k*.125;SL.plate(ft,a,a+.165,0,lambda u,k=k:np.full(np.shape(u),3.7+.05*k),lambda t,d,k=k:.0125-.0009*k,FW,NU=5,NV=34,roll='t',ridge=(.14,.0035),rivets=[(.4,.9,.0028),(.4,-.9,.0028)])
        SL.plate(ft,.775,1.10,0,3.95,lambda t,d:.0085-.085*np.clip((t-.93)/.17,0,1)**2.0*.55,FW,NU=14,NV=36,roll='',ridge=(.14,.0035),line=1)
    # ------------------------------------------------ helmets, rigid on the head
    hd=V[ws(['Head','HeadTop_End'])>.6];top=hd[:,1].max();ey=1.675+(top-1.787);bn=hd[(np.abs(hd[:,1]-(ey+.045))<.012)];rx=np.abs(bn[:,0]).max();z0,z1=bn[:,2].min(),bn[:,2].max();cz=(z0+z1)/2;rz=(z1-z0)/2;hW=one('Head');SK=Suit('K');SN=Suit('N')
    v=np.linspace(-1,1,53);th=v*np.pi;el=lambda ax,az:np.stack([np.sin(th)*ax,np.cos(th)*az],-1)
    def rows(pr,keel=lambda u:0,kw=.09,back=0):   # pr: (radius added to the head's own oval, or a factor of it; height; how far back) from the rim to the crown
        G=[]
        for i,(k,add,y,bk) in enumerate(pr):
            e=el(rx*k+add,rz*k+add);kk=keel(i/(len(pr)-1))*(np.exp(-(np.abs(th)/kw)**1.4)+np.exp(-((np.pi-np.abs(th))/kw)**1.4));e=e*(1+kk/np.maximum(np.linalg.norm(e,axis=1),1e-3))[:,None];G.append(np.stack([e[:,0],np.full(len(v),y)+kk*.9*(k<.7),cz-bk+e[:,1]],-1))
        G=np.array(G);o=G-np.array([0,G[:,:,1].mean()-.05,cz]);return G,o
    yr=ey+.044;H=top+.031-yr;pr=[(1,.024+.066*(1-q)**1.0,yr-.046*(1-q)**1.35-.0,0) for q in np.linspace(0,1,9)]+[(1,.0225,yr+.006,0)]+[(np.cos(a)**.82,.0225*np.cos(a)**.5,yr+.006+(H-.006)*np.sin(a)**1.02,0) for a in np.linspace(.09,np.pi/2-.02,17)]
    G,o=rows(pr,lambda u:.0055*ss(.38,.62,u));SK.plate(None,0,0,0,0,0,hW,roll='b',G=G,out=o,full=True,line=1,rivets=[(10.5/26,x,.0042,'latten') for x in np.arange(-.96,1,.155)])
    # the nasal helm: a skull raised to a low point in one piece, a riveted brow band with its nasal, two bands crossing over the crown
    yr=ey+.030;H=top+.052-yr;q=np.linspace(0,1,20);prof=lambda u,add:[((1-u_**1.75)**.72 if u_<1 else 0,(.021+add)*(1-u_**3)+.0005,yr+H*u_,.012*u_) for u_ in u]
    rimdrop=lambda G,k:G-np.array([0,1.,0])*(.034*np.clip(-np.cos(th),0,1)**1.5)[None,:,None]*np.clip(1-np.arange(len(G))/k,0,1)[:,None,None]
    G,o=rows(prof(q*.992,0),lambda u:.003*ss(0,.3,u),.10);SN.plate(None,0,0,0,0,0,hW,roll='b',G=rimdrop(G,9),out=o,full=True)
    G,o=rows([(1,.0238,yr-.002+.028*u_,0) for u_ in np.linspace(0,1,5)]);SN.plate(None,0,0,0,0,0,hW,roll='bt',G=rimdrop(G,99),out=o,full=True,line=0,rivets=[(.5,x,.0040,'latten') for x in np.arange(-.93,1,.116)])
    for a0 in(0,np.pi/2):   # the crossing bands
        u_=np.linspace(-1,1,33);uu=np.abs(u_);k=np.clip(1-uu*0,0,1);w_=np.linspace(-.011,.011,4);G=[]
        for z_ in w_:
            rr=[];
            for x_ in u_:
                h_=(1-abs(x_))*.985+.10*abs(x_);kf=(1-h_**1.75)**.72;sg=np.sign(x_) or 1;ax_,az_=rx*kf+.0232*(1-h_**3),rz*kf+.0232*(1-h_**3);d_=np.array([np.sin(a0)*ax_*sg,0,np.cos(a0)*az_*sg]);sd_=np.array([np.cos(a0),0,-np.sin(a0)]);rr.append(np.array([0,yr+H*h_+.0012,cz-.012*h_])+d_+sd_*z_)
            G.append(rr)
        G=np.array(G);SN.plate(None,0,0,0,0,0,hW,roll='',G=G,out=G-np.array([0,yr+.02,cz]),rivets=[(.5,x,.0032) for x in(-.85,-.6,-.35,.35,.6,.85)])
    zf=cz+rz+.0255;yy_=np.linspace(yr+.024,yr-.074,13);w_=np.linspace(-1,1,7);G=np.array([[np.array([x_*np.interp(q_,[0,.25,.8,1],[.017,.0105,.0120,.0095]),y0_,zf+.010*np.clip((q_-.3)/.5,0,1)-.004*x_*x_+.0022*(1-abs(x_))]) for x_ in w_] for q_,y0_ in zip(np.linspace(0,1,13),yy_)]);SN.plate(None,0,0,0,0,0,hW,roll='bts',G=G,out=np.broadcast_to(np.array([0,0,1.]),G.shape),rivets=[(.10,-.45,.0034),(.10,.45,.0034)])
    S.extra={'kettle':SK,'nasal':SN}
    return S,SA,SL,J,nm,V
def strapq(s,T,t0,t1,thc,span,clr,W,dir):   # a strap round the limb with a buckle at its middle and the end tucked past it
    G,n=s.plate(T,t0,t1,thc,span,clr,W,NU=2,NV=18,roll='',kind='strap');s.buckle(G[1,9],n[1,9],(G[1,10]-G[1,8])*dir,W(np.array([(t0+t1)/2]))[0],min(.013,(t1-t0)*T.L*.55))
def strapr(s,T,t0,t1,th,w,clr,W):s.plate(T,t0,t1,th,w*2/.10,clr,W,NU=5,NV=4,roll='',kind='strap')
def wing(s,c,ax,al,dist,rx,ry,dome,w):   # a shell-shaped wing at the side of an elbow or knee, puckered at its middle
    ax=unit(ax);al=unit(al-ax*(al@ax));bt=np.cross(ax,al);K=30;z=np.linspace(0,2*np.pi,K+1);ring=[.06,.25,.45,.65,.85,1.];X=[]
    for q in ring:
        sc=1+.10*np.cos(2*z)-.16*q*np.exp(-((z-np.pi)/.55)**2);X.append(c+ax*(dist+dome*(1-q**2)*.55-.006*q**3)[...,None]*1.+al*(rx*q*sc*np.cos(z))[:,None]+bt*(ry*q*sc*np.sin(z))[:,None]+ax[None]*(.0035*q*np.cos(z*6))[:,None])
    X=np.array(X);W=np.broadcast_to(w,X.shape[:2]+w.shape);R=s.rect(rx*2.4,ry*2.4,'steel',dict(roll='',full=True,line=0,disc=True));uv=np.stack([rx*1.2+rx*np.array(ring)[:,None]*np.cos(z),ry*1.2+ry*np.array(ring)[:,None]*np.sin(z)],-1);n=s.grid(X,W,R_uv(R,uv),ref=np.broadcast_to(ax,X.shape))
    p=X[-1];o=unit(X[-1]-X[-2]);nn=n[-1];Lr=s.rect(.30,.016,'edge');pr=np.array(ROLL);E=p[None]+o[None]*pr[:,0,None,None]+nn[None]*pr[:,1,None,None];s.grid(E,np.broadcast_to(w,E.shape[:2]+w.shape),R_uv(Lr,np.stack(np.broadcast_arrays(np.linspace(.002,.29,K+1)[None],np.linspace(.001,.013,len(pr))[:,None]),-1)),ref=E-(p-o*.001+nn*.0028)[None])
    s.rivet(X[0].mean(0)+ax*.0004,ax,w,.0062,'latten')
Suit.strapq=strapq;Suit.strapr=strapr;Suit.wing=wing
def finish(s,J,nm,V,mirror_from=None,h=None):
    P=np.concatenate(s.V);N=np.concatenate(s.N);U=np.concatenate(s.U);W=np.concatenate(s.W);F=np.concatenate(s.F);lab=np.concatenate([np.full(len(v),i) for i,v in enumerate(s.V)])
    side=W[:,[i for i,n in enumerate(nm) if n.startswith('Left')]].sum(1)>1e-6;fm=side[F].all(1);mir=np.array([nm.index(n.replace('Left','Right')) if n.startswith('Left') else i for i,n in enumerate(nm)])
    id_=np.where(side)[0];re=np.full(len(P),-1);re[id_]=np.arange(len(id_))+len(P);Wm=np.zeros((len(id_),W.shape[1]))
    for i in range(W.shape[1]):Wm[:,mir[i]]+=W[id_,i]
    P2=np.concatenate([P,P[id_]*[-1,1,1]]);N2=np.concatenate([N,N[id_]*[-1,1,1]]);U2=np.concatenate([U,U[id_]]);W2=np.concatenate([W,Wm]);F2=np.concatenate([F,re[F[fm]][:,::-1]]);return P2,N2,U2,W2,F2,len(F)
if __name__=='__main__':
    suit('A',0);pack();SHARE.clear();res={}
    for bi,b in enumerate('ABCD'):
        for x in ATL.values():x['info'].pop('riv',None)
        SHARE.clear();S,SA,SL,J,nm,V=suit(b,bi)
        for id_,s in(('body',S),('arms',SA),('legs',SL),('kettle',S.extra['kettle']),('nasal',S.extra['nasal'])):
            P,N,U,W,F,nl=finish(s,J,nm,V);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1);H,A=res.setdefault(id_,({'id':'harness_'+id_,'kind':'cloth','builds':{},'perBuild':True,'tex':{},'layout':{}},{}));H['builds'][b]=len(P)
            for k,v in dict(pos=P.astype('f4'),nor=np.round(N*127).astype('i1'),si=o.astype('u1'),sw=w.astype('u1'),uv=U.astype('f4'),index=F.astype('u4' if len(P)>65535 else 'u2'),cov=np.zeros(1,'u2')).items():A[b+k]=v;H['layout'][b+k]=None
            if b=='A':np.savez(f'{OUT}/geo_{id_}.npz',P=P,N=N,U=U,F=F,nl=nl);print(id_,len(P),'verts',len(F),'tris')
    for id_,(H,A) in res.items():write(f'{OUT}/harness_{id_}.bin',H,A)
    json.dump({'ppm':PPM[0],'sz':SZ,'rects':list(ATL.values())},open(f'{OUT}/atlas.json','w'),default=lambda x:x.item() if hasattr(x,'item') else str(x))
