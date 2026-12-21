"""(Build 330) sleeves and hems. The garments were draped in the T-pose, so their sleeves hang up to 13 cm below the arm; with the arms down that sag
stood out round the forearm as a trumpet, and the cuff stopped short of the wrist at a slant. This refits each sleeve round the arm it covers (the skin's own
girth plus an ease per garment, full between elbow and wrist, close at the cuff), carries the cuff to the wrist, and levels the hem.
  python3 cuffs.py BODYDIR SRC DST     BODYDIR has body0..3.json ({J:joints,p:flat positions}) for builds A-D; run on parts not yet refitted."""
import struct,json,sys,numpy as np,collections
BD,SRC,DST=sys.argv[1:4]
# ease over the skin (m) at x = .30, elbow, mid forearm, just before the cuff, cuff ; how much of the simulation's own folds to keep
EASE={'shirt':([.30,.46,.60,.69,.724],[.012,.017,.025,.021,.007],.55),'doublet':([.30,.46,.60,.69,.724],[.009,.010,.009,.008,.006],.45),
      'cote':([.30,.46,.60,.69,.724],[.012,.015,.017,.012,.007],.5),'aketon':([.30,.46,.60,.69,.724],[.017,.019,.018,.015,.012],.45)}
BELTY={'shirt':.970,'cote':.985,'doublet':.945};NB=96;TB=np.linspace(-np.pi,np.pi,NB,endpoint=False);BR={}
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def kr(qx,qt,X,T,V,sx,st):   # kernel regression over (x, angle)
    out=np.empty(len(qx))
    for i in range(0,len(qx),512):
        dx=(qx[i:i+512,None]-X)/sx;dt=(qt[i:i+512,None]-T+np.pi)%(2*np.pi)-np.pi;w=np.exp(-.5*(dx*dx+(dt/st)**2))+1e-12;out[i:i+512]=(w*V).sum(1)/w.sum(1)
    return out
def bnd(f,inv):
    c=collections.Counter()
    for t in inv[f]:
        for i in range(3):
            a,e=int(t[i]),int(t[(i+1)%3])
            if a!=e:c[(min(a,e),max(a,e))]+=1
    s=set()
    for (a,e),k in c.items():
        if k==1:s|={a,e}
    return np.isin(inv,list(s))
for gid,(ex,ev,keep) in EASE.items():
    raw=bytearray(open(f'{SRC}/{gid}.bin','rb').read());L=struct.unpack('<I',raw[4:8])[0];H=json.loads(raw[8:8+L]);base=8+L
    def arr(k):
        o,t,s=H['layout'][k];return np.frombuffer(raw,t,int(np.prod(s)),base+o).reshape(s)
    for bi,b in enumerate('ABCD'):
        B=json.load(open(f'{BD}/body{bi}.json'));S=np.array(B['p']).reshape(-1,3);J=B['J'];P=arr(b+'pos').astype(float).copy();F=arr(b+'index').astype(int)
        _,inv=np.unique(np.round(P*20000).astype(int),axis=0,return_inverse=True);inv=inv.ravel();edge=bnd(F,inv);P0=P.copy();hx=J['LeftHand'][0];kx=hx/.728
        for sd in (1,-1):
            q=P*[sd,1,1];s=S*[sd,1,1];ay,az=J['LeftArm'][1],J['LeftArm'][2]
            sk=(s[:,0]>.24)&(s[:,0]<hx+.02)&(s[:,1]>ay-.12);s=s[sk]
            cx=np.linspace(.24,hx+.01,30);cc=np.array([[ (s[np.abs(s[:,0]-x)<.02][:,k].max()+s[np.abs(s[:,0]-x)<.02][:,k].min())/2 for k in (1,2)] for x in cx])
            cen=lambda x:np.stack([np.interp(x,cx,cc[:,0]),np.interp(x,cx,cc[:,1])],1)
            c=cen(s[:,0]);sr=np.hypot(s[:,1]-c[:,0],s[:,2]-c[:,1]);st=np.arctan2(s[:,2]-c[:,1],s[:,1]-c[:,0])
            m=np.where((q[:,0]>.2)&(q[:,1]>1.1))[0];g=q[m]
            gx=np.linspace(.2,.74,28);gc=[]                       # the ring's own middle, sagging below the arm
            for x in gx:
                r=g[np.abs(g[:,0]-x)<.025]
                gc.append([(r[:,1].max()+r[:,1].min())/2,(r[:,2].max()+r[:,2].min())/2] if len(r)>8 else gc[-1])
            gc=np.array(gc);t0=np.stack([np.interp(g[:,0],gx,gc[:,0]),np.interp(g[:,0],gx,gc[:,1])],1)
            th=np.arctan2(g[:,2]-t0[:,1],g[:,1]-t0[:,0]);r=np.hypot(g[:,1]-t0[:,0],g[:,2]-t0[:,1])
            e=edge[m]&(g[:,0]>.6);xm=kr(np.zeros(len(g)),th,np.zeros(e.sum()),th[e],g[e,0],1,.22)
            xE=hx-.004;x0=.36;u=np.clip((g[:,0]-x0)/np.maximum(xm-x0,.05),0,1.02);nx=np.where(g[:,0]>x0,x0+u*(xE-x0),g[:,0])
            rs=kr(g[:,0],th,g[:,0],th,r,.022,.4);dev=np.clip((r-rs)*keep,-.007,.010)
            skin=kr(nx,th,s[:,0],st,sr,.012,.35);ease=np.interp(nx/kx,ex,ev);nr=skin+ease+np.maximum(dev,-ease*.55)
            nc=cen(nx);tgt=np.stack([nx,nc[:,0]+nr*np.cos(th),nc[:,1]+nr*np.sin(th)],1)
            w=ss(.25,.35,g[:,0])[:,None];q2=q.copy();q2[m]=g*(1-w)+tgt*w;P=q2*[sd,1,1]
        # the hem: level, with only a slow rise and fall round the body
        low=P[:,1]<J['Hips'][1]-.05;hy=P[edge&low];zc=J['Hips'][2]
        if len(hy)>20:
            a=np.arctan2(hy[:,0],hy[:,2]-zc);y=hy[:,1];y0=np.percentile(y,2);k=y<y0+.075;a=a[k];y=y[k];A=lambda t:np.stack([np.ones_like(t),np.cos(t),np.sin(t),np.cos(2*t),np.sin(2*t)],1)
            co=np.linalg.lstsq(A(a),y,rcond=None)[0];co[1:]=np.clip(co[1:],-.012,.012);i=np.where(P[:,1]<y0+.2)[0];ta=np.arctan2(P[i,0],P[i,2]-zc)
            h=kr(np.zeros(len(i)),ta,np.zeros(len(a)),a,y,1,.05);hb=A(ta)@co;P[i,1]+=(hb-h)*(1-ss(.0,.14,P[i,1]-h))
        P[:]=np.stack([np.bincount(inv,P[:,k])/np.bincount(inv) for k in range(3)],1)[inv]
        # smooth the crumpled facets the simulation left (creases come from the shader's wrinkle map now), and even the horned collar
        nw=inv.max()+1;W=np.stack([np.bincount(inv,P[:,k])/np.bincount(inv) for k in range(3)],1);Fw=inv[F];E=np.unique(np.sort(np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]],Fw[:,[2,0]]]),1),axis=0);E=E[E[:,0]!=E[:,1]]
        deg=np.bincount(E.ravel(),minlength=nw).astype(float)+1e-9;be=np.zeros(nw,bool);be[inv[edge]]=True
        def lap(X):
            a=np.zeros_like(X);np.add.at(a,E[:,0],X[E[:,1]]);np.add.at(a,E[:,1],X[E[:,0]]);return a/deg[:,None]-X
        # the rolled hems are tubes of their own, not joined to the cloth: they go wherever the cloth under them goes
        lab=np.arange(nw)
        while True:
            m=np.minimum(lab[E[:,0]],lab[E[:,1]]);l2=lab.copy();np.minimum.at(l2,E[:,0],m);np.minimum.at(l2,E[:,1],m);l2=l2[l2]
            if (l2==lab).all():break
            lab=l2
        main=lab==np.bincount(lab).argmax();W0=np.stack([np.bincount(inv,P0[:,k])/np.bincount(inv) for k in range(3)],1)
        bm=np.zeros(nw,bool);cnt=collections.Counter(map(tuple,np.sort(np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]],Fw[:,[2,0]]]),1)));eb=np.array([e for e,k in cnt.items() if k==1 and e[0]!=e[1] and main[e[0]]]);bm[eb.ravel()]=True
        db=np.bincount(eb.ravel(),minlength=nw).astype(float)+1e-9
        def lapb(X):   # along the cut edge only
            a=np.zeros_like(X);np.add.at(a,eb[:,0],X[eb[:,1]]);np.add.at(a,eb[:,1],X[eb[:,0]]);return np.where((db>.5)[:,None],a/db[:,None]-X,0)
        sm=np.where(bm,0.,.6 if gid=='aketon' else 1.)
        for i in range(8):W+=lap(W)*(.5*sm)[:,None]+lapb(W)*.5;W+=lap(W)*(-.52*sm)[:,None]-lapb(W)*.5
        nk=ss(1.43,1.49,W[:,1])*ss(.18,.13,np.abs(W[:,0]))
        for i in range(16):W+=lap(W)*(.45*nk*~bm)[:,None]+lapb(W)*(.45*nk)[:,None]
        from scipy.spatial import cKDTree
        mi=np.where(main)[0];d,j=cKDTree(W0[mi]).query(W0[~main],k=3);w=1/(d+1e-4);w/=w.sum(1,keepdims=True);W[~main]=W0[~main]+((W[mi]-W0[mi])[j]*w[:,:,None]).sum(1)
        P[:]=W[inv]
        if gid in BELTY:                                         # cinched under its belt; the cloth bags a little over it and falls from under it
            by=BELTY[gid];zc=J['Hips'][2];T=np.arctan2(P[:,0],P[:,2]-zc);R=np.hypot(P[:,0],P[:,2]-zc);b0=np.abs(P[:,1]-by)<.03
            R0=kr(np.zeros(NB),TB,np.zeros(b0.sum()),T[b0],R[b0],1,.16)-.004;sb=S[(np.abs(S[:,1]-by)<.02)&(np.abs(S[:,0])<.3)];sR=np.hypot(sb[:,0],sb[:,2]-zc)
            R0=np.maximum(R0,kr(np.zeros(NB),TB,np.zeros(len(sb)),np.arctan2(sb[:,0],sb[:,2]-zc),sR,1,.1)+.007);rb=np.interp(T,TB,R0,period=2*np.pi)
            k=1-ss(.017,.05,np.abs(P[:,1]-by));nr=np.where(k>0,R*(1-k)+np.minimum(R,rb)*k,R);P[:,0]*=nr/R;P[:,2]=zc+(P[:,2]-zc)*nr/R
            BR[(gid,b)]=(R0,P.copy(),arr(b+'si').copy(),arr(b+'sw').copy(),arr(b+'loose').copy(),zc)
        n=np.zeros((inv.max()+1,3));fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
        for k in range(3):np.add.at(n,inv[F[:,k]],fn)
        N=n[inv];N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12;old=arr(b+'nor').astype(float);flip=np.sign((N*old).sum(1).mean());N*=flip
        for k,v in ((b+'pos',P.astype('f4')),(b+'nor',np.round(N*127).astype('i1'))):
            o,t,_=H['layout'][k];d=v.tobytes();raw[base+o:base+o+len(d)]=d
        d=np.linalg.norm(P-P0,axis=1);print(gid,b,'moved p50 %.1f p99 %.1f mm, cuff x %.3f, flip %d'%(np.median(d)*1e3,np.percentile(d,99)*1e3,np.abs(P[:,0]).max(),flip))
    open(f'{DST}/{gid}.bin','wb').write(raw)

# belts: a strap with thickness and rolled edges, an iron buckle with its pin, a keeper, and the strap's end hanging over the cloth. uv.x over 50 marks iron.
from scipy.spatial import cKDTree
def quad(P,F,U,a,b,c,d,ua):
    i=len(P);P+=[a,b,c,d];U+=ua;F+=[[i,i+1,i+2],[i,i+2,i+3]]
for gid,by in BELTY.items():
    lay={};blob=b'';cnt={}
    for b in 'ABCD':
        R0,C,si,sw,lo,zc=BR[(gid,b)];P=[];F=[];U=[];hw=.0185;Tc=np.arctan2(C[:,0],C[:,2]-zc);Rc=np.hypot(C[:,0],C[:,2]-zc)
        at=lambda t,r,y:[r*np.sin(t),y,zc+r*np.cos(t)];tl=lambda t:by+.004*np.cos(t)
        prof=[(-hw,.0005),(-hw,.0035),(-hw+.0025,.005),(0,.0056),(hw-.0025,.005),(hw,.0035),(hw,.0005)]
        for k in range(NB):
            t0,t1=TB[k],TB[k]+2*np.pi/NB;r0,r1=R0[k],R0[(k+1)%NB]
            for (y0,d0),(y1,d1) in zip(prof,prof[1:]):
                quad(P,F,U,at(t0,r0+d0,tl(t0)+y0),at(t1,r1+d0,tl(t1)+y0),at(t1,r1+d1,tl(t1)+y1),at(t0,r0+d1,tl(t0)+y1),[[k*.12,y0*9],[k*.12+.12,y0*9],[k*.12+.12,y1*9],[k*.12,y1*9]])
        tb=.22;rb=np.interp(tb,TB,R0);o=np.array(at(tb,rb,tl(tb)));N=np.array([np.sin(tb),0,np.cos(tb)]);X=np.array([np.cos(tb),0,-np.sin(tb)]);Y=np.array([0,1.,0])
        def rod(a,c,r,iron=True,n=6):      # a round bar from a to c (x,y,out)
            a=o+X*a[0]+Y*a[1]+N*a[2];c=o+X*c[0]+Y*c[1]+N*c[2];d=(c-a)/np.linalg.norm(c-a);e=np.cross(d,N if abs(d@N)<.9 else Y);e/=np.linalg.norm(e);f=np.cross(d,e)
            for i in range(n):
                p,q=2*np.pi*i/n,2*np.pi*(i+1)/n;g=lambda z:r*(e*np.cos(z)+f*np.sin(z));quad(P,F,U,list(a+g(p)),list(a+g(q)),list(c+g(q)),list(c+g(p)),[[60 if iron else 0,0]]*4)
        fr=[(-.017,-.024),(.010,-.026),(.020,-.016),(.020,.016),(.010,.026),(-.017,.024)]
        for (x0,y0),(x1,y1) in zip(fr,fr[1:]+fr[:1]):rod((x0,y0,.0085),(x1,y1,.0085),.0028)
        rod((-.017,0,.011),(.022,0,.0115),.0018)                      # the pin
        # the end of the strap, tucked behind the belt past the buckle and hanging over the cloth, a little askew
        tt=tb+.17;H=np.linspace(.012,-(.15 if gid!='doublet' else .10),9);prev=None
        for j,h in enumerate(H):
            y=tl(tt)+h;m=(np.abs(C[:,1]-y)<.014)&(np.abs((Tc-tt+np.pi)%(2*np.pi)-np.pi)<.16);r=(Rc[m].max() if m.any() else rb)+.006
            r=max(r,np.interp(tt,TB,R0)+.008) if h>-.03 else r;w=.0135 if j<8 else .004;x=.012*(j/8)**2;cs=[]
            for sx_ in (-w,w):
                for dd in (0,.003):t=tt+(sx_+x)/r;cs.append(at(t,r+dd,y))
            if prev:
                v0,v1=j*.35,(j+1)*.35;quad(P,F,U,prev[1],prev[3],cs[3],cs[1],[[0,v0],[.24,v0],[.24,v1],[0,v1]]);quad(P,F,U,prev[0],prev[1],cs[1],cs[0],[[0,v0]]*4);quad(P,F,U,prev[3],prev[2],cs[2],cs[3],[[0,v0]]*4);quad(P,F,U,prev[2],prev[0],cs[0],cs[2],[[0,v0]]*4)
            prev=cs
        P=np.array(P,'f4');F=np.array(F);fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]);nn=np.zeros_like(P);_,iv=np.unique(np.round(P*20000),axis=0,return_inverse=True);iv=iv.ravel();acc=np.zeros((iv.max()+1,3))
        for k in range(3):np.add.at(acc,iv[F[:,k]],fn)
        nn=acc[iv];nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-12;out=(nn[:NB*24]*np.stack([P[:NB*24,0],0*P[:NB*24,0],P[:NB*24,2]-zc],1)).sum(1).mean()
        if out<0:nn=-nn;F=F[:,::-1]
        _,j=cKDTree(C).query(P);cnt[b]=len(P)
        for k,v in (('pos',P),('nor',np.round(nn*127).astype('i1')),('si',si[j].astype('u1')),('sw',sw[j].astype('u1')),('uv',np.array(U,'f4')),('index',F.astype('u2')),('loose',lo[j].astype('f4')*.6)):
            blob+=b'\0'*(-len(blob)%4);lay[b+k]=[len(blob),{'f4':'float32','i1':'int8','u1':'uint8','u2':'uint16'}[v.dtype.str[1:]],list(v.shape)];blob+=v.tobytes()
    hd=json.dumps({'id':'belt_'+gid,'kind':'belt','builds':cnt,'perBuild':True,'layout':lay,'tex':{}}).encode();hd+=b' '*(-len(hd)%4);open(f'{DST}/belt_{gid}.bin','wb').write(b'BMP1'+struct.pack('<I',len(hd))+hd+blob);print('belt',gid,cnt)
