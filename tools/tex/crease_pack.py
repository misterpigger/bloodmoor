"""packs wrinkle.c's height fields into tiling crease maps: R,G = slope along u,v (0.5 = flat), B = height. python3 crease_pack.py iso.f dir.f OUTDIR"""
import numpy as np,cv2,sys
N=512;rng=np.random.default_rng(7)
def up(h):
    n=h.shape[0];H=cv2.GaussianBlur(np.tile(h,(3,3)),(0,0),1.15);H=cv2.resize(H,(N*3,N*3),interpolation=cv2.INTER_CUBIC)[N:2*N,N:2*N];return H/H.std()
def noise(k):   # tiling blotches 0..1
    f=np.fft.fftfreq(N)*N;r=np.hypot(*np.meshgrid(f,f));s=np.fft.ifft2(np.fft.fft2(rng.normal(size=(N,N)))*np.exp(-(r/k)**2)).real;s=(s-s.mean())/s.std();return 1/(1+np.exp(-1.6*s))
half=lambda h:np.tile(cv2.resize(h,(N//2,N//2),interpolation=cv2.INTER_AREA),(2,2))
for src,out in ((sys.argv[1],'crease_a'),(sys.argv[2],'crease_b')):
    n=int(np.sqrt(np.fromfile(src,'f4').size));h=up(np.fromfile(src,'f4').reshape(n,n));big=np.roll(h.T if out=='crease_a' else h,(91,143),(0,1))
    H=h*(.35+.9*noise(4))+.28*half(big)*noise(6);H=np.tanh(H*.7)/.7       # tight crowns, broad valleys
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2;gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2;s=3.2   # slope per texel, scaled into the byte
    h01=(H-np.percentile(H,1))/(np.percentile(H,99)-np.percentile(H,1));im=np.dstack([gx*s*.5+.5,gy*s*.5+.5,h01]);print(out,'slope p99',np.percentile(np.abs(gx),99))
    cv2.imwrite(f'{sys.argv[3]}/{out}.webp',np.clip(im*255+.5,0,255).astype(np.uint8)[:,:,::-1],[cv2.IMWRITE_WEBP_QUALITY,90])
