"""(Build 331) things cut from a finished garment: the mail hauberk and the brigandine from the aketon (its cloth moved out along its own evened surface and cut along
clean lines), and loose linen braies built from the body's own sections.     python3 over.py SRC DST BODYDIR"""
import sys,json,numpy as np
from scipy.spatial import ConvexHull,cKDTree
from scipy.ndimage import gaussian_filter1d
from parts import read,write
from body import load
SRC,DST,BD=sys.argv[1:4];unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def clip(D,f):   # keep f>0, dividing the triangles it passes through
    keep=f>0;N={k:list(v) for k,v in D.items() if k!='F'};ek={};nf=[]
    def mid(a,c):
        k=(min(a,c),max(a,c))
        if k not in ek:
            s=f[a]/(f[a]-f[c]);ek[k]=len(N['P'])
            for q in('P','N','UV','LO'):N[q].append(D[q][a]+(D[q][c]-D[q][a])*s)
            z=a if s<.5 else c;N['SI'].append(D['SI'][z]);N['SW'].append(D['SW'][z])
        return ek[k]
    for tri in D['F']:
        s=keep[tri]
        if s.all():nf.append(tri)
        elif s.any():
            o=[];v=list(tri)
            for i in range(3):
                a,c=v[i],v[(i+1)%3]
                if keep[a]:o.append(a)
                if keep[a]!=keep[c]:o.append(mid(a,c))
            for i in range(1,len(o)-1):nf.append([o[0],o[i],o[i+1]])
    nf=np.array(nf);us=np.unique(nf);re=np.full(len(N['P']),-1);re[us]=np.arange(len(us));R={k:np.array(v)[us] for k,v in N.items()};R['F']=re[nf];return R
def weld(P):
    _,i=np.unique(np.round(P*20000).astype(int),axis=0,return_inverse=True);return i.ravel()
def even(D,off,it,hold=None):   # smooth (volume kept), then out along the evened normals
    P=D['P'];F=D['F'];inv=weld(P);n=inv.max()+1;W=np.stack([np.bincount(inv,P[:,k])/np.bincount(inv) for k in range(3)],1);Fw=inv[F];E=np.unique(np.sort(np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]],Fw[:,[2,0]]]),1),axis=0);E=E[E[:,0]!=E[:,1]]
    c={};deg=np.bincount(E.ravel(),minlength=n)+1e-9
    ec=np.sort(np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]],Fw[:,[2,0]]]),1);u,cn=np.unique(ec,axis=0,return_counts=True);bd=np.zeros(n,bool);bd[u[cn==1].ravel()]=True
    def lap(X):a=np.zeros_like(X);np.add.at(a,E[:,0],X[E[:,1]]);np.add.at(a,E[:,1],X[E[:,0]]);return (a/deg[:,None]-X)*(~bd)[:,None]
    for i in range(it):W=W+.5*lap(W);W=W-.52*lap(W)
    sg=np.sign((np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])*D['N'][F].mean(1)).sum(1).mean());Nn=np.zeros_like(W);fn=np.cross(W[Fw[:,1]]-W[Fw[:,0]],W[Fw[:,2]]-W[Fw[:,0]])*sg
    for k in range(3):np.add.at(Nn,Fw[:,k],fn)
    Nn=unit(Nn)
    for i in range(6):Nn=unit(Nn+.8*(lambda a:(a/deg[:,None]))((lambda a:(np.add.at(a,E[:,0],Nn[E[:,1]]),np.add.at(a,E[:,1],Nn[E[:,0]]),a)[2])(np.zeros_like(Nn))))
    o=off(W) if callable(off) else off;W=W+Nn*(o[:,None] if np.ndim(o) else o);D=dict(D);D['P']=W[inv];Nn=np.zeros_like(W);fn=np.cross(W[Fw[:,1]]-W[Fw[:,0]],W[Fw[:,2]]-W[Fw[:,0]])*sg
    for k in range(3):np.add.at(Nn,Fw[:,k],fn)
    D['N']=unit(Nn)[inv];return D
def main_piece(D):
    inv=weld(D['P']);Fw=inv[D['F']];n=inv.max()+1;lab=np.arange(n);E=np.concatenate([Fw[:,[0,1]],Fw[:,[1,2]]])
    while True:
        m=np.minimum(lab[E[:,0]],lab[E[:,1]]);l=lab.copy();np.minimum.at(l,E[:,0],m);np.minimum.at(l,E[:,1],m);l=l[l]
        if (l==lab).all():break
        lab=l
    fl=lab[Fw[:,0]];big=np.bincount(fl).argmax();D=dict(D);D['F']=D['F'][np.isin(fl,big)];return D
def put(H,A,b,D,cov):
    us=np.unique(D['F']);re=np.full(len(D['P']),-1);re[us]=np.arange(len(us));H['builds'][b]=len(us)
    for k,q,t in(('pos','P','f4'),('nor','N','i1'),('si','SI','u1'),('sw','SW','u1'),('uv','UV','f4'),('loose','LO','f4')):
        v=D[q][us];v=np.round(np.clip(v,-1,1)*127) if q=='N' else v;A[b+k]=np.asarray(v).astype(t);H['layout'][b+k]=None
    A[b+'index']=re[D['F']].astype('u2');H['layout'][b+'index']=None;A[b+'cov']=np.asarray(cov).astype('u2');H['layout'][b+'cov']=None
new=lambda i:({'id':i,'kind':'cloth','builds':{},'perBuild':True,'tex':{},'layout':{}},{})
HM,AM=new('mail');HU,AU=new('mailu');HB,AB=new('brig');HD,AD=new('braies');Hk,Ak=read(SRC+'/aketon.bin')
for bi,b in enumerate('ABCD'):
    J=json.load(open(f'{BD}/body{bi}.json'))['J'];ny=J['Neck'][1];ax=J['LeftArm'][0];hy=J['Hips'][1];zc=J['LeftArm'][2]+.012;B=load(b);BP=B['P'];nm=list(B['names']);nj=int(B['J'].max())+1
    P=Ak[b+'pos'].astype(float);D=dict(P=P,N=unit(Ak[b+'nor'].astype(float)),UV=Ak[b+'uv'].astype(float),LO=Ak[b+'loose'].astype(float),SI=Ak[b+'si'].astype(int),SW=Ak[b+'sw'].astype(int),F=Ak[b+'index'].astype(int));D=main_piece(D) if False else D
    # everything above the neck's base goes (the aketon's standing collar), and the rolled edges with it
    neck=lambda X,rx,rz,z0,d:np.where((np.abs(X[:,0])<.2)&(X[:,1]>1.36),np.maximum((np.hypot(X[:,0]/rx,(X[:,2]-z0)/rz)-1)*rx,(ny-.046-d-.50*(X[:,2]-zc))-X[:,1]),1.)
    M=clip(D,np.where(np.abs(D['P'][:,0])<.45,D['P'][:,1]-.655,1.));M=clip(M,.690-np.abs(M['P'][:,0]));M=even(M,.0065,8);put(HM,AM,b,M,[])
    # the same shirt drawn in close: what shows between the plates of a harness
    Mu=clip(D,np.where(np.abs(D['P'][:,0])<.45,D['P'][:,1]-.775,1.));Mu=clip(Mu,J['LeftForeArm'][0]+.05-np.abs(Mu['P'][:,0]));Mu=even(Mu,-.0045,10)
    tb=cKDTree(BP);BN=unit(B['N'])
    for _ in range(2):   # close over the body, so the plates can be too; the skirt hangs free
        X=Mu['P'];d,j=tb.query(X,k=8);w=1/(d+2e-3)**2;w/=w.sum(1,keepdims=True);n=unit((BN[j]*w[...,None]).sum(1));h=(((X[:,None]-BP[j])*n[:,None]).sum(-1)*w).sum(1);tgt=np.where(h>.0085,.0085,h);k=np.where(np.abs(X[:,0])>.24,1.,np.clip((X[:,1]-.885)/.05,0,1));Mu['P']=X-n*((h-tgt)*k)[:,None]
    Mu=even(Mu,.0,4);Mu['LO']=Mu['LO']*.35*np.clip((.88-Mu['P'][:,1])/.08,0,1)
    put(HU,AU,b,Mu,[])
    # the brigandine: a sleeveless coat, scooped at the neck, cut out round the shoulder, to the hip
    G=clip(D,neck(D['P'],.106,.130,.014,.030));G=clip(G,np.where(np.abs(G['P'][:,0])<.45,G['P'][:,1]-(hy-.105),1.))
    X=G['P'];y0=J['LeftArm'][1];arm=np.maximum(0,(X[:,1]-(y0-.16))/.16);xl=ax-.006-.030*np.clip(arm,0,1)**1.5+.02*np.clip(1-arm,0,1)**2;G=clip(G,xl-np.abs(X[:,0]))
    G=even(G,lambda W:.0075+.004*np.clip((1.25-W[:,1])/.3,0,1)*0,30);put(HB,AB,b,G,[])
    # braies: linen drawers, loose, rolled over a cord at the waist, each leg cut wide to above the knee
    NT=64;ys=np.concatenate([np.linspace(hy+.085,.80,12),np.linspace(.78,.585,14)]);PP=[];NN=[];UU=[];FF=[];WW=[];rng=np.random.default_rng(5)
    th=2*np.pi*np.arange(NT+1)/NT;dr=np.stack([np.sin(th),np.cos(th)],1)
    names=nm;tree=cKDTree(BP);crot=min(BP[(np.abs(BP[:,0])<.006)&(BP[:,1]>.6)][:,1]);rings=[]
    for i,y in enumerate(ys):
        s=(np.abs(BP[:,1]-y)<.013)&(np.abs(BP[:,0])<.32);q=BP[s][:,[0,2]];r_=q[q[:,0]>-.002] ;full=q
        h=(full if y>crot-.015 else r_);hl=h[ConvexHull(h).vertices]
        if y>crot-.015:   # one hull round both, of which this leg has its half
            c=np.array([.085,J['Hips'][2]-.0]);poly=hl
        else:c=(hl.min(0)+hl.max(0))/2;poly=hl
        nx=np.roll(poly,-1,0)-poly;nn=np.stack([nx[:,1],-nx[:,0]],1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9
        if ((poly-poly.mean(0))*nn).sum(1).mean()<0:nn=-nn
        u=np.clip((hy+.085-y)/.5,0,1);d=((poly-c)*nn).sum(1)+.010+.016*np.sin(np.pi*min(1,u*1.6))+.017*np.clip((crot-y)/.12,0,1);cc=dr@nn.T;r=np.where(cc>1e-6,d/np.maximum(cc,1e-6),9).min(1)
        X=c+dr*r[:,None]
        if y>crot-.015:X[:,0]=np.maximum(X[:,0],.0)
        rings.append(np.stack([X[:,0],np.full(NT+1,y),X[:,1]],1))
    G=np.array(rings);k=len(ys);G=gaussian_filter1d(G,1.6,axis=0,mode='nearest')
    cen=G.mean(1,keepdims=True);od=unit((G-cen)*[1,0,1]);fold=np.zeros((k,NT+1));v=np.linspace(0,1,k)[:,None]
    for n_,a,p in((9,.0050,.4),(5,.0055,2.1),(14,.0022,4.)):fold+=a*np.sin(n_*th[None]+p+1.4*np.sin(v*3+n_))
    fold=np.maximum(fold,-.004)*np.clip(v*4,.35,1)+.004*np.clip(v*3,0,1);fold+=.0015*np.sin(v*15+np.sin(th)[None]*2.6)*np.clip((v-.4)*2,0,1);w0=np.where((G[...,0]<.012)&(G[...,1]>crot-.02),0,1);G=G+od*(fold*w0)[...,None];G[...,0]=np.where(w0==0,np.minimum(G[...,0],.002),G[...,0])
    # the rolled waist and a turned hem
    top=G[0];dz=unit((top-top.mean(0))*[1,0,1]);roll=[top+dz*(.007*np.sin(a))*1.+np.array([0,.011*(1-np.cos(a)),0])*.9 for a in np.linspace(0,np.pi,6)[1:]][::-1];hem=[G[-1]+unit((G[-1]-G[-1].mean(0))*[1,0,1])*(.0022*np.sin(a))-np.array([0,.0022*(1-np.cos(a)),0]) for a in np.linspace(0,np.pi*1.2,5)[1:]]
    G=np.concatenate([np.array(roll),G,np.array(hem)]);k=len(G);du=np.gradient(G,axis=1);du[:,0]=du[:,-1]=(G[:,1]-G[:,-2])/2;nn=unit(np.cross(du,np.gradient(G,axis=0)));nn*=np.sign((nn*unit(G-G.mean(1,keepdims=True))).sum(-1).mean());V=G.reshape(-1,3);N_=nn.reshape(-1,3)
    a=(np.arange(k-1)[:,None]*(NT+1)+np.arange(NT)[None]).ravel();q=np.concatenate([np.stack([a,a+1,a+NT+2],1),np.stack([a,a+NT+2,a+NT+1],1)]);s=np.sign((np.cross(V[q[:,1]]-V[q[:,0]],V[q[:,2]]-V[q[:,0]])*N_[q].mean(1)).sum(1).mean());q=q if s>0 else q[:,::-1]
    d,j=tree.query(V,k=30);w=np.exp(-.5*(d/.03)**2)+1e-7;W=np.zeros((len(V),nj))
    for z in range(30):
        for t in range(4):np.add.at(W,(np.arange(len(V)),B['J'][j[:,z],t]),w[:,z]*B['W'][j[:,z],t])
    W/=W.sum(1,keepdims=True);o=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,o,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1);mir=np.array([nm.index(n.replace('Left','Right')) if n.startswith('Left') else nm.index(n.replace('Right','Left')) if n.startswith('Right') else i for i,n in enumerate(nm)])
    uv=np.stack(np.broadcast_arrays(th[None]*.09,-G[...,1].mean(1)[:,None]),-1).reshape(-1,2)*4;lo=np.clip((.80-V[:,1])/.22,0,1)*.35;m=np.array([-1,1,1])
    cv=np.where((BP[:,1]<hy+.075)&(BP[:,1]>.62)&(np.abs(BP[:,0])<.3))[0]
    put(HD,AD,b,dict(P=np.concatenate([V,V*m]),N=np.concatenate([N_,N_*m]),UV=np.concatenate([uv,uv]),LO=np.concatenate([lo,lo]),SI=np.concatenate([o,mir[o]]),SW=np.concatenate([w,w]),F=np.concatenate([q,q[:,::-1]+len(V)])),cv)
    print(b,'mail',len(AM[b+'pos']),'brig',len(AB[b+'pos']),'braies',len(AD[b+'pos']),'crotch %.3f'%crot)
write(DST+'/mail.bin',HM,AM);write(DST+'/mailu.bin',HU,AU);write(DST+'/brig.bin',HB,AB);write(DST+'/braies.bin',HD,AD)
