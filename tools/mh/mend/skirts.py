"""(Build 331) the garments' skirts cut anew. What the simulation left below the belt was crumpled, zipped-up and jagged at the hem; here it is cut away just under
the belt and a skirt is hung from the cloth's own edge: straight down off the hips, flared, in soft folds that open toward a level hem with a rolled edge.
Skin weights and sway are carried over from the old skirt by place.      BODY=dir python3 skirts.py SRC DST [ids]"""
import sys,os,json,numpy as np
from scipy.spatial import ConvexHull
from scipy.ndimage import gaussian_filter1d
from parts import read,write
from body import load
SRC,DST=sys.argv[1:3];IDS=sys.argv[3:] or ['shirt','cote','doublet','aketon'];BD=os.environ.get('BODY','.');unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
#        cut y, hem y, rows, offset, flare at the hem, folds, depth at the hem, edge radius
SP={'shirt':(.932,.705,14,.0075,.014,14,.013,.0022),'cote':(.948,.405,30,.0095,.046,13,.031,.0030),'doublet':(.962,.842,9,.0065,.007,11,.0050,.0024),'aketon':(.915,.560,20,.0125,.017,9,.0100,.0042)}
NT=176;TH=2*np.pi*np.arange(NT+1)/NT
for gid in IDS:
    yc,yh,KR,off,flare,nf_,dep,er=SP[gid];H,A=read(f'{SRC}/{gid}.bin')
    for bi,b in enumerate('ABCD'):
        rng=np.random.default_rng(sum(map(ord,gid))+bi*0);zc=json.load(open(f'{BD}/body{bi}.json'))['J']['Hips'][2];B=load(b);BP=B['P']
        P=A[b+'pos'].astype(np.float64);F=A[b+'index'].astype(int);N=A[b+'nor'].astype(np.float64);UV=A[b+'uv'].astype(np.float64);SI=A[b+'si'];SW=A[b+'sw'];LO=A[b+'loose'].astype(np.float64);nj=int(B['J'].max())+1
        tor=np.abs(P[:,0])<.45;t=np.arctan2(P[:,0],P[:,2]-zc);R=np.hypot(P[:,0],P[:,2]-zc);f=np.where(tor,P[:,1]-yc,1.);keep=f>0
        N_={'P':list(P),'N':list(N),'UV':list(UV),'LO':list(LO),'SI':list(SI),'SW':list(SW)};ek={};loop=[];nf=[]
        def mid(a,c):
            k=(min(a,c),max(a,c))
            if k not in ek:
                s=f[a]/(f[a]-f[c]);ek[k]=len(N_['P'])
                for q,X in(('P',P),('N',N),('UV',UV),('LO',LO)):N_[q].append(X[a]+(X[c]-X[a])*s)
                z=a if s<.5 else c;N_['SI'].append(SI[z]);N_['SW'].append(SW[z]);loop.append(ek[k])
            return ek[k]
        for tri in F:
            s=keep[tri]
            if s.all():nf.append(tri)
            elif s.any():
                o=[];v=list(tri)
                for i in range(3):
                    a,c=v[i],v[(i+1)%3]
                    if keep[a]:o.append(a)
                    if keep[a]!=keep[c]:o.append(mid(a,c))
                for i in range(1,len(o)-1):nf.append([o[0],o[i],o[i+1]])
        L=np.array([N_['P'][k] for k in loop]);lt=np.arctan2(L[:,0],L[:,2]-zc);lr=np.hypot(L[:,0],L[:,2]-zc)
        def kt(tt,T,V,s,extra=None):
            dt=(tt[:,None]-T+np.pi)%(2*np.pi)-np.pi;w=np.exp(-.5*(dt/s)**2)+1e-10
            if extra is not None:w=w*extra
            return (w@V)/(w.sum(1)[:,None] if V.ndim>1 else w.sum(1))
        r0=gaussian_filter1d(kt(TH[:-1],lt,lr,.05),2,mode='wrap')
        ys=np.linspace(yc,yh,KR);base=[];
        for y in ys:   # both thighs (and what of the hips is there) under one taut line
            q=BP[(np.abs(BP[:,1]-max(y,.58))<.016)&(np.abs(BP[:,0])<.30)][:,[0,2]];h=q[ConvexHull(q).vertices]-np.array([0,zc]);D=np.stack([np.sin(TH[:-1]),np.cos(TH[:-1])],1);nx=np.roll(h,-1,0)-h;nn=np.stack([nx[:,1],-nx[:,0]],1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)
            if ((h*nn).sum(1)).mean()<0:nn=-nn
            d=(h*nn).sum(1)+off;c=D@nn.T;base.append(np.where(c>1e-6,d/np.maximum(c,1e-6),9).min(1))
        base=np.array(base);base=np.maximum.accumulate(base,axis=0);base=gaussian_filter1d(base,3,axis=1,mode='wrap');base=gaussian_filter1d(base,1.5,axis=0,mode='nearest')
        u=np.linspace(0,1,KR)[:,None];bl=np.clip(u/ (.10/(yc-yh)),0,1) if yc-yh>.1 else np.clip(u/.8,0,1);bl=bl*bl*(3-2*bl);r=(r0[None]*(1-bl)+np.maximum(base,r0[None]*.98)*bl)+flare*u**1.1
        # folds: soft ridges, unevenly spaced, each beginning at its own height
        sp=rng.uniform(.65,1.35,nf_);ed=np.concatenate([[0],np.cumsum(sp)])/sp.sum()*2*np.pi+rng.uniform(0,.5);am=rng.uniform(.6,1.25,nf_);st=rng.uniform(.0,.28,nf_);fo=np.zeros((KR,NT))
        for k in range(nf_):
            x=((TH[:-1]-ed[k])%(2*np.pi))/(ed[k+1]-ed[k]);m=x<1;fo[:,m]+=(am[k]*np.clip((u-st[k])/(1-st[k]),0,1)**1.25)*(np.sin(np.pi*x[m])**1.3-.45)[None]
        r=r+dep*gaussian_filter1d(fo,1.0,axis=1,mode='wrap')+dep*.35*u*np.sin(TH[:-1]*3+1.1)[None]
        r=np.concatenate([r,r[:,:1]],1);Y=np.repeat(ys[:,None],NT+1,1)+.006*u*np.cos(TH*2+.6)[None]
        G=np.stack([r*np.sin(TH),Y,zc+r*np.cos(TH)],-1)
        for v,t_ in zip(loop,lt):k=(t_%(2*np.pi))/(2*np.pi)*NT;i=int(k);k-=i;N_['P'][v]=G[0][i]*(1-k)+G[0][i+1]*k
        G=np.concatenate([(G[0]*[1,1,1]+np.array([0,.012,0])-unit(G[0]*[1,0,1]-np.array([0,0,zc]))*.003)[None],G]);K1=len(G)
        dv=np.gradient(G,axis=0);du=np.gradient(G,axis=1);du[:,0]=du[:,-1]=(G[:,1]-G[:,-2])/2;nn=unit(np.cross(du,dv));o_=G-np.array([0,0,zc]);o_[...,1]=0;nn*=np.sign((nn*o_).sum(-1).mean())
        ln=unit(kt(TH,lt,unit(np.array([N_['N'][k] for k in loop])),.05));s2=np.clip(1-np.arange(K1)/3.,0,1)[:,None,None];nn=unit(nn*(1-s2)+ln[None]*s2)
        # weights and sway of the old skirt, by angle and height
        z=np.where(tor&(P[:,1]<yc+.05))[0];Wo=np.zeros((len(z),nj))
        for q in range(4):np.add.at(Wo,(np.arange(len(z)),SI[z,q]),SW[z,q]/255)
        W=np.zeros((K1,NT+1,nj));lo=np.zeros((K1,NT+1))
        for i in range(K1):e=np.exp(-.5*((P[z,1]-max(G[i,:,1].mean(),P[z,1].min()+.01))/.022)**2);W[i]=kt(TH,t[z],Wo,.16,e);lo[i]=kt(TH,t[z],LO[z],.16,e)
        dens=np.median(np.linalg.norm(UV[F[:,1]]-UV[F[:,0]],axis=1)/(np.linalg.norm(P[F[:,1]]-P[F[:,0]],axis=1)+1e-9));Lv=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(G,axis=0),axis=2).mean(1))]);per=2*np.pi*np.median(r[KR//2]);uv=np.stack(np.broadcast_arrays((TH/(2*np.pi)*per)[None],Lv[:,None]),-1)*dens
        def add(X,n,uv,W,l):
            b_=len(N_['P']);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1);N_['P']+=list(X);N_['N']+=list(n*127);N_['UV']+=list(uv);N_['LO']+=list(l);N_['SI']+=list(o.astype(np.uint8));N_['SW']+=list(w.astype(np.uint8));return b_
        wind=np.sign((np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])*N[F].mean(1)).sum(1).mean())
        def qg(b_,R_,C_):
            a=(b_+np.arange(R_-1)[:,None]*C_+np.arange(C_-1)[None]).ravel();q=np.concatenate([np.stack([a,a+1,a+C_+1],1),np.stack([a,a+C_+1,a+C_],1)]);V=np.array(N_['P']);M=np.array(N_['N']);s=np.sign((np.cross(V[q[:,1]]-V[q[:,0]],V[q[:,2]]-V[q[:,0]])*M[q].mean(1)).sum(1).mean());return list(q if s==wind else q[:,::-1])
        nf+=qg(add(G.reshape(-1,3),nn.reshape(-1,3),uv.reshape(-1,2),W.reshape(-1,nj),lo.ravel()),K1,NT+1)
        e=G[-1];en=nn[-1];K=7;X=[];M=[]
        for k in range(K+1):a=2*np.pi*k/K;v=en*np.cos(a)+np.array([0,1.,0])*np.sin(a);X.append(e+v*er);M.append(unit(v))
        X=np.array(X);M=np.array(M);nf+=qg(add(X.reshape(-1,3),M.reshape(-1,3),(np.stack(np.broadcast_arrays((TH/(2*np.pi)*per)[None],np.arange(K+1)[:,None]*er*.9),-1)*dens).reshape(-1,2),np.repeat(W[-1][None],K+1,0).reshape(-1,nj),np.repeat(lo[-1][None],K+1,0).ravel()),K+1,NT+1)
        nf=np.array(nf);us=np.unique(nf);re=np.full(len(N_['P']),-1);re[us]=np.arange(len(us));nf=re[nf]
        A[b+'pos']=np.array(N_['P'])[us].astype('f4');A[b+'nor']=np.round(np.clip(np.array(N_['N'])[us],-127,127)).astype('i1');A[b+'uv']=np.array(N_['UV'])[us].astype('f4');A[b+'loose']=np.array(N_['LO'])[us].astype('f4');A[b+'si']=np.array(N_['SI'])[us].astype('u1');A[b+'sw']=np.array(N_['SW'])[us].astype('u1');A[b+'index']=nf.astype('u2');H['builds'][b]=len(us)
        print(gid,b,len(us),'verts, hem half width %.3f'%r[-1].max())
    write(f'{DST}/{gid}.bin',H,A)
