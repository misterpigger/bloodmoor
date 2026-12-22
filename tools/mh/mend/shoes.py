"""(Build 331) shoes and boots as sewn leather: the foot's own hull in slices from the ankle round the heel to the toe, taut like leather over a last, drawn to the
blunt point of a c.1400 turnshoe, on a separate sole with a welt; a latchet and buckle over the instep (shoe) or a soft shaft to the calf with a turned top (boot).
   python3 shoes.py DST        writes shoe.bin, boot.bin (per build)"""
import sys,json,numpy as np
from scipy.spatial import cKDTree,ConvexHull
from scipy.ndimage import gaussian_filter1d,gaussian_filter
from parts import write
from body import load
unit=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12);DST=sys.argv[1] if len(sys.argv)>1 else '.'
BJ=json.load(open((sys.argv[2] if len(sys.argv)>2 else '.')+'/body0.json'))['J'];NR=36
def slice_hull(T,c,n,e1,e2):   # the section of the mesh by the plane (c,n), as (e1,e2) points
    d=(T-c)@n;P=[]
    for a,b in((0,1),(1,2),(2,0)):
        k=(d[:,a]>0)!=(d[:,b]>0);t=d[k,a]/(d[k,a]-d[k,b]);P.append(T[k,a]+(T[k,b]-T[k,a])*t[:,None])
    X=np.concatenate(P)-c;return np.stack([X@e1,X@e2],1)
def ring(pts,off):   # convex, offset, evenly turned about its own middle -> NR radii about the centre
    h=pts[ConvexHull(pts).vertices];c=(h.min(0)+h.max(0))/2;th=2*np.pi*np.arange(NR)/NR;D=np.stack([np.cos(th),np.sin(th)],1)
    nx=np.roll(h,-1,0)-h;nn=np.stack([nx[:,1],-nx[:,0]],1);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9;dd=((h-c)*nn).sum(1)+off;q=D@nn.T;r=np.where(q>1e-6,dd/np.maximum(q,1e-6),9).min(1);return c,gaussian_filter1d(r,.8,mode='wrap'),D
def build(b,boot):
    B=load(b);P,I=B['P'],B['I'];N=unit(B['N']);an,to,kn=[np.array(BJ[k]) for k in('LeftFoot','LeftToeBase','LeftLeg')];nm=list(B['names']);fi=[k for k,n in enumerate(nm) if n.startswith(('LeftFoot','LeftToe'))]
    fw=sum(np.where(np.isin(B['J'][:,k],fi),B['W'][:,k],0) for k in range(4));F=P[fw>.6]
    T=P[I];leg=(T.mean(1)[:,0]>0)&(T.mean(1)[:,1]<kn[1]+.02);T=T[leg]
    f=to-an;f[1]=0;f=unit(f);s=np.cross([0,1.,0],f)
    # the sole's tilt: the turn about the side axis that lays the sole flattest
    best=None
    for a in np.radians(np.arange(0,40,1.)):
        fd=f*np.cos(a)-np.array([0,1,0])*np.sin(a);up=np.cross(fd,s);h=(F-an)@up;x=(F-an)@fd
        lo=[h[(x>u)&(x<u+.03)].min() for u in np.arange(x.min()+.01,x.max()-.04,.03)];v=np.ptp(lo)
        if best is None or v<best[0]:best=(v,a,fd,up)
    _,a,fd,up=best;h=(F-an)@up;x=(F-an)@fd;base=an+up*np.percentile(h,.5)-up*.001;heel,toe=x.min(),x.max();L=toe-heel
    V=[];rows=[]
    def add(c0,n,e1,e2,off,shr=1.,lift=0,hc=None):
        p=slice_hull(T,c0,n,e1,e2);p=p[(np.abs(p[:,0])<.09)&(np.abs(p[:,1])<.16)];c,r,D=ring(p,off);return c0+e1*(c[0])+e2*(c[1]),r*shr,D
    # shaft / ankle rings (planes square to the shin), then fanning round the heel about a pivot over the instep, then square to the foot
    sh=unit(kn-an);rg=[]
    top=kn[1]-.115 if boot else an[1]+.030
    ys=np.linspace(top,an[1]+.028,22) if boot else np.array([])
    for y in ys:
        t=(y-an[1])/(kn[1]-an[1]);c=an+(kn-an)*t;e2=unit(fd-sh*(fd@sh));rg.append(add(c,sh,s,e2,.0085+.004*np.clip((y-top)/-.02+1,0,1))+(s,e2))
    pv=an+fd*.062+up*.018                       # the pivot, in front of the ankle over the instep
    n0=sh
    for u in np.linspace(0,1,13):
        ang=u*np.pi/2;na=unit(np.cos(ang)*sh+np.sin(ang)*(-fd));e=unit(np.cross(na,s))*1.;e=e if e@(-fd*np.cos(ang)-up*np.sin(ang))>0 else -e
        c0=pv+e*.05;p=slice_hull(T,pv,na,s,-e);p=p[(np.abs(p[:,0])<.075)&(p[:,1]<.012)&(p[:,1]>-.17)];c,r,D=ring(p,.0042+(.002 if boot else 0));rg.append((pv+s*c[0]-e*c[1],r,D,s,-e))
    # square to the foot, turning level with the toes (they lie flatter than the sole of the raised heel)
    pt=an+fd*.075;tp=F[np.argmax((F-an)@f)];rem=(tp-pt)@f;d_=fd;NF=15
    for i_ in range(NF):
        u=i_/(NF-1);w_=np.clip((u-.22)/.45,0,1);w_=w_*w_*(3-2*w_);aa=a*(1-w_)+np.radians(2)*w_;d_=f*np.cos(aa)-np.array([0,1.,0])*np.sin(aa);uu=np.cross(d_,s)
        if i_:pt=pt+d_*(rem-.012)/(NF-1)/np.cos(aa*.6)
        p=slice_hull(T,pt,d_,s,uu);p=p[(np.abs(p[:,0])<.09)&(np.abs(p[:,1])<.10)]
        if len(p)<8:break
        c,r,D=ring(p,.0042);cx=pt+s*c[0]+uu*c[1];rl=r;rg.append((cx,r,D,s,uu))
    for u in (.3,.55,.75,.9,.98):               # drawn on to a blunt point past the toes, a little to the inside
        k=np.sqrt(1-u**2.2);rg.append((cx+d_*(.034*u)-s*(.008*u)*np.sign(s[0])-uu*.002*u,rl*k,rg[-1][2],s,uu))
    X=np.array([c+(e1[None]*D[:,:1]+e2[None]*D[:,1:])*r[:,None] for c,r,D,e1,e2 in rg])
    # leather lies smooth over the last, creased across the vamp where the foot bends; a boot's shaft slumps
    X=np.concatenate([X[:, -3:],X,X[:, :3]],1);X=gaussian_filter1d(X,1.0,axis=0,mode='nearest');X=X[:,3:-3];n_=len(ys)
    cen=X.mean(1,keepdims=True);xl=((X-an)@fd);hl=((X-base)@up)
    cr=np.where(hl>.025,np.sin(xl*430+np.sin(np.arange(NR)/NR*12.6)*1.1)*np.exp(-((xl-.095)/.022)**2)*.0013,0)
    if boot:
        q=np.arange(len(X))[:,None];t=np.arange(NR)[None]/NR*2*np.pi;am=np.clip((n_+4-q)/8,0,1)*np.clip((q-1)/3,0,1);cr=cr+am*(.0013*np.sin(q*.83+2.2*np.sin(t+.6)+1.1*np.sin(2*t+q*.13))+.0010*np.sin(q*1.7+3*t+1.7*np.sin(t*2)))*(1+2.0*np.exp(-((q-n_)/3.5)**2))
    X=X+unit(X-cen)*cr[...,None]
    # the sole's own line from heel to toe (it bends where the foot does): the lowest the shoe comes, eased
    fl=X[n_+7:].reshape(-1,3);fx=(fl-base)@fd;fh=(fl-base)@up;gx=np.linspace(fx.min(),fx.max(),60);gh=np.array([fh[np.abs(fx-v)<.012].min() if (np.abs(fx-v)<.012).any() else np.nan for v in gx]);ok=~np.isnan(gh);gh=np.interp(gx,gx[ok],gh[ok]);gh=np.minimum(gh,np.interp(gx,[gx[0],gx[0]+.03],[gh[gx>gx[0]+.03][0],9]));gh=gaussian_filter1d(gh,3.0,mode='nearest')
    low_at=lambda v:np.interp(v,gx,gh)
    hl=(X-base)@up-low_at((X-base)@fd);X=X+up*np.maximum(0,.0035-hl)[...,None]   # flat underneath, on the sole
    if not boot:                                  # the top line: lower at the sides, a tongue's rise in front
        t=2*np.pi*np.arange(NR)/NR;X[0]+=sh*(.010*np.cos(2*(t-np.pi/2))+.004)[:,None]*1.;X[1]+=sh*(.004*np.cos(2*(t-np.pi/2)))[:,None]
    verts=[];tri=[];uv=[];nor=[];tag=[]
    def grid(G,uvs,close=False):
        R_,C_=G.shape[:2];o=sum(len(v) for v in verts);du=np.gradient(G,axis=1);dv=np.gradient(G,axis=0)
        if close:du[:,0]=du[:,-1]=(G[:,1]-G[:,-2])/2
        n=unit(np.cross(du,dv));verts.append(G.reshape(-1,3));uv.append(uvs.reshape(-1,2));q=np.array([[i*C_+k,i*C_+k+1,(i+1)*C_+k+1,(i+1)*C_+k] for i in range(R_-1) for k in range(C_-1)]);t_=np.concatenate([q[:,[0,1,2]],q[:,[0,2,3]]]);
        nor.append(n.reshape(-1,3));return o,n,t_
    G=np.concatenate([X,X[:,:1]],1);per=np.linalg.norm(np.diff(G,axis=1),axis=2).mean(0).cumsum();per=np.concatenate([[0],per]);ln=np.concatenate([[0],np.linalg.norm(np.diff(G.mean(1),axis=0),axis=1).cumsum()])
    o,n,t_=grid(G,np.stack(np.broadcast_arrays(per[None],ln[:,None]),-1)*4,True)
    if (n*(G-G[:,:-1].mean(1,keepdims=True))).sum()<0:nor[-1]=-nor[-1];t_=t_[:,::-1];flip=True
    # winding outward: check against the normals
    def orient(t_,o):
        V_=np.concatenate(verts);N_=np.concatenate(nor);fn=np.cross(V_[t_[:,1]+o]-V_[t_[:,0]+o],V_[t_[:,2]+o]-V_[t_[:,0]+o]);s_=np.sign((fn*N_[t_+o].mean(1)).sum(1).mean());return (t_ if s_>0 else t_[:,::-1])+o
    tri.append(orient(t_,o))
    # turned top edge
    def tube(path,r,K=7,closed=True,uvk=4):
        m=len(path);tg=unit(np.roll(path,-1,0)-np.roll(path,1,0)) if closed else unit(np.gradient(path,axis=0));cc=path.mean(0);out=unit(path-cc);out=unit(out-tg*(out*tg).sum(1,keepdims=True));sd=np.cross(tg,out);G_=[]
        for z in range(K+1):a_=2*np.pi*z/K;G_.append(path+(out*np.cos(a_)+sd*np.sin(a_))*r)
        G_=np.array(G_);G_=np.concatenate([G_,G_[:,:1]],1) if closed else G_;l=np.concatenate([[0],np.linalg.norm(np.diff(G_[0],axis=0),axis=1).cumsum()]);o,n,t_=grid(G_,np.stack(np.broadcast_arrays(l[None],np.arange(K+1)[:,None]*r),-1)*uvk)
        c_=np.concatenate([path,path[:1]]) if closed else path
        if (n*(G_-c_[None])).sum()<0:nor[-1]=-nor[-1]
        tri.append(orient(t_,o))
    tube(X[0],.0030 if boot else .0022)
    # the sole: the print of the shoe a little wider, 6 mm of leather with a rounded welt
    Q=X[n_+7:].reshape(-1,3);q2=np.stack([(Q-base)@s,(Q-base)@fd],1);low=((Q-base)@up-low_at((Q-base)@fd))<.020;xs=np.linspace(q2[low,1].min(),q2[:,1].max(),40);O=[];
    lo=np.array([q2[low&(np.abs(q2[:,1]-v)<.012),0].min() if (low&(np.abs(q2[:,1]-v)<.012)).any() else np.nan for v in xs]);hi=np.array([q2[low&(np.abs(q2[:,1]-v)<.012),0].max() if (low&(np.abs(q2[:,1]-v)<.012)).any() else np.nan for v in xs])
    ok=~np.isnan(lo);lo=np.interp(xs,xs[ok],lo[ok]);hi=np.interp(xs,xs[ok],hi[ok]);u=(xs-xs[0])/(xs[-1]-xs[0]);mid=gaussian_filter1d((lo+hi)/2,2,mode='nearest');w=gaussian_filter1d((hi-lo)/2,1.4,mode='nearest')*np.minimum(1,np.sqrt(np.clip(np.minimum(u/.10,1)*(2-np.minimum(u/.10,1)),0,1)))
    w=w*np.where(u>.80,np.sqrt(np.clip(1-((u-.80)/.2)**2,0,1)),1)+.0025;w[0]=w[-1]=.0005;out=np.concatenate([np.stack([mid+w,xs],1),np.stack([mid-w,xs],1)[::-1]]);OP=base+s*out[:,:1]+fd*out[:,1:]+up*low_at(out[:,1])[:,None]
    prof=[(-.0010,.0062),(.0012,.0055),(.0018,.0020),(.0008,-.0012),(-.004,-.0022)];cc=OP.mean(0);od=unit(OP-cc);lp=np.concatenate([np.stack([mid,xs],1),np.stack([mid,xs],1)[::-1]]);LP=base+s*lp[:,:1]+fd*lp[:,1:]+up*low_at(lp[:,1])[:,None];od=unit(OP-LP+fd*1e-5);G=np.array([OP+od*p_+up*q_ for p_,q_ in prof]+[LP+(OP-LP)*.5-up*.0022,LP-up*.0022]);G=np.concatenate([G,G[:,:1]],1);l=np.concatenate([[0],np.linalg.norm(np.diff(G[0],axis=0),axis=1).cumsum()])
    o,n,t_=grid(G,np.stack(np.broadcast_arrays(l[None],np.linspace(0,.05,len(G))[:,None]),-1)*4)
    if (n[:3]*(G[:3]-cc)).sum()<0:nor[-1]=-nor[-1]
    tri.append(orient(t_,o));sole=(o,o+G.shape[0]*G.shape[1])
    if not boot:                                  # the latchet: a strap over the instep, its buckle on the outer side (uv.x over 50 is iron)
        i=len(ys)+9;th=np.arange(NR+1);R1=np.concatenate([X[i],X[i][:1]]);R2=np.concatenate([X[i-2],X[i-2][:1]]);md=(R1+R2)/2;t=2*np.pi*np.arange(NR+1)/NR;k=np.where((md-base)@up>.012)[0]
        k=np.array([j for j in range(1,NR//2)]);p=md[k];nn=unit(p-X[i-1].mean(0));ax=unit(R1[k]-R2[k]);W=.0075;G=np.array([p+ax*a_+nn*b_ for a_,b_ in((-W,.0004),(-W,.0030),(-W*.7,.0040),(W*.7,.0040),(W,.0030),(W,.0004))]);l=np.concatenate([[0],np.linalg.norm(np.diff(p,axis=0),axis=1).cumsum()])
        o,n,t_=grid(G,np.stack(np.broadcast_arrays(l[None],np.arange(6)[:,None]*.004),-1)*4)
        if (n[2:4]*nn).sum()<0:nor[-1]=-nor[-1]
        tri.append(orient(t_,o));j=3 if s[0]>0 else len(k)-4;c=p[j]+nn[j]*.0055;tx=unit(p[j+1]-p[j-1]);bk=np.array([c+tx*(.0085*np.cos(z))*1+ax[j]*(.0105*np.sin(z)) for z in np.linspace(0,2*np.pi,14,endpoint=False)]);nb=len(verts);tube(bk,.0014,5);uv[-1][:]=[60,0];tube(np.array([c-tx*.0085,c,c+tx*.0095])+nn[j]*.0008,.0010,5,False);uv[-1][:]=[60,0]
    V_=np.concatenate(verts);N_=unit(np.concatenate(nor));U_=np.concatenate(uv);F_=np.concatenate(tri)
    # weights from the skin under it, evened; the sole takes foot and toe only
    names=[n.startswith('Left') for n in nm];own=np.array([nm.index(k) for k in nm if k in('LeftFoot','LeftToeBase','LeftLeg','LeftToe_End')]);d,j=cKDTree(P[P[:,0]>0]).query(V_,k=16);id_=np.where(P[:,0]>0)[0][j];w=np.exp(-.5*(d/.014)**2)+1e-7;Wt=np.zeros((len(V_),len(nm)))
    for k in range(16):
        for q in range(4):np.add.at(Wt,(np.arange(len(V_)),B['J'][id_[:,k],q]),w[:,k]*B['W'][id_[:,k],q])
    kp=np.zeros(len(nm),bool);kp[own]=True;Wt[:,~kp]=0;Wt[sole[0]:sole[1],nm.index('LeftLeg')]=0;bad=Wt.sum(1)<1e-9;Wt[bad,nm.index('LeftFoot')]=1;Wt/=Wt.sum(1,keepdims=True)
    o_=np.argsort(-Wt,1)[:,:4];w=np.take_along_axis(Wt,o_,1);w/=w.sum(1,keepdims=True);w=np.round(w*255).astype(int);w[:,0]+=255-w.sum(1)
    mir=np.array([nm.index(n.replace('Left','Right')) if n.startswith('Left') else k for k,n in enumerate(nm)]);sg=np.array([-1,1,1])
    cv=np.where((P[:,1]<(top-.03 if boot else an[1]+.012))&(fw>.05)|((P[:,1]<top-.03)&(P[:,1]<.4)&boot))[0];cvm=np.where((P[:,1]<(top-.03 if boot else an[1]+.012)))[0]
    cv=cvm
    nv=len(V_);return dict(pos=np.concatenate([V_,V_*sg]).astype('f4'),nor=np.round(np.concatenate([N_,N_*sg])*127).astype('i1'),si=np.concatenate([o_,mir[o_]]).astype('u1'),sw=np.concatenate([w,w]).astype('u1'),uv=np.concatenate([U_,U_]).astype('f4'),index=np.concatenate([F_,F_[:,::-1]+nv]).astype('u2'),loose=np.zeros(nv*2,'f4'),cov=cv.astype('u2'))
if __name__=='__main__':
    for pid,boot in(('shoe',False),('boot',True)):
        A={};H={'id':pid,'kind':'cloth','builds':{},'perBuild':True,'tex':{},'layout':{}}
        for b in 'ABCD':
            R=build(b,boot);H['builds'][b]=len(R['pos']);print(pid,b,len(R['pos']),'verts',len(R['index']),'tris',len(R['cov']),'skin hidden')
            for k,v in R.items():A[b+k]=v;H['layout'][b+k]=None
        write(f'{DST}/{pid}.bin',H,A)
