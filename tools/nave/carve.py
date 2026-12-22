#!/usr/bin/env python3
"""Carved stone for the interface: the rose window, lancets, arcade, cornice and stone surface, as lit relief.
Openings are drawn as masks; the stone height comes from the distance to the nearest opening, then it is lit from the upper left,
the way the nave is. Over glass the images hold only shadow, lead and grime, so the page can put any colour behind them.
usage: carve.py OUT_DIR"""
import numpy as np, cv2, sys
from PIL import Image
OUT=sys.argv[1]; rng=np.random.default_rng(7)
def noise(h,w,scales,wrap=False):
    o=np.zeros((h,w),np.float32); t=0
    for s,a in scales:
        g=rng.random((max(2,int(np.ceil(h/s))),max(2,int(np.ceil(w/s))))).astype(np.float32)
        if wrap: g=np.pad(g,((2,2),(2,2)),mode='wrap'); k=cv2.resize(g,(int(g.shape[1]*s),int(g.shape[0]*s)),interpolation=cv2.INTER_CUBIC); q=int(2*s); k=k[q:q+h,q:q+w]
        else: k=cv2.resize(g,(w,h),interpolation=cv2.INTER_CUBIC)
        o+=a*(k-.5); t+=a
    return o/t
L=np.array([-.46,-.62,.64]); L=L/np.linalg.norm(L)
def light(h,px,alb,soft=1.0):
    """h: height in units, px: pixels per unit -> stone light 0..~1.4"""
    gy,gx=np.gradient(h.astype(np.float32)); gx*=px; gy*=px
    n=1/np.sqrt(gx*gx+gy*gy+1); d=np.clip((-gx*L[0]-gy*L[1]+L[2])*n,0,1)
    ao=1.0
    for s,a in ((1.2,.34),(4,.22),(11,.10)): ao=ao-a*np.clip((cv2.GaussianBlur(h.astype(np.float32),(0,0),s*px)-h)/s,-.25,1.2)
    # cast shadow, marched toward the light
    sh=np.ones_like(h,np.float32); H,W=h.shape
    for i in range(1,15):
        t=i*.42; M=np.float32([[1,0,-L[0]/L[2]*t*px*.9],[0,1,-L[1]/L[2]*t*px*.9]]); q=cv2.warpAffine(h.astype(np.float32),M,(W,H),borderMode=cv2.BORDER_REPLICATE); sh=np.minimum(sh,1-np.clip((q-h-t*.95)*1.6,0,1))
    sh=cv2.GaussianBlur(sh,(0,0),.35*px)
    return alb*np.clip(ao,.12,1.15)*(.30+.92*d*(.25+.75*sh))
def tone(v,night):
    if night:
        k=np.clip(v/.80,0,2.2)**1.7*.50; k=k/(1+k*.55); return np.array([6,9,22])/255+k[...,None]*np.array([116,134,184])/255
    s=1-np.exp(-1.25*np.clip(v/.86,0,2.4)**1.55); lo,hi=np.array([84,94,114])/255,np.array([252,251,246])/255; return lo+(hi-lo)*np.clip(s,0,1)[...,None]
def finish(name,stone,cover,shade,down,q=86):
    """cover: 1 where stone; shade: darkness over glass 0..1"""
    for m,nt in (('night',1),('day',0)):
        rgb=tone(stone,nt); c=cover[...,None]; al=np.clip(cover+(1-cover)*shade,0,1)
        rgbp=rgb*c+np.array([2,4,14])/255*(1-c)*shade[...,None]        # premultiplied
        im=np.dstack([rgbp,al]).astype(np.float32); h,w=al.shape; im=cv2.resize(im,(w//down,h//down),interpolation=cv2.INTER_AREA)
        a=im[...,3:]; o=np.dstack([np.where(a>1e-4,im[...,:3]/np.maximum(a,1e-4),0),a]); Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8),'RGBA').save(f'{OUT}/{name}-{m}.webp',quality=q,method=6,alpha_quality=88)
def dist(mask,px): return cv2.distanceTransform((mask>0).astype(np.uint8),cv2.DIST_L2,5)/px
def roll(d,w,h): return h*np.sqrt(np.clip(1-(1-np.clip(d/w,0,1))**2,0,1))
def bump(x,c,r,h): return h*np.sqrt(np.clip(1-((x-c)/r)**2,0,1))
def relief(op,px,extra=None,depth=2.4,w=1.5):
    d=dist(1-op,px); h=roll(d,w,depth)
    if extra is not None: h=h+extra*np.clip(d/.8,0,1)
    return h,d
def glassshade(op,px,lead=None,reach=2.6):
    din=dist(op,px); s=.62*np.exp(-din/ .75)+.20*np.exp(-din/reach)
    H,W=op.shape; st=(1-op).astype(np.float32); M=np.float32([[1,0,1.5*px],[0,1,2.0*px]]); sh=cv2.GaussianBlur(cv2.warpAffine(st,M,(W,H),borderValue=1),(0,0),.7*px); s=s+.42*sh
    s=s+.30*np.clip(noise(H,W,((9*px,1),(3.2*px,.8),(.8*px,.5)))*1.6+.12,0,1)
    if lead is not None: s=np.maximum(s,lead)
    return np.clip(s,0,.96)

# ---------- rose ----------
def rose():
    px=8; N=400*px; yy,xx=np.mgrid[0:N,0:N].astype(np.float32); X=(xx+.5)/px-200; Y=(yy+.5)/px-200; r=np.hypot(X,Y); a=(np.degrees(np.arctan2(Y,X))+450)%360
    br={19,26,44,46,51}; gap=2.6; w=(360-gap*(len(br)+1))/73; a0=[]; t=gap/2
    for b in range(73):
        if b in br: t+=gap
        a0.append(t); t+=w
    a0=np.array(a0); mid=a0+w/2; idx=np.clip(np.searchsorted(np.r_[a0,360],a.ravel(),side='right')-1,0,72).reshape(a.shape)
    da=np.radians(a-mid[idx]); s=np.abs(r*np.sin(da)); c=r*np.cos(da); half=np.radians(w/2)*r; rib=.62+(r-66)*.0045
    hw=half-rib; HB=np.radians(w/2)*150-1.0                             # half width where the pointed head springs
    head=np.hypot(s+HB*.62,c-152)-HB*1.62; op=((r>67.2)&(s<hw)&((c<152)|(head<0)))
    rd=np.hypot(s,c-183); op|=rd<5.3; op|=r<59
    op=op.astype(np.uint8)
    ex=bump(r,192.3,1.9,2.2)+bump(r,197.0,2.6,3.4)-bump(r,194.4,.9,1.0)+bump(r,168.6,1.5,1.7)+bump(r,175.4,1.1,1.2)-.8*bump(r,172,2.0,1.0)+bump(r,63.1,2.5,2.6)+bump(rd,6.9,1.1,1.0)
    h,d=relief(op,px,ex,2.3,1.25); 
    alb=.86+.42*noise(N,N,((60*px,.8),(14*px,.8),(3*px,.6),(.7*px,.5)))
    jo=np.min(np.abs((a[...,None]-np.arange(0,360,30)+180)%360-180),-1)*np.pi/180*r; alb*=1-.30*np.exp(-(jo/.28)**2)*(r>176)
    st=light(h,px,alb)
    lead=np.zeros_like(r)
    for R in (84,103,123,144): lead=np.maximum(lead,.95*np.clip(1.25-np.abs(r-R)/.55,0,1))
    sh=glassshade(op,px,lead); sh=np.where(r<59.5,.18*np.exp(-(60-r)/4)+.55*np.exp(-(60-r)/1.0),sh)
    cover=cv2.GaussianBlur((1-op).astype(np.float32),(0,0),.8); out=np.clip((199.4-r)*px/2,0,1); cover*=out; sh=sh*out
    finish('rose',st,cover,sh,3,78)
# ---------- lancet ----------
def lancet():
    px=14; W,H=60*px,130*px; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); X=np.abs((xx+.5)/px-30); Y=(yy+.5)/px
    def sd(hw,sp,top):
        q=sp-top; R=(q*q+hw*hw)/(2*hw); return np.where(Y>sp,X-hw,np.hypot(X+R-hw,Y-sp)-R)
    dout=sd(29.6,40,1); din=sd(21.5,41,12.5); op=(din<0)&(Y<123)
    # cusps make the head a trefoil
    for cx,cy,rr in ((12.4,33.5,4.4),): op&=~(np.hypot(X-21.8,Y-37.5)<5.2)
    op=op.astype(np.uint8); e=-dout
    ex=bump(e,2.2,2.0,2.4)-bump(e,4.7,.9,.8)+bump(Y,126.6,2.6,1.8)*(dout<0)
    h,d=relief(op,px,ex,2.4,1.5); st=light(h,px,.88+.42*noise(H,W,((30*px,.8),(8*px,.8),(2*px,.6),(.5*px,.5))))
    lead=np.zeros((H,W),np.float32); Xs=(xx+.5)/px-30
    for k in range(5):
        cy=126-23*(k+1)+11.5; R=np.hypot(Xs,Y-cy); lead=np.maximum(lead,.96*np.clip(1.4-np.abs(R-9.2)/.7,0,1)); lead=np.maximum(lead,.9*np.clip(1.3-np.abs(Y-(cy+11.5))/.6,0,1)); lead=np.maximum(lead,.8*np.clip(1.2-np.abs(Xs)/.45,0,1)*(R>9.2)); lead=np.maximum(lead,.8*np.clip(1.2-np.abs(Y-cy)/.45,0,1)*(R>9.2))
    sh=glassshade(op,px,lead,3.2); out=np.clip(-dout*px/2,0,1)*(Y<129.8); cover=cv2.GaussianBlur((1-op).astype(np.float32),(0,0),1)*out
    finish('lancet',st,cover,sh*out,3,86)
# ---------- arcade band (repeats sideways) ----------
def arcade():
    px=16; TW=34; W,H=TW*px,46*px; yy,xx=np.mgrid[0:H,0:3*W].astype(np.float32); Y=(yy+.5)/px; x=((xx+.5)/px)%TW-TW/2; X=np.abs(x)
    hw,sp,tp=12.4,22.5,7.4; q=sp-tp; R=(q*q+hw*hw)/(2*hw); dd=np.where(Y>sp,X-hw,np.hypot(X+R-hw,Y-sp)-R); op=(dd<0)&(Y<40.5)
    op&=~(np.hypot(X-11.9,Y-18.6)<2.7)                                      # cusps
    Xc=TW/2-X; tri=np.minimum.reduce([np.hypot(Xc,Y-9.3),np.hypot(Xc-1.75,Y-12.2),np.hypot(Xc+1.75,Y-12.2)]); op|=tri<1.55   # trefoil in the spandrel
    op=op.astype(np.uint8); shaft=np.where((Y>25.5)&(Y<38),bump(Xc,0,2.7,3.0),0); cap=np.where((Y>22.4)&(Y<=25.6),bump(Xc,0,5.2,3.2)+.6*bump(Y,23.2,.8,1.4),0); base=np.where((Y>=38)&(Y<40.5),bump(Xc,0,4.6,3.0),0)
    hood=bump(dd,2.1,1.25,1.7)*(Y<sp)
    d=dist(1-op,px); h=roll(d,1.3,2.0)+hood; col=(Y>22.4)&(Y<40.5); h=np.where(col,np.maximum(shaft,np.maximum(cap,base)),h)
    h=np.maximum(h,np.where(Y<5.6,bump(Y,1.9,1.9,3.6)+bump(Y,4.6,1.0,2.6),0)); h=np.maximum(h,np.where(Y>40.3,2.2+bump(Y,43.2,2.7,2.0),0))
    co=(1-op).astype(bool); co&=~(col&(Xc>2.7)&(Y>25.6)&(Y<38)); co=co.astype(np.uint8)
    st=light(h,px,.9+.34*np.tile(noise(H,W,((9*px,.8),(2.5*px,.6),(.6*px,.5)),True),(1,3))); sh=glassshade(1-co,px,None,4)
    cover=cv2.GaussianBlur(co.astype(np.float32),(0,0),1); s=slice(W,2*W); finish('arcade',st[:,s],cover[:,s],sh[:,s],4,88)
# ---------- cornice with ballflowers ----------
def cornice():
    px=20; TW=22; W,H=TW*px,13*px; yy,xx=np.mgrid[0:H,0:3*W].astype(np.float32); Y=(yy+.5)/px; x=((xx+.5)/px)%TW-TW/2; r=np.hypot(x,Y-6.6); t=np.arctan2(Y-6.6,x)
    h=bump(Y,1.4,1.5,2.6)+bump(Y,11.4,1.5,2.4)-1.4*np.sqrt(np.clip(1-((Y-6.6)/3.6)**2,0,1))+1.4
    ball=np.sqrt(np.clip(2.7**2-r*r,0,None))*1.15; cut=.75*np.clip(1-np.abs(r-1.25)/.42,0,1)+.5*np.clip(1-np.abs(np.sin(1.5*t+.8))*r/.5,0,1)*(r<2.4)*(r>1.2); h=np.maximum(h,ball+.5*(r<2.7)-cut*(r<2.6))
    st=light(h,px,.9+.3*np.tile(noise(H,W,((6*px,.8),(1.5*px,.6),(.4*px,.4)),True),(1,3))); s=slice(W,2*W); o=np.ones_like(st); finish('cornice',st[:,s],o[:,s],o[:,s]*0,5,90)
# ---------- plain dressed stone (tiles both ways) ----------
def slab():
    n=512; f=noise(n,n,((128,1),(48,.8),(12,.4),(4,.35),(1.6,.3)),True); h=f*.30; h=np.tile(h,(3,3)); st=light(h,3,.95+.34*np.tile(f,(3,3)))[n:2*n,n:2*n]
    for m,nt in (('night',1),('day',0)):
        c=tone(st*(.62 if nt else 1.12),nt); Image.fromarray((np.clip(c,0,1)*255).astype(np.uint8)).save(f'{OUT}/slab-{m}.webp',quality=72,method=6)
# ---------- app icon: a fifteen-light rose, three lights to a family, glazed ----------
def icon():
    px=5; N=400*px; yy,xx=np.mgrid[0:N,0:N].astype(np.float32); X=(xx+.5)/px-200; Y=(yy+.5)/px-200; r=np.hypot(X,Y); a=(np.degrees(np.arctan2(Y,X))+450)%360; w=24; idx=(a//w).astype(int)
    da=np.radians(a-(idx+.5)*w); s=np.abs(r*np.sin(da)); c=r*np.cos(da); half=np.tan(np.radians(w/2))*c-4.2; HB=half[N//2,int(N*.5+128*px)] if 0 else 23.0
    op=(r>60)&(s<half)&((c<128)|(np.hypot(s+HB*.35,c-128)<HB*1.35)); op|=r<42
    a2=(a+w/2)%w-w/2; rd=np.hypot(r*np.sin(np.radians(a2)),r*np.cos(np.radians(a2))-161); op|=rd<9; op=op.astype(np.uint8)
    ex=bump(r,51,6,6)+bump(r,181,5,6)+bump(r,170.5,.01,0)+bump(rd,12.5,2.6,2.4); h=roll(dist(1-op,px),4,5.5)+ex*np.clip(dist(1-op,px)/2,0,1); h[r>187]=0
    st=light(h/1.6,px*1.6/1.6,.9+.3*noise(N,N,((60*px,.8),(14*px,.8),(3*px,.6)))); v=tone(st*1.05,0)*.94
    G=np.array([[243,182,47],[47,168,98],[149,96,230],[228,44,64],[75,156,247]])/255.; g=G[np.clip(idx//3,0,4)]; k=np.clip((r-60)/90,0,1)[...,None]; q=(.72+.5*rng.random(15))[idx][...,None]
    glass=np.clip(g*(1.18-.45*k)*np.clip(q,.8,1.15)+.10,0,1); glass=np.where((r<50)[...,None],np.array([.13,.27,.70])+np.clip(1-r/46,0,1)[...,None]*.32,glass); glass=np.where((rd<10)[...,None],np.array([.10,.20,.55]),glass)
    sh=np.clip(glassshade(op,px,None,8)*.8,0,1)[...,None]; o=cv2.GaussianBlur((1-op).astype(np.float32),(0,0),1.2)[...,None]; im=v*o+glass*(1-sh)*(1-o)
    y=np.clip((187-r)*px/2,0,1)[...,None]; bg=np.array([16,24,58])/255*(1.25-.5*np.clip(r/280,0,1))[...,None]; bg=bg*(1-.55*np.exp(-np.clip(np.hypot(X-3,Y-7)-184,0,None)/9))[...,None]; im=im*y+bg*(1-y)
    im=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8))
    for n_,z in (('icon-512',512),('icon-192',192),('apple-touch-icon',180)): im.resize((z,z),Image.LANCZOS).save(f'{OUT}/../icons/{n_}.png',optimize=False)
for f in (rose,lancet,arcade,cornice,slab,icon): f(); print(f.__name__)
