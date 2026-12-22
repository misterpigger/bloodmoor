"""(Build 331) a proper neck for the draped garments. The simulation left every garment with a wide scoop and a ragged, horned edge; shirts gaped to the
breastbone and tore over the shoulder. The cloth round the neck is cut away along a smooth line (triangles are clipped, not dropped) and a new piece is laid from
there up to the base of the neck, close over the body: a round neck with a short slit in front for shirt and cote, a low standing collar for doublet and
aketon, each with a rolled edge. Cloth the skin came through is lifted clear on the way.
   BODY=dir with body0..3.json  python3 yoke.py SRC DST [ids]"""
import sys,os,json,numpy as np,collections
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,gaussian_filter1d
from parts import read,write
from body import load
SRC,DST=sys.argv[1:3];IDS=sys.argv[3:] or ['shirt','cote','doublet','aketon'];BD=os.environ.get('BODY','.')
#        offset, slit length, slit half width at the top, collar height, edge radius
SP={'shirt':(.0065,.085,.011,.000,.0021),'cote':(.0085,.060,.007,.000,.0028),'doublet':(.0095,.030,.009,.020,.0024),'aketon':(.0140,.030,.010,.024,.0040)}
if os.environ.get('PLAIN'):SP['aketon']=(.0120,.0,.0,.0,.0020)   # a closed round neck, no slit or collar: the base for mail and brigandine (over.py)
NT=112;NP=70;unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def cast(P,I,C,D):   # farthest hit along each direction
    T=P[I];a=T[:,0]-C;e1=T[:,1]-T[:,0];e2=T[:,2]-T[:,0];R=np.zeros(len(D));q=np.cross(-a,e1)
    for i in range(0,len(D),256):
        d=D[i:i+256];h=np.cross(d[:,None],e2[None]);det=(h*e1[None]).sum(-1);inv=np.where(np.abs(det)>1e-12,1/np.where(np.abs(det)>1e-12,det,1),0)
        u=-(h*a[None]).sum(-1)*inv;v=(d@q.T)*inv;t=(e2*q).sum(-1)[None]*inv;ok=(inv!=0)&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(t>0);R[i:i+256]=np.where(ok,t,0).max(1)
    return R
def ang(X,C):d=X-C;return np.arctan2(d[:,0],d[:,2]),np.arctan2(np.hypot(d[:,0],d[:,2]),d[:,1])
def tang_interp(t,tt,v):return np.interp(t,tt,v,period=2*np.pi)
for gid in IDS:
    off,slit,gmax,col,er=SP[gid];H,A=read(f'{SRC}/{gid}.bin')
    for bi,b in enumerate('ABCD'):
        J=json.load(open(f'{BD}/body{bi}.json'))['J'];B=load(b);BP,BI=B['P'],B['I'];BN=unit(B['N']);ny=J['Neck'][1];C=np.array([0,ny-.20,J['LeftArm'][2]+.012])
        up=(BP[BI].mean(1)[:,1]>1.15)&(BP[BI].mean(1)[:,1]<ny+.10)&(np.abs(BP[BI].mean(1)[:,0])<.32)
        th=-np.pi+2*np.pi*np.arange(NT)/NT;ph=np.linspace(.12,1.75,NP);TT,PP=np.meshgrid(th,ph,indexing='ij');D=np.stack([np.sin(PP)*np.sin(TT),np.cos(PP),np.sin(PP)*np.cos(TT)],-1)
        R=cast(BP,BI[up],C,D.reshape(-1,3)).reshape(NT,NP);R=np.where(R<=0,np.nan,R)
        for i in range(NT):
            r=R[i];g=~np.isnan(r);R[i]=np.interp(ph,ph[g],r[g])
        RS=gaussian_filter(R,(1.6,1.4),mode=('wrap','nearest'));RS=np.maximum(gaussian_filter(np.maximum(RS,R),(1.2,1.0),mode=('wrap','nearest')),R)
        surf=lambda t,p,X=None:_bil(RS if X is None else X,t,p)
        def _bil(X,t,p):
            a=(np.asarray(t)+np.pi)/(2*np.pi)*NT;i=np.floor(a).astype(int);f=a-i;q=np.clip((np.asarray(p)-ph[0])/(ph[1]-ph[0]),0,NP-1.001);k=q.astype(int);g=q-k
            return (X[i%NT,k]*(1-f)+X[(i+1)%NT,k]*f)*(1-g)+(X[i%NT,k+1]*(1-f)+X[(i+1)%NT,k+1]*f)*g
        # the neck's base: a plane low in front, higher at the nape
        Y=C[1]+RS*np.cos(PP);Z=C[2]+RS*np.sin(PP)*np.cos(TT);pl=ny-.046-.50*(Z-C[2]);ring=np.zeros(NT)
        for i in range(NT):
            s=Y[i]-pl[i];k=np.where((s[:-1]>0)&(s[1:]<=0))[0];k=k[0] if len(k) else 5;ring[i]=ph[k]+(ph[k+1]-ph[k])*s[k]/(s[k]-s[k+1]+1e-9)
        ring=gaussian_filter1d(ring,2.0,mode='wrap')
        P=A[b+'pos'].astype(np.float64);F=A[b+'index'].astype(int);N=A[b+'nor'].astype(np.float64);UV=A[b+'uv'].astype(np.float64);SI=A[b+'si'];SW=A[b+'sw'];LO=A[b+'loose'].astype(np.float64)
        # lift cloth the skin comes through
        bt=cKDTree(BP);m=np.where((P[:,1]>1.02)&(np.abs(P[:,0])<.55))[0];d,j=bt.query(P[m],k=6);w=1/(d+1e-3)**2;w/=w.sum(1,keepdims=True);n=unit((BN[j]*w[...,None]).sum(1));h=((P[m][:,None]-BP[j])*n[:,None]).sum(-1);h=(h*w).sum(1);need=np.maximum(0,.0085-h)*(h>-.03);P[m]+=n*need[:,None]
        _,inv=np.unique(np.round(A[b+'pos']*20000).astype(int),axis=0,return_inverse=True);inv=inv.ravel();FW=inv[F];cn=collections.Counter(map(tuple,np.sort(np.concatenate([FW[:,[0,1]],FW[:,[1,2]],FW[:,[2,0]]]),1)));eb=np.array([e for e,k in cn.items() if k==1 and e[0]!=e[1]]).ravel();edge=np.isin(inv,eb)
        # the loose tubes of the old hem round the neck go; the main cloth is the largest piece
        nw=inv.max()+1;lab=np.arange(nw);E=np.concatenate([FW[:,[0,1]],FW[:,[1,2]]])
        while True:
            mm=np.minimum(lab[E[:,0]],lab[E[:,1]]);l2=lab.copy();np.minimum.at(l2,E[:,0],mm);np.minimum.at(l2,E[:,1],mm);l2=l2[l2]
            if (l2==lab).all():break
            lab=l2
        main=(lab==np.bincount(lab).argmax())[inv];t,p=ang(P,C);near=(np.abs(P[:,0])<.27)&(P[:,1]>1.24)&(p<1.72);old=~main&near
        e=edge&main&near&(p<tang_interp(t,th,ring)+.85);cut=np.zeros(NT)
        for i in range(NT):
            dt=np.abs((t[e]-th[i]+np.pi)%(2*np.pi)-np.pi);k=dt<.16;cut[i]=max(p[e][k].max() if k.any() else 0,ring[i]+.20)
        cut=np.minimum(gaussian_filter1d(cut,2.5,mode='wrap')+.075,1.62);cut=np.maximum(cut,ring+.18)
        f=np.where(near,p-tang_interp(t,th,cut),1.);f[old]=-1
        keep=f>0;NEW={'P':list(P),'N':list(N),'UV':list(UV),'LO':list(LO),'SI':list(SI),'SW':list(SW)};ek={};nf=[];loop=[]
        def mid(a,c):
            k=(min(a,c),max(a,c))
            if k not in ek:
                s=f[a]/(f[a]-f[c]);ek[k]=len(NEW['P'])
                for q,X in (('P',P),('N',N),('UV',UV),('LO',LO)):NEW[q].append(X[a]+(X[c]-X[a])*s)
                z=a if s<.5 else c;NEW['SI'].append(SI[z]);NEW['SW'].append(SW[z]);loop.append(ek[k])
            return ek[k]
        for tri in F:
            if old[tri].any():continue
            s=keep[tri]
            if s.all():nf.append(tri)
            elif s.any():
                o=[];v=list(tri)
                for i in range(3):
                    a,c=v[i],v[(i+1)%3]
                    if keep[a]:o.append(a)
                    if keep[a]!=keep[c]:o.append(mid(a,c))
                for i in range(1,len(o)-1):nf.append([o[0],o[i],o[i+1]])
        LP=np.array([NEW['P'][k] for k in loop]);LN=unit(np.array([NEW['N'][k] for k in loop]));lt,lp=ang(LP,C);lr=np.linalg.norm(LP-C,axis=1)
        def at_loop(t,V):
            dt=np.abs((t[:,None]-lt+np.pi)%(2*np.pi)-np.pi);w=np.exp(-.5*(dt/.022)**2)+1e-9;return (w@V)/w.sum(1)[:,None] if V.ndim>1 else (w@V)/w.sum(1)
        # columns: the front (th 0) is where the slit opens, so the seam of the grid is there
        ct=2*np.pi*np.arange(NT+1)/NT;ct[0]+=1e-4;ct[-1]-=1e-4;ct=np.where(ct>np.pi,ct-2*np.pi,ct);rg=tang_interp(ct,th,ring);cu=tang_interp(ct,th,cut);r0=at_loop(ct,lr);b0=surf(ct,cu)
        rows=[-.05]+list(np.linspace(0,1,15));KR=len(rows);G=np.zeros((KR,NT+1,3));PH=np.zeros((KR,NT+1))
        for i,s in enumerate(rows):
            p_=cu+(rg-cu)*s;k=np.clip(s/.55,0,1);k=k*k*(3-2*k);r=surf(ct,p_)+(r0-b0)*(1-k)+off*k-(.0025 if i==0 else 0);r=np.maximum(r,surf(ct,p_)+.005);PH[i]=p_;q_=gaussian_filter1d(r[:-1],2.2,mode='wrap');r=np.append(q_,q_[0])
            G[i]=C+np.stack([np.sin(p_)*np.sin(ct),np.cos(p_),np.sin(p_)*np.cos(ct)],1)*r[:,None]
        for v,t_ in zip(loop,lt):   # the cut edge of the old cloth is set exactly on the new piece
            k=((t_)%(2*np.pi))/(2*np.pi)*NT;i=int(k);k-=i;NEW['P'][v]=G[1][i]*(1-k)+G[1][i+1]*k
        if col>0:   # the standing collar follows the neck up
            ex=[];
            for s in (.25,.5,.75,1.):
                y=G[-1][:,1]+col*s;X=G[-1].copy();hr=unit(G[-1]*[1,0,1]-np.array([0,0,C[2]-.012]));X=X+np.array([0,1.,0])*(col*s);d,j=bt.query(X,k=5);w=1/(d+1e-3)**2;w/=w.sum(1,keepdims=True);n=unit((BN[j]*w[...,None]).sum(1));h=(((X[:,None]-BP[j])*n[:,None]).sum(-1)*w).sum(1);X+=n*np.clip(off*.9+.002-h,-.012,.03)[:,None];ex.append(X)
            ex=[np.stack([gaussian_filter1d(X[:,k],1.5,mode='nearest') for k in range(3)],1) for X in ex];G=np.concatenate([G,ex]);KR=len(G)
        L=np.zeros((KR,NT+1));L[1:]=np.cumsum(np.linalg.norm(np.diff(G,axis=0),axis=2),axis=0);dtop=L[-1][None]-L   # distance below the top edge
        g=gmax*np.clip(1-dtop[:,0]/(slit+col+1e-6),0,1)**.8;at=np.abs(ct)
        for i in range(KR):G[i][:,0]+=np.where(np.arange(NT+1)<NT/2,1,-1)*g[i]*np.exp(-(at/.34)**2)
        G[:,0,0]=np.maximum(G[:,0,0],0);G[:,-1,0]=np.minimum(G[:,-1,0],0)
        # normals from the grid, eased into the cloth's own at the seam
        dv=np.gradient(G,axis=0);du=np.gradient(G,axis=1);nn=unit(np.cross(du,dv));nn*=np.sign((nn*(G-C)).sum(-1).mean());se=np.clip(1-L/.03,0,1)[...,None];ln=unit(at_loop(ct,LN));ln*=np.sign((ln*(LP.mean(0)*0+G[1]-C)).sum(-1,keepdims=True));nn=unit(nn*(1-se)+ln[None]*se)
        # weights from the skin below, evened out over a few centimetres
        X=G.reshape(-1,3);d,j=bt.query(X,k=24);w=np.exp(-.5*(d/.022)**2)+1e-6;nj=int(B['J'].max())+1;W=np.zeros((len(X),nj))
        for k in range(24):
            for q in range(4):np.add.at(W,(np.arange(len(X)),B['J'][j[:,k],q]),w[:,k]*B['W'][j[:,k],q])
        lw=np.zeros((len(loop),nj))
        for k,v in enumerate(loop):
            for q in range(4):lw[k,NEW['SI'][v][q]]+=NEW['SW'][v][q]/255
        W/=W.sum(1,keepdims=True);W=W.reshape(KR,NT+1,nj);LW=at_loop(ct,lw);s2=np.clip(1-L/.045,0,1)[...,None];W=(W*(1-s2)+LW[None]*s2);W[:,0]=W[:,-1]=(W[:,0]+W[:,-1])/2
        lo=None;dens=np.median(np.linalg.norm(UV[F[:,1]]-UV[F[:,0]],axis=1)/(np.linalg.norm(P[F[:,1]]-P[F[:,0]],axis=1)+1e-9))
        U=np.zeros((KR,NT+1));U[:,1:]=np.cumsum(np.linalg.norm(np.diff(G,axis=1),axis=2),axis=1);U=U*0+np.linspace(0,1,NT+1)[None]*U[len(rows)//2,-1];uv=np.stack([U,L],-1)*dens
        def add(X,n,uv,W):
            b_=len(NEW['P']);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1)
            NEW['P']+=list(X);NEW['N']+=list(n*127);NEW['UV']+=list(uv);NEW['LO']+=[0.]*len(X);NEW['SI']+=list(o.astype(np.uint8));NEW['SW']+=list(w.astype(np.uint8));return b_
        wind=np.sign((np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])*N[F].mean(1)).sum(1).mean())
        b0_=add(X,nn.reshape(-1,3),uv.reshape(-1,2),W.reshape(-1,nj))
        def quadgrid(b_,R_,C_,refn):
            q=[]
            for i in range(R_-1):
                for k in range(C_-1):a=b_+i*C_+k;q+=[[a,a+1,a+C_+1],[a,a+C_+1,a+C_]]
            q=np.array(q);PP_=np.array(NEW['P']);s=np.sign((np.cross(PP_[q[:,1]]-PP_[q[:,0]],PP_[q[:,2]]-PP_[q[:,0]])*refn(q)).sum(1).mean());return q if s==wind else q[:,::-1]
        nf+=list(quadgrid(b0_,KR,NT+1,lambda q:np.array(NEW['N'])[q].mean(1)))
        # the rolled edge: up one side of the slit, round the neck, down the other
        i0=max(1,int(np.argmax(g>1e-5)));path=[(i,0) for i in range(i0,KR)]+[(KR-1,k) for k in range(1,NT)]+[(i,NT) for i in range(KR-1,i0-1,-1)]
        pp=np.array([G[a] for a in path]);pn=np.array([nn[a] for a in path]);pw=np.array([W[a] for a in path]);tg=unit(np.gradient(pp,axis=0));sd=unit(np.cross(tg,pn));K=7;X=[];n=[]
        for z in range(K+1):
            a=2*np.pi*z/K;v=pn*np.cos(a)+sd*np.sin(a);X.append(pp+pn*er*.35+v*er);n.append(v)
        X=np.array(X);n=np.array(n);ln_=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pp,axis=0),axis=1))]);uu=np.stack([np.broadcast_to(ln_,X.shape[:2]),np.broadcast_to(np.arange(K+1)[:,None]*er*.9,X.shape[:2])],-1)*dens
        b1=add(X.reshape(-1,3),n.reshape(-1,3),uu.reshape(-1,2),np.broadcast_to(pw,(K+1,)+pw.shape).reshape(-1,nj));nf+=list(quadgrid(b1,K+1,len(path),lambda q:np.array(NEW['N'])[q].mean(1)))
        # drop the vertices nothing uses any more
        nf=np.array(nf);us=np.unique(nf);re=np.full(len(NEW['P']),-1);re[us]=np.arange(len(us));nf=re[nf]
        bt_,bp_=ang(BP,C);cv=np.where((BP[:,1]>1.22)&(np.abs(BP[:,0])<.27)&(bp_>tang_interp(bt_,th,ring)+.10)&(bp_<tang_interp(bt_,th,cut)+.05)&~((np.abs(BP[:,0])<.04)&(BP[:,2]>C[2]+.02)&(bp_<tang_interp(bt_,th,ring)+.65))&(BN[:,1]*(BP[:,1]-C[1])+BN[:,0]*BP[:,0]+BN[:,2]*(BP[:,2]-C[2])>0))[0]
        cov=np.unique(np.concatenate([A[b+'cov'],cv])).astype(np.uint16) if b+'cov' in A else None
        A[b+'pos']=np.array(NEW['P'])[us].astype(np.float32);A[b+'nor']=np.round(np.clip(np.array(NEW['N'])[us],-127,127)).astype(np.int8);A[b+'uv']=np.array(NEW['UV'])[us].astype(np.float32);A[b+'loose']=np.array(NEW['LO'])[us].astype(np.float32)
        A[b+'si']=np.array(NEW['SI'])[us].astype(np.uint8);A[b+'sw']=np.array(NEW['SW'])[us].astype(np.uint8);A[b+'index']=nf.astype(np.uint16);assert len(us)<65535
        if cov is not None:A[b+'cov']=cov
        H['builds'][b]=len(us);print(gid,b,len(us),'verts','lifted',int((need>0).sum()),'ring phi %.2f-%.2f cut %.2f-%.2f'%(ring.min(),ring.max(),cut.min(),cut.max()),flush=True)
    write(f'{DST}/{gid}.bin',H,A)
