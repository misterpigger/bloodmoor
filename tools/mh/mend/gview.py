"""quick shaded picture of parts in the bind pose: python3 gview.py out.jpg DIR id[:build] ..."""
import struct,json,sys,numpy as np,cv2
def load(p):
    b=open(p,'rb').read();L=struct.unpack('<I',b[4:8])[0];h=json.loads(b[8:8+L]);d=b[8+L:];return {k:np.frombuffer(d,t,int(np.prod(s)),o).reshape(s) for k,(o,t,s) in h['layout'].items()}
out,D,*ids=sys.argv[1:];rows=[]
for i in ids:
    i,_,b=i.partition(':');b=b or 'A';A=load(f'{D}/{i}.bin');P=A[b+'pos'];F=A[b+'index'].astype(int);row=[]
    for az in (0,180):
        a=np.radians(az);R=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]);Q=P@R.T;S=600;im=np.full((620,900,3),40,np.uint8)
        px=np.stack([450+Q[:,0]*S,20+(1.56-Q[:,1])*S],1);T=Q[F];n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        s=np.abs(n@np.array([.5,.6,.62]))*.9+.1
        for j in np.argsort(T[:,:,2].mean(1)):cv2.fillConvexPoly(im,np.round(px[F[j]]*16).astype(np.int32),(int(200*s[j]),int(215*s[j]),int(225*s[j])),cv2.LINE_AA,4)
        row.append(im)
    rows.append(np.hstack(row))
cv2.imwrite(out,np.vstack(rows))
