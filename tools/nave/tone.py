import numpy as np,sys,cv2
from PIL import Image
def load(f,W,H): return np.fromfile(f,np.float32).reshape(H,W,4)
def tone(f,W,H,out):
    d=load(f,W,H);a,g,i,h=[d[...,k] for k in range(4)]
    h=cv2.bilateralFilter(cv2.GaussianBlur(h,(0,0),W/500),9,3,W/180)
    glow=cv2.GaussianBlur(g,(0,0),W/70)*.8+cv2.GaussianBlur(g,(0,0),W/220)*.5
    L=a/(a+.42); hz=h/26; m=np.clip(g*3,0,1)[...,None]
    hues=np.array([[70,110,215],[190,45,60],[215,165,70],[95,80,190],[60,130,150]],float)/255
    col=hues[np.clip(np.round(i),0,4).astype(int)]
    yy=np.linspace(0,1,H)[:,None]
    hz=1-np.exp(-h/9)
    # night: moonlight through the clerestory, deep shadow, glass still faintly alive
    v=np.clip(a/.55,0,2.2)
    k=(v**1.35)*.50; k=k/(1+k*.62)
    n=np.array([4,7,18])/255+k[...,None]*np.array([92,116,176])/255+hz[...,None]*np.array([52,70,122])/255*.62+np.clip(glow,0,.6)[...,None]*np.array([70,84,150])/255*.35
    n=n*(1-m*.9)+col*np.clip(g,0,1.3)[...,None]*.70*m
    # day: pale limestone; shadow does the drawing, sun lifts to near white
    v=np.clip(a/.50,0,2.4); s=1-np.exp(-1.55*v**1.05)
    lo,hi=np.array([112,122,140])/255,np.array([246,246,242])/255
    y=lo+(hi-lo)*np.clip(s,0,1)[...,None]; y=y+(np.array([252,250,244])/255-y)*np.clip(hz*.55,0,.75)[...,None]; y=y+(1-y)*np.clip(glow*.3,0,.5)[...,None]
    y=y*(1-m*.85)+(.45+.55*(1-(1-col)*.62))*m*.85
    for nm,x in (('night',n),('day',y)):
        x=np.clip(x,0,1)*255+np.random.default_rng(1).normal(0,.8,x.shape); Image.fromarray(np.clip(x,0,255).astype(np.uint8)).save(f'{out}-{nm}.png')
tone(sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4])
