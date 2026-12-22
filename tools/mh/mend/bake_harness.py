"""(Build 331) the harness's textures: occlusion baked by Blender (Cycles) on build A with the man and his mail inside, then the steel painted over it: polish and planishing,
grime and rust in the crevices, worn bright edges, scratches, an engraved border, latten and leather.     python3 bake_harness.py ARMDIR HAIRDIR OUT"""
import sys,json,math,numpy as np,cv2,os
D,HD,OUT=sys.argv[1:4];SZ=2048
at=json.load(open(D+'/atlas.json'));ppm=at['ppm']
if not os.path.exists(D+'/ao.png') or '--ao' in sys.argv:
    import bpy
    from parts import read
    from body import load
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=48
    w=bpy.data.worlds.new('w');sc.world=w;w.light_settings.distance=.10
    def ob(n,P,F,U=None):
        m=bpy.data.meshes.new(n);m.from_pydata(P.tolist(),[],F.tolist())
        if U is not None:
            l=m.uv_layers.new(name='u');idx=np.zeros(len(m.loops),int);m.loops.foreach_get('vertex_index',idx);l.data.foreach_set('uv',U[idx].astype('f4').ravel())
        for p in m.polygons:p.use_smooth=True
        o=bpy.data.objects.new(n,m);sc.collection.objects.link(o);return o
    Ps=[];Us=[];Fs=[];n=0;oc=[]
    for i in('body','arms','legs','kettle','nasal'):
        g=np.load(f'{D}/geo_{i}.npz');Ps.append(g['P']);Us.append(g['U']);P_=g['P']+([3.*({'kettle':1,'nasal':2}[i]),0,0] if i in('kettle','nasal') else [0,0,0]);Ps[-1]=P_;Fs.append(g['F'][:g['nl']]+n);n+=len(g['P']);oc.append((P_,g['F'][g['nl']:]))
    t=ob('t',np.concatenate(Ps),np.concatenate(Fs),np.concatenate(Us))
    for k,(p,f) in enumerate(oc):
        if len(f):ob('o%d'%k,p,f)
    B=load('A');ob('b',B['P'],B['I']);ob('b1',B['P']+[3,0,0],B['I']);ob('b2',B['P']+[6,0,0],B['I']);oc=[];H,A=read(HD+'/mailu.bin');ob('m',A['Apos'].astype(float),A['Aindex'].astype(int))
    im=bpy.data.images.new('ao',SZ,SZ,float_buffer=False);mt=bpy.data.materials.new('m');mt.use_nodes=True;nd=mt.node_tree.nodes.new('ShaderNodeTexImage');nd.image=im;mt.node_tree.nodes.active=nd;t.data.materials.append(mt)
    bpy.context.view_layer.objects.active=t;t.select_set(True);sc.render.bake.margin=5;bpy.ops.object.bake(type='AO');im.filepath_raw=D+'/ao.png';im.file_format='PNG';im.save();print('ao baked')
ao=cv2.imread(D+'/ao.png',0)
MASK=np.zeros((SZ,SZ),np.uint8)                                   # where a plate really is on its patch of the atlas, and how far each point is from its outline
for i in('body','arms','legs','kettle','nasal'):
    g=np.load(f'{D}/geo_{i}.npz');q=g['U'][g['F'][:g['nl']]]*[SZ,-SZ]+[0,SZ]
    for t in q:cv2.fillConvexPoly(MASK,np.round(t*16).astype(np.int32),255,cv2.LINE_8,4)
DIST=cv2.distanceTransform(MASK,cv2.DIST_L2,5)/ppm;ao=cv2.inpaint(ao,(cv2.dilate(255-MASK,np.ones((3,3),np.uint8))).astype(np.uint8),4,cv2.INPAINT_TELEA) if 0 else ao
f_=(MASK>0).astype(np.float32);bl=cv2.blur(ao*f_,(15,15))/np.maximum(cv2.blur(f_,(15,15)),1e-3);ao=np.where(MASK>0,ao,bl).astype(np.float32)/255;ao=cv2.bilateralFilter(ao,7,.12,3)
rng=np.random.default_rng(4)
def noise(s,oct=4,seed=0):
    r=np.random.default_rng(seed);o=np.zeros((SZ,SZ),np.float32);a=1;t=0
    for k in range(oct):n=max(2,int(SZ/s*2**k));o+=a*cv2.resize(r.random((n,n),np.float32),(SZ,SZ),interpolation=cv2.INTER_CUBIC);t+=a;a*=.55
    return o/t
N1=noise(420,4,1);N2=noise(90,4,2);N3=noise(16,3,3);N4=noise(5,2,4)
alb=np.zeros((SZ,SZ,3),np.float32);rough=np.full((SZ,SZ),.3,np.float32);met=np.ones((SZ,SZ),np.float32);H=np.zeros((SZ,SZ),np.float32)
STEEL=np.array([.50,.503,.508]);RUST=np.array([.30,.17,.09]);LAT=np.array([.70,.52,.26]);LEA=np.array([.17,.10,.062])
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
scr=np.zeros((SZ,SZ),np.float32)
for i in range(5200):   # scratches: hair-thin, mostly short, in no direction much
    x,y=rng.uniform(0,SZ,2);a=rng.uniform(0,math.pi);l=rng.gamma(1.6,16);b=rng.uniform(-.3,.3);p=np.array([[x+math.cos(a+b*t)*l*t,y+math.sin(a+b*t)*l*t] for t in np.linspace(0,1,5)]);cv2.polylines(scr,[np.round(p*16).astype(np.int32)],False,float(rng.uniform(.25,1)),1,cv2.LINE_AA,4)
for r in at['rects']:
    x0,y0=int(r['x']),int(r['y']);w,h=int(math.ceil(r['w']*ppm))+2,int(math.ceil(r['h']*ppm))+2;S=np.s_[y0:y0+h,x0:x0+w];hh,ww=alb[S].shape[:2];yy,xx=np.mgrid[0:hh,0:ww].astype(np.float32)/ppm;k=r['kind'];n1,n2,n3,n4,o,sc=[z[S] for z in(N1,N2,N3,N4,ao,scr)]
    if k in('steel','edge','lip','rivet'):
        c=STEEL*(.86+.20*n1[...,None]+.10*(n2[...,None]-.5));rg=.27+.17*n2+.05*(n3-.5);ht=.00022*(n2-.5)*2+.00006*(n4-.5);cr=np.clip(1-o,0,1)
        g=sm(.30,.85,cr+.35*(n2-.5));c=c*(1-.55*g[...,None])+np.array([.10,.085,.07])*.30*g[...,None];rg=rg+.26*g                                      # grime where the light doesn't reach
        ru=sm(.72,.84,n3*.55+n2*.35+.14*sm(.3,.9,cr))*.7;c=c*(1-ru[...,None])+RUST*(.7+.6*n4[...,None])*ru[...,None];rg=rg+.35*ru;mt_=1-.75*ru-.35*g;ht=ht-.00012*ru
        c=c*(1+.22*sc[...,None]);rg=rg+.10*sc;ht=ht-.00005*sc
        if k=='steel':
            i=r['info'];e=DIST[S]*1.;
            if i.get('full') and not i.get('disc'):e=np.minimum(np.where(DIST[S]>0,9,0),np.minimum(yy-.006,h/ppm-.008-yy))
            e=np.maximum(e,0);dk=np.exp(-e/.0035);c=c*(1-.42*dk[...,None]);rg=rg+.16*dk
            if i.get('line'):                                                      # an engraved border: two lines and a run of small leaves between them
                for d in(.0095,.0165):q=np.exp(-((e-d)/.00055)**2);c=c*(1-.60*q[...,None]);ht=ht-.00030*q;rg=rg+.2*q
                a_=np.where(np.minimum(yy-.006,h/ppm-.008-yy)<=np.minimum(xx-.006,w/ppm-.008-xx) if not i.get('full') else True,xx,yy);ph=a_/.0135;f=ph-np.floor(ph)-.5;le=np.abs((e-.0130)/.0026)-np.sqrt(np.clip(1-(f/.40)**2,0,1))*(.75+.25*np.cos(f*9));lf=sm(.10,-.12,le)*(np.abs(e-.013)<.0034);c=c*(1-.30*lf[...,None]);rg=rg+.20*lf;ht=ht-.00012*lf
            for px,py,sz in i.get('riv',[]):d=np.hypot(xx-px,yy-py);q=np.exp(-np.clip(d/sz-1,0,9)*3.2);c=c*(1-.5*q[...,None]);rg=rg+.2*q
        if k in('edge','rivet'):c=np.minimum(c*1.22,.80);rg=np.clip(rg-.07,.14,1);ht=ht*.4
        alb[S]=c;rough[S]=np.clip(rg,.13,.95);met[S]=np.clip(mt_,.1,1);H[S]=ht
    elif k in('strap','strapedge'):
        c=LEA*(.65+.8*n2[...,None])*(1-.55*np.clip(1-o,0,1)[...,None]);e=np.minimum(yy-.006,h/ppm-.008-yy);st=np.exp(-((e-.0028)/.0005)**2)*(np.sin(xx*2*math.pi/.0042)>-.2) if k=='strap' else 0*e;c=c+np.array([.16,.13,.09])*st[...,None];alb[S]=c;rough[S]=.62+.2*n3;met[S]=0;H[S]=.00035*(n3-.5)+.00012*(n4-.5)-.0002*st*0
    else:
        c=LAT*(.72+.45*n2[...,None])*(1-.3*np.clip(1-o,0,1)[...,None]);alb[S]=c;rough[S]=.34+.2*n2;met[S]=.95;H[S]=.0001*(n3-.5)
gx=cv2.Sobel(H,cv2.CV_32F,1,0,ksize=3)/8*ppm;gy=cv2.Sobel(H,cv2.CV_32F,0,1,ksize=3)/8*ppm;n=np.dstack([-gx,gy,np.ones_like(H)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
aoS=np.clip(ao*.9+.1,0,1);enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-6,1)**(1/2.4)-.055)
q=lambda n_,im,qu:cv2.imwrite(f'{OUT}/{n_}.webp',(np.clip(im,0,1)*255+.5).astype(np.uint8)[...,::-1],[cv2.IMWRITE_WEBP_QUALITY,qu])
q('harness_d',enc(alb),86);q('harness_n',n*.5+.5,88);q('harness_orm',np.dstack([aoS,rough,met]),86);print({k:os.path.getsize(f'{OUT}/{k}.webp')//1024 for k in('harness_d','harness_n','harness_orm')})
