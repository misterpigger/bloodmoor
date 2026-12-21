/* Creases as cloth makes them: a periodic N x N sheet, cut larger than the square it has to fit in, held loosely to a plane (the body under it) so it
   buckles into folds. ax, ay = how much too long it is along x and y (0.10 = 10%). Writes N*N floats of height (cell units).
   gcc -O3 -march=native -ffast-math wrinkle.c -o wrinkle -lm ; ./wrinkle N ax ay foundation bend seed iters out */
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
int N;static inline int I(int x,int y){return((y+N)%N)*N+(x+N)%N;}
int main(int c,char**v){N=atoi(v[1]);double ax=atof(v[2]),ay=atof(v[3]),kf=atof(v[4]),kb=atof(v[5]);srand(atoi(v[6]));int IT=atoi(v[7]);int n=N*N;
 float*p=calloc(n*3,4),*q=calloc(n*3,4),*d=malloc(n*12);double*lo=calloc(n,8);
 /* low, uneven start so folds begin here and there and run into each other */
 for(int k=0;k<60;k++){double fx=rand()%13-6,fy=rand()%13-6,ph=rand()*6.283/RAND_MAX,a=1./(1+hypot(fx,fy));for(int y=0;y<N;y++)for(int x=0;x<N;x++)lo[y*N+x]+=a*sin(6.28318*(fx*x+fy*y)/N+ph);}
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){int i=y*N+x;p[i*3]=x;p[i*3+1]=y;p[i*3+2]=.25*lo[i]+.3*(rand()/(double)RAND_MAX-.5);}memcpy(q,p,n*12);
 int ox[]={1,0,1,1},oy[]={0,1,1,-1};
 for(int it=0;it<IT;it++){double g=fmin(1,it/(IT*.6)),sx=1+ax*g,sy=1+ay*g;
  for(int i=0;i<n*3;i++){float t=p[i];p[i]+=(p[i]-q[i])*.93f;q[i]=t;}
  for(int i=0;i<n;i++)p[i*3+2]*=1-kf;
  for(int s=0;s<6;s++){memset(d,0,n*12);
   for(int e=0;e<6;e++){int dx=e<4?ox[e]:(e==4?2:0),dy=e<4?oy[e]:(e==5?2:0);double L=hypot(dx*sx,dy*sy),k=e<2?.5:e<4?.22:kb;
    for(int y=0;y<N;y++)for(int x=0;x<N;x++){int i=y*N+x,X=x+dx,Y=y+dy,j=I(X,Y);float wx=X>=N?N:0,wy=Y>=N?N:Y<0?-N:0;
     float a=p[j*3]+wx-p[i*3],b=p[j*3+1]+wy-p[i*3+1],h=p[j*3+2]-p[i*3+2],l=sqrtf(a*a+b*b+h*h);float r=(l-L)/l*.5*k;if(l<L&&e<4)r*=.8;a*=r;b*=r;h*=r;d[i*3]+=a;d[i*3+1]+=b;d[i*3+2]+=h;d[j*3]-=a;d[j*3+1]-=b;d[j*3+2]-=h;}}
   for(int i=0;i<n*3;i++)p[i]+=d[i]*.55f;}}
 /* resample the height on the plane (points have slid sideways): splat with bilinear weights */
 double*H=calloc(n,8),*W=calloc(n,8);for(int y=0;y<N;y++)for(int x=0;x<N;x++){int i=y*N+x,j=I(x+1,y),k=I(x,y+1);for(int u=0;u<4;u++)for(int w=0;w<4;w++){double a=u/4.,b=w/4.;
   double jx=p[j*3]+(x+1>=N?N:0),ky=p[k*3+1]+(y+1>=N?N:0);double X=p[i*3]+a*(jx-p[i*3])+b*(p[k*3]-p[i*3]),Y=p[i*3+1]+a*(p[j*3+1]-p[i*3+1])+b*(ky-p[i*3+1]),Z=p[i*3+2]+a*(p[j*3+2]-p[i*3+2])+b*(p[k*3+2]-p[i*3+2]);
   int fx=floor(X),fy=floor(Y);double tx=X-fx,ty=Y-fy;for(int o=0;o<4;o++){int m=I(fx+(o&1),fy+(o>>1));double ww=((o&1)?tx:1-tx)*((o>>1)?ty:1-ty);H[m]+=ww*Z;W[m]+=ww;}}}
 float*o=malloc(n*4);for(int i=0;i<n;i++)o[i]=W[i]>0?H[i]/W[i]:p[i*3+2];FILE*f=fopen(v[8],"wb");fwrite(o,4,n,f);fclose(f);return 0;}
