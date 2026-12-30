# The end of "Mochi's New Year": fireworks and HAPPY NEW YEAR, drawn over the last confetti of the raw clip.
# Needs python3 with numpy, OpenCV and Pillow, ffmpeg, and the Montserrat font. Put the raw 20 s clip here as hat.mp4, then:
#   python3 new_year_ending.py     (makes tail.mp4)
#   ffmpeg -i hat.mp4 -i tail.mp4 -filter_complex "[0:v]trim=end_frame=414,setpts=PTS-STARTPTS,setsar=1,format=yuv420p,fade=t=in:st=0:d=0.6[a];[1:v]setsar=1,format=yuv420p[b];[a][b]concat=n=2:v=1[v]" -map "[v]" \
#     -c:v libx264 -preset veryfast -crf 16 -profile:v high -r 24 -pix_fmt yuv420p -movflags +faststart -an mochi_new_year.mp4
import numpy as np, cv2, subprocess, math
from PIL import Image, ImageDraw, ImageFont
W,H,FPS=1080,1920,24; START=17.25; N=int(8.25*FPS); rng=np.random.default_rng(7)
font=subprocess.check_output(['fc-match','-f','%{file}','Montserrat:style=ExtraBold']).decode()
print(font)
# lettering, three lines across the TV
mask=Image.new('L',(W,H)); d=ImageDraw.Draw(mask); y=600
for w in ('HAPPY','NEW','YEAR'):
    size=100
    while d.textlength(w,font=ImageFont.truetype(font,size+4))<(900 if w!='NEW' else 760) and size<262: size+=4
    f=ImageFont.truetype(font,size); b=d.textbbox((0,0),w,font=f)
    d.text(((W-(b[2]-b[0]))/2-b[0],y-b[1]),w,font=f,fill=255); y+=b[3]-b[1]+62
print('text bottom',y)
m=np.asarray(mask,np.float32)/255
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
g=np.clip((yy-600)/(y-660),0,1); band=0.5+0.5*np.cos(g*math.pi*6)      # light and dark gold, a sheen per line
gold=np.stack([255*np.ones_like(g),158+72*band,28+125*band],-1)
small=cv2.resize(m,(W//4,H//4),interpolation=cv2.INTER_AREA)
glow=cv2.resize(cv2.GaussianBlur(small,(0,0),9),(W,H))[...,None]*np.array([255,150,40],np.float32)*0.55
dark=1-0.8*cv2.resize(cv2.GaussianBlur(small,(0,0),4),(W,H))[...,None] # fireworks dimmed just behind the letters
edge=np.argwhere(m>0.9); tw=[(edge[rng.integers(len(edge))],rng.uniform(1.8,6.4),rng.uniform(14,34)) for _ in range(46)]
COL=[(255,190,70),(255,70,70),(90,150,255),(90,255,130),(220,90,255),(255,240,210),(255,120,190)]
# (when it bursts, x, y, size, colour)
B=[(0.75,540,420,1.25,0),(1.25,230,650,.9,2),(1.45,860,560,1.0,1),(1.95,540,330,1.3,5),(2.4,200,330,1.0,4),(2.65,880,1450,.95,3),(2.9,230,1500,1.0,0),(3.3,820,300,1.1,2),(3.65,540,1560,1.1,1),(4.0,250,420,1.05,6),(4.3,860,1500,1.0,4),(4.6,540,300,1.35,0),(4.9,190,1480,1.0,3),(5.15,890,420,1.0,1),(5.4,540,1600,1.15,5),(5.6,250,300,1.1,2),(5.75,840,280,1.1,0)]
P=[]
for t,x,yb,s,c in B:
    n=int(300*s); a=rng.uniform(0,2*math.pi,n); z=rng.uniform(-1,1,n); r=np.sqrt(1-z*z)*rng.uniform(.9,1.05,n)
    v=640*s; P.append(dict(t=t,x=x,y=yb,vx=np.cos(a)*r*v,vy=np.sin(a)*r*v,c=np.array(COL[c],np.float32),life=rng.uniform(1.1,1.9,n),tw=rng.uniform(0,6,n)))
def splat(buf,px,py,col,amp,big):
    ix=np.round(px).astype(int); iy=np.round(py).astype(int); R=2 if big else 1
    for dx in range(-R,R+1):
        for dy in range(-R,R+1):
            k=math.exp(-(dx*dx+dy*dy)/(1.6 if big else .8)); X=ix+dx; Y=iy+dy; ok=(X>=0)&(X<W)&(Y>=0)&(Y<H)
            np.maximum.at(buf,(Y[ok],X[ok]),(col*amp[ok,None]*k).astype(np.float32))
src=subprocess.Popen(['ffmpeg','-loglevel','error','-ss',str(START),'-i','hat.mp4','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
out=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','ultrafast','-crf','6','-pix_fmt','yuv420p','tail.mp4'],stdin=subprocess.PIPE)
buf=np.zeros((H,W,3),np.float32); black=np.zeros((H,W,3),np.uint8); SUB=9
def ease(a): a=min(max(a,0),1); return a*a*(3-2*a)
for i in range(N):
    raw=src.stdout.read(W*H*3); base=np.frombuffer(raw,np.uint8).reshape(H,W,3) if len(raw)==W*H*3 else black
    buf*=0.85
    for k in range(SUB):
        t=(i+k/SUB)/FPS
        for p in P:
            u=t-p['t']
            if -0.6<u<0:  # the rocket going up
                q=1+u/0.6; e=1-(1-q)**2; py=p['y']+(1-e)*min(700,H-p['y']+60)
                splat(buf,np.array([p['x']+3*math.sin(t*40)]),np.array([py]),np.array([255,215,150],np.float32),np.array([1.0]),True)
            elif 0<=u<1.95:
                dr=(1-np.exp(-2.6*u))/2.6*1.55; x=p['x']+p['vx']*dr; yp=p['y']+p['vy']*dr+95*u*u
                a=np.clip(1-u/p['life'],0,1)**.7; a=a*np.where(u>.7,.55+.45*np.sin(p['tw']+u*38),1); w=math.exp(-u*7)
                splat(buf,x,yp,p['c']*(1-w)+255*w,a,u<1.2)
    s4=cv2.resize(buf,(W//4,H//4),interpolation=cv2.INTER_AREA)
    bloom=cv2.resize(cv2.GaussianBlur(s4,(0,0),3),(W,H))*1.0+cv2.resize(cv2.GaussianBlur(s4,(0,0),14),(W,H))*1.3
    t=i/FPS; fw=buf*1.75+bloom*1.5
    a=ease((t-1.7)/.55); fl=1+1.3*math.exp(-max(t-1.75,0)*4)
    if a>0:
        fw=fw*(1-a+a*dark); sweep=np.exp(-((xx+0.5*yy-((t-2.6)%2.6)*1500+0)/70)**2)[...,None]
        pulse=.88+.12*math.sin(t*5)
        L=(gold+sweep*120)*m[...,None]*fl; fw=fw*(1-a*m[...,None])+a*(L+glow*(1-m[...,None])*fl*pulse)
        for (py,px),tt,sz in tw:
            q=(t-tt)/.45
            if 0<q<1:
                r=sz*math.sin(q*math.pi); ln=int(r*1.6)+1
                for o in range(-ln,ln+1):
                    v=255*(1-abs(o)/ln)**2
                    for (Y,X) in ((py+o,px),(py,px+o),(py+o,px+1),(py+1,px+o)):
                        if 0<=Y<H and 0<=X<W: fw[Y,X]=np.maximum(fw[Y,X],v)
    f=base.astype(np.float32)+fw; f*=1-ease((t-6.7)/1.1)
    out.stdin.write(np.clip(f,0,255).astype(np.uint8).tobytes())
    if i%24==0: print(i,flush=True)
out.stdin.close(); out.wait(); print('done')
