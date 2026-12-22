// Gothic nave, ray-marched. usage: nave W H focal(xW) horizon(0..1 from top) samples out.raw   -> float32 x4: stone light, glass light, glass hue id, haze
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
typedef float F; typedef struct{F x,y,z;} V;
#define BAY 6.0f
#define ZE 48.0f
static inline F mx(F a,F b){return a>b?a:b;} static inline F mn(F a,F b){return a<b?a:b;}
static inline F cl(F a,F l,F h){return a<l?l:a>h?h:a;}
static inline F arch(F c,F y,F hw,F ys,F h){c=fabsf(c);F R=(h*h+hw*hw)/(2*hw);return y<ys?c-hw:hypotf(c+R-hw,y-ys)-R;}
static inline F box2(F a,F b,F ha,F hb){F p=fabsf(a)-ha,q=fabsf(b)-hb;return hypotf(mx(p,0),mx(q,0))+mn(mx(p,q),0);}
static inline F foil(F a,F b,int n,F r,F lobe){F t=atan2f(b,a),s=6.2831853f/n;t=t-s*roundf(t/s);F R=hypotf(a,b);return mn(hypotf(R*cosf(t)-r,R*sinf(t))-lobe,R-r);}
// 2D openings (negative inside)
static F clere(F c,F y){F l=mx(arch(fabsf(c)-.93f,y,.80f,15.0f,1.45f),13.25f-y);F f=foil(c,y-16.95f,4,.40f,.36f);return mn(l,f);}
static F aislew(F c,F y){F l=mx(arch(fabsf(c)-.62f,y,.50f,5.6f,.95f),2.3f-y);F f=foil(c,y-7.0f,4,.26f,.24f);return mn(l,f);}
static F rosew(F x,F y){F b=y-14.2f,R=hypotf(x,b),t=atan2f(b,x),s=6.2831853f/12;F tt=t-s*roundf(t/s);F u=R*cosf(tt),v=fabsf(R*sinf(tt));
  F d=foil(x,b,6,.42f,.30f);                                  // eye
  F pet=mx(mx(v-(u*.225f-.07f),1.05f-u),hypotf(u-2.15f,v)-.5f*1.0f); pet=mn(pet,mx(mx(v-(u*.225f-.07f),1.05f-u),u-2.2f)); d=mn(d,pet);
  F t2=t+s/2;t2=t2-s*roundf(t2/s); d=mn(d,hypotf(R*cosf(t2)-2.62f,R*sinf(t2))-.22f); 
  F s3=s/2,t3=t-s3*roundf(t/s3); d=mn(d,hypotf(R*cosf(t3)-3.25f,R*sinf(t3))-.29f); return d;}
static F endl(F x,F y){F c=x-1.35f*cl(roundf(x/1.35f),-2,2);return mx(arch(c,y,.50f,8.2f,1.0f),3.2f-y);}
static __thread int SH=0;
static F map(V p){
  F x=fabsf(p.x),y=p.y,z=p.z; F u=fabsf(z-BAY*roundf(z/BAY)),c=BAY/2-u; F d=y;               // floor
  // main wall
  F wall=fabsf(x-6.15f)-.85f, dep=x-5.3f;
  F a0=arch(c,y,1.95f,5.9f,2.75f);
  F op=a0; op=mn(op,mx(a0-.24f,dep-.42f)); op=mn(op,mx(a0-.46f,dep-.20f));
  // gallery: four pointed openings a bay, in two orders
  F gc=c-0.0f; F q=1.18f; F gi=fabsf(gc)-.59f; gi=gi-q*cl(roundf(gi/q),0,1);
  F g=mx(arch(gi,y,.40f,10.75f,.85f),9.75f-y); op=mn(op,mx(g,dep-.75f)); op=mn(op,mx(g-.09f,dep-.12f));
  F w=clere(c,y); F rec=mx(arch(c,y,1.98f,15.35f,3.1f),13.0f-y); if(SH)w=mx(rec,fabsf(c-0)<.10f?.10f-fabsf(c):-9);
  op=mn(op,w); op=mn(op,mx(rec,dep-.45f));
  wall=mx(wall,-op); d=mn(d,wall);
  // colonnettes in the gallery
  {F k=fabsf(gc)-0.0f;k=k-q*roundf(k/q);if(fabsf(c)<2.6f)d=mn(d,mx(hypotf(k,dep-.10f)-.07f,fabsf(y-10.2f)-.55f));}
  // rolls following the arcade arch
  F ab=mx(a0,-20); d=mn(d,hypotf(ab-.12f,dep-.42f)-.085f); d=mn(d,hypotf(ab-.35f,dep-.20f)-.085f); d=mn(d,hypotf(ab-.56f,dep)-.075f);
  d=mn(d,mx(hypotf(rec-.02f,dep)-.075f,13.0f-y));
  // clustered pier
  {F X=x-6.15f,R=hypotf(X,u),t=atan2f(u,X),s=6.2831853f/8;F tt=t-s*roundf(t/s);
   F core=R-.74f, sh=hypotf(R*cosf(tt)-.80f,R*sinf(tt))-.165f; F t2=t+s/2;t2=t2-s*roundf(t2/s); sh=mn(sh,hypotf(R*cosf(t2)-.79f,R*sinf(t2))-.085f);
   F P=mn(core,sh); P=mx(P,y-6.0f);
   F cap=mx(R-(.92f+.30f*cl((y-5.45f)/.5f,0,1)-.05f*cosf(16*t)*cl((y-5.4f)/.2f,0,1)*cl((6.0f-y)/.15f,0,1)),fabsf(y-5.75f)-.30f)*.7f; 
   F ab2=mx(mx(fabsf(X),u)*.75f+(fabsf(X)+u)*.35f-1.16f,fabsf(y-6.12f)-.09f); F base=mx(R-(1.22f-.22f*cl(y/.55f,0,1)),y-.55f)*.8f; F pl=mx(mx(mx(fabsf(X),u),(fabsf(X)+u)*.7071f)-1.28f,y-.22f);
   P=mn(P,mn(mn(cap,ab2),mn(base,pl))); P=mn(P,hypotf(R-.94f,y-5.38f)-.06f); d=mn(d,P);}
  // vault shafts, three to a pier, from the floor to the springing
  {F s1=hypotf(dep+.10f,u)-.155f, s2=hypotf(dep-.02f,u-.27f)-.115f; F S=mx(mn(s1,s2),y-14.0f);
   F k=cl((y-13.45f)/.45f,0,1); F cp=mx(hypotf(dep+.02f,u*.8f)-(.27f+.24f*k),fabsf(y-13.8f)-.35f)*.75f; S=mn(S,cp); S=mn(S,mx(mx(fabsf(dep)-.44f,u-.52f),fabsf(y-14.2f)-.07f));
   F rg=9.2f; S=mn(S,mx(hypotf(dep+.04f,u*.75f)-.33f,fabsf(y-rg)-.09f)); d=mn(d,S);}
  // string courses
  d=mn(d,box2(dep,y-9.2f,.16f,.09f)-.03f); d=mn(d,box2(dep,y-12.75f,.18f,.10f)-.03f);
  // vault
  if(y>9.0f&&z<ZE+1){F T=arch(x,y,5.3f,14.0f,6.3f),L=arch(c,y,3.0f,14.0f,6.3f),m=mn(T,L);
    F sv=y<14?9.0f:mx(-m,0); if(y<14)sv=mx(14.0f-y,.0f)+mx(5.3f-x,3.0f-c)*.7f+.05f; if(x>5.35f)sv=9; d=mn(d,sv*.85f);
    if(y>13.9f&&x<5.6f){F rb=hypotf((T-L)*.62f,m)-.135f; F r2=hypotf((T-L)*.62f,m+.10f)-.075f; d=mn(d,mn(rb,r2)*.8f);
      F tr=mn(hypotf(mx(u-.14f,0),T)-.14f,hypotf(u,T+.17f)-.09f); d=mn(d,tr*.9f);
      F cr=20.3f; d=mn(d,hypotf(x,y-cr)-.10f); d=mn(d,mx(hypotf(c,y-cr)-.10f,x-5.3f)); d=mn(d,(sqrtf(x*x+c*c+(y-cr)*(y-cr))-.36f));}}
  // aisle: roof with ribs, outer wall
  if(x>6.6f){F X=x-9.1f; F T=arch(X,y,2.1f,6.2f,2.5f),L=arch(c,y,2.9f,6.2f,2.5f),m=mn(T,L); F top=mx(mx(-m,6.2f-y),y-9.6f); if(y>9.0f)top=mn(top,mx(fabsf(y-9.3f)-.3f,6.9f-x)); d=mn(d,top*.85f);
    if(y>6.1f&&y<9)d=mn(d,(hypotf((T-L)*.62f,m)-.12f)*.8f);
    F ow=mx(fabsf(x-11.7f)-.5f,y-9.6f); F wo=aislew(c,y),wr=mx(arch(c,y,1.35f,5.8f,1.9f),2.0f-y); ow=mx(ow,-mn(wo,mx(wr,x-11.55f))); d=mn(d,ow);
    d=mn(d,mx(hypotf(x-11.2f,u)-.26f,y-6.2f)); }
  // end wall
  {F ew=mx(fabsf(z-ZE-.6f)-.6f,x-6.0f); F o=mn(rosew(p.x,y),endl(p.x,y)); F rr=hypotf(x,y-14.2f)-3.72f; o=mn(o,mx(rr,z-ZE-.3f)); ew=mx(ew,-o); d=mn(d,ew);
   d=mn(d,hypotf(rr,z-ZE)-.12f); d=mn(d,box2(y-9.95f,z-ZE,.1f,.18f));}
  return d;
}
static inline int outside(V p){F x=fabsf(p.x);return (x>7.05f&&p.y>9.7f)||x>12.3f||p.z>ZE+1.25f||p.y>21.5f;}
static F march(V o,V r,F tmax,int*sky){F t=.02f;*sky=0;for(int i=0;i<260;i++){V p={o.x+r.x*t,o.y+r.y*t,o.z+r.z*t};if(outside(p)){*sky=1;return t;}F d=map(p);if(d<.0009f*t+.0006f)return t;t+=d*.82f;if(t>tmax)break;}return t;}
static F shadow0(V o,V l){F t=.05f,k=1;for(int i=0;i<240;i++){V p={o.x+l.x*t,o.y+l.y*t,o.z+l.z*t};if(outside(p))return k;F d=map(p);if(d<.002f)return 0;k=mn(k,20*d/t);t+=mx(d*.5f,.02f);}return 0;}
static F shadow(V o,V l){SH=1;F r=shadow0(o,l);SH=0;return r;}
static V nrm(V p,F e){V n;n.x=map((V){p.x+e,p.y,p.z})-map((V){p.x-e,p.y,p.z});n.y=map((V){p.x,p.y+e,p.z})-map((V){p.x,p.y-e,p.z});n.z=map((V){p.x,p.y,p.z+e})-map((V){p.x,p.y,p.z-e});F l=1/(sqrtf(n.x*n.x+n.y*n.y+n.z*n.z)+1e-9f);return (V){n.x*l,n.y*l,n.z*l};}
static F hsh(int a,int b,int c){unsigned h=a*374761393u+b*668265263u+c*2147483647u;h=(h^(h>>13))*1274126177u;h^=h>>16;return (h&0xffffff)/(F)0xffffff;}
static F noise(V p){int a=floorf(p.x),b=floorf(p.y),c=floorf(p.z);F x=p.x-a,y=p.y-b,z=p.z-c;x=x*x*(3-2*x);y=y*y*(3-2*y);z=z*z*(3-2*z);F r=0;for(int i=0;i<8;i++)r+=hsh(a+(i&1),b+(i>>1&1),c+(i>>2))*((i&1)?x:1-x)*((i>>1&1)?y:1-y)*((i>>2)?z:1-z);return r;}
static F stone(V p,V n){F f=.5f*noise((V){p.x*1.3f,p.y*1.3f,p.z*1.3f})+.3f*noise((V){p.x*4,p.y*4,p.z*4})+.2f*noise((V){p.x*13,p.y*13,p.z*13});F a=.74f+.42f*f;
  if(p.y>.05f){F h=.52f;F r=p.y/h;int row=floorf(r);F e=fabsf(r-roundf(r))*h;F s=(fabsf(n.x)>fabsf(n.z)?p.z:p.x)/1.05f+.5f*(row&1);F e2=fabsf(s-roundf(s))*1.05f;if(fabsf(n.y)<.75f)a*=1-.26f*expf(-e*e*2600)-.20f*expf(-e2*e2*2600)*(p.y>6||fabsf(p.x)>11);a*=.93f+.14f*hsh(row,(int)floorf(s),fabsf(n.x)>.5f);}
  else{F s=1.0f;F X=(p.x+p.z)*.7071f/s,Z=(p.x-p.z)*.7071f/s;int c=((int)floorf(X)+(int)floorf(Z))&1;F e=mn(fabsf(X-roundf(X)),fabsf(Z-roundf(Z)))*s;a*=(c?.80f:1.0f)*(1-.4f*expf(-e*e*3000));}
  return a;}
static V L={.58f,.76f,.27f};
static F light(V p,V n){V o={p.x+n.x*.015f,p.y+n.y*.015f,p.z+n.z*.015f};F ao=0,w=1;for(int i=1;i<=6;i++){F h=.05f*i*i*.75f;V q={p.x+n.x*h,p.y+n.y*h,p.z+n.z*h};ao+=w*mx(h-map(q),0)/h;w*=.82f;}ao=cl(1-ao*.27f,0,1);ao=ao*ao;
  F nd=n.x*L.x+n.y*L.y+n.z*L.z;F s=nd>0?nd*shadow(o,L):0;
  F side=.5f+.5f*(p.x>0?-n.x:n.x);                         // light from the clerestory opposite
  F up=.35f+.65f*cl(p.y/15,0,1);F amb=(.16f+.34f*side*up+.12f*mx(n.y,0)+.10f*mx(-n.z,0))*ao;
  if(fabsf(p.x)>6.95f&&p.y<9.7f)amb*=1.15f;
  return stone(p,n)*(amb+1.9f*s);}
static F pat(F a,F b,int*id){F k=.30f;int i=floorf(a/k),j=floorf(b/k);*id=(int)(hsh(i,j,7)*4.99f);F e=mn(fabsf(a/k-roundf(a/k)),fabsf(b/k-roundf(b/k)))*k;return (.55f+.6f*hsh(i,j,3))*(1-.75f*expf(-e*e*5000));}
int main(int c,char**v){int W=atoi(v[1]),H=atoi(v[2]);F foc=atof(v[3])*W,hor=atof(v[4])*H;int S=atoi(v[5]);F ln=1/sqrtf(L.x*L.x+L.y*L.y+L.z*L.z);L.x*=ln;L.y*=ln;L.z*=ln;
 float*o=calloc((size_t)W*H*4,4);V C={0,2.7f,-1.4f};
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){F a=0,g=0,id=0,hz=0,ga=0;for(int s=0;s<S;s++){F ox=S==1?.5f:(s%2)*.5f+.25f,oy=S==1?.5f:(s/2%2)*.5f+.25f;V r={(i+ox-W*.5f)/foc,(hor-(j+oy))/foc,1};F l=1/sqrtf(r.x*r.x+r.y*r.y+1);r.x*=l;r.y*=l;r.z*=l;
  int sky;F t=march(C,r,90,&sky);V p={C.x+r.x*t,C.y+r.y*t,C.z+r.z*t};
  if(sky){int q=0;F e;if(p.z>ZE+1)e=pat(p.x*1.4f,p.y*1.4f,&q);else e=pat(p.z,p.y,&q);g+=e*(p.x>0?1.25f:.95f);id+=q*e;ga+=e;}
  else{V n=nrm(p,.0012f*t+.0008f);F b=light(p,n);if(p.y<.02f){V rr={r.x,-r.y,r.z};V oo={p.x,.02f,p.z};int k2;F t2=march(oo,rr,70,&k2);V p2={oo.x+rr.x*t2,oo.y+rr.y*t2,oo.z+rr.z*t2};F rf=k2?.9f:light(p2,nrm(p2,.004f));F fr=.10f+.5f*powf(1-fabsf(r.y),5);b=b*(1-fr)+rf*fr*.8f;}a+=b;}
  // sunlit haze
  F te=mn(t,60),jt=hsh(i,j,s+11);int M=S>1?9:30;F h=0;for(int k=0;k<M;k++){F tt=te*(k+jt)/M;V q={C.x+r.x*tt,C.y+r.y*tt,C.z+r.z*tt};h+=shadow(q,L);}hz+=h/M*te;}
  float*q=o+4*((size_t)j*W+i);q[0]=a/S;q[1]=g/S;q[2]=ga>0?id/ga:0;q[3]=hz/S;}
 FILE*f=fopen(v[6],"wb");fwrite(o,4,(size_t)W*H*4,f);fclose(f);}
