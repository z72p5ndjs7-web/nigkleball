import numpy as np, random
from PIL import Image, ImageDraw, ImageFont, features
random.seed(7); rng=np.random.default_rng(7)
W,H,K=640,720,2                     # blocks, pixels per block
def noise(s,a):
    g=rng.random((H//s+3,W//s+3)); im=Image.fromarray((g*255).astype('uint8')).resize(((W//s+3)*s,(H//s+3)*s),Image.BICUBIC)
    return (np.array(im)[:H,:W]/255-.5)*a
yy,xx=np.mgrid[0:H,0:W].astype(float)
wx=xx+noise(28,22)+noise(9,6); wy=yy+noise(28,22)+noise(9,6)
ell=lambda cx,cy,rx,ry:np.hypot((wx-cx)/rx,(wy-cy)/ry)
lake=np.minimum.reduce([ell(300,545,205,122),ell(180,500,105,78),ell(425,575,110,88),ell(300,600,150,82)])   # big lake
north=ell(300,62,66,38)
col=np.zeros((H,W,3))
def paint(m,c,j=10): col[m]=np.array(c)+rng.integers(-j,j+1,(int(m.sum()),1))
paint(np.ones((H,W),bool),(112,158,78),7)
paint((wy<165),(92,128,82),8)                    # spruce forest floor
paint((wy>=165)&(wy<365),(132,172,104),6)        # flat cold meadow
paint(lake<1.07,(208,192,142),7); paint(north<1.14,(178,170,140),7)
def water(d,deep):
    for lim,c in ((1,(92,170,206)),(.82,(66,140,190)),(.6,(48,112,168)),(.35,(36,88,142))):
        paint(d<lim if deep else d<min(lim,1),c,4)
a0=np.degrees(np.arctan2(wy-545,wx-300)); near=lambda c,h:np.clip((h+16-np.abs((a0-c+180)%360-180))/18,0,1)
steep=np.maximum(near(165,24),near(-47,13)); steep=steep*steep*(3-2*steep)
water(np.where(lake<1,lake*(1-.68*steep*np.clip((lake-.15)/.4,0,1)),2),True)
for lim,c in ((1,(92,170,206)),(.6,(62,134,184))): paint(north<lim,c,4)
ang=np.degrees(np.arctan2(yy-545,xx-300)); cliff=((ang>138)|(ang<-168))|((ang>-62)&(ang<-32))
for lo,hi,c in ((1,1.05,(98,98,96)),(1.05,1.10,(128,128,124)),(1.10,1.145,(150,150,144))): paint(cliff&(lake>=lo)&(lake<hi),c,14)
# stream: from the forest lake to the big lake
pts=[(300,92),(276,124),(306,158),(344,188),(312,222),(258,244),(236,282),(270,316),(306,348),(296,384),(282,428)]
river=[(478,520),(520,478),(566,452),(596,408),(560,372),(500,384),(462,352),(486,306),(544,288),(560,244),(512,216),(448,236),(400,262),(352,250),(312,222)]
def spline(p):
    out=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(i-1,0)],p[i],p[i+1],p[min(i+2,len(p)-1)]
        for t in np.linspace(0,1,60):
            out.append(tuple(.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t**3) for k in (0,1)))
    return out
sm=np.zeros((H,W),bool); bank=sm.copy()
for x,y in spline(pts):
    bank|=(xx-x)**2+(yy-y)**2<36; sm|=(xx-x)**2+(yy-y)**2<13
rv=np.zeros((H,W),bool); rb=rv.copy()
for i,(x,y) in enumerate(spline(river)):
    w=9-3.5*(i/840)**2; q=(xx-x)**2+(yy-y)**2; rb|=q<(w+3)**2; rv|=q<w*w
bank|=rb; paint(rb&~rv&(lake>1),(190,178,136),8)
paint(bank&~rb&~sm&(lake>1)&(north>1),(170,166,140),10); paint(sm,(100,184,214),5); paint(rv,(66,146,194),5)
img=Image.fromarray(col.clip(0,255).astype('uint8'))
d=ImageDraw.Draw(img)
def tree(x,y,s=4,c=(38,84,56)):
    d.polygon([(x,y-s-1),(x-s,y+s-1),(x+s,y+s-1)],fill=c); d.line([(x,y-s),(x,y+s-2)],fill=(54,108,70))
free=lambda x,y:north[y,x]>1.2 and lake[y,x]>1.17 and not bank[y,x]
# spruce forest, denser to the north
for y in range(4,180,6):
    for x in range(3,W,6):
        px,py=x+random.randint(-2,2),y+random.randint(-2,2)
        if 0<px<W and 0<py<H and free(px,py) and random.random()<(1 if py<140 else (180-py)/40): tree(px,py,random.randint(3,5))
for _ in range(2200):                             # ordinary country around
    x,y=random.randint(2,W-3),random.randint(365,H-3)
    if free(x,y) and (x<70 or x>520 or y>680 or random.random()<.12): d.ellipse([x-3,y-3,x+3,y+3],fill=random.choice([(66,120,52),(78,132,56),(58,108,48)]))
# islands, like the small wooded rocks of Lake Biwa
for cx,cy,rx,ry in ((375,520,24,17),(225,585,15,12),(455,600,12,10),(150,500,9,7),(310,640,8,6),(280,490,7,6)):
    m=ell(cx,cy,rx,ry); arr=np.array(img)
    arr[m<1.55]=(92,170,206); arr[m<1.15]=(150,146,132); arr[m<.82]=(76,126,70); img=Image.fromarray(arr); d=ImageDraw.Draw(img)
    for _ in range(int(rx*ry/9)): tree(cx+random.uniform(-rx,rx)*.55,cy+random.uniform(-ry,ry)*.55,3)
# drowned timber and weed beds
logs=[(170,450),(215,470),(200,540),(255,650),(380,655),(505,560),(430,490),(330,450),(255,530),(345,575),(130,560),(300,590),(420,540),(480,640),(330,72),(520,482),(486,306)]
for x,y in logs:
    for _ in range(random.randint(3,5)):
        a,b=x+random.randint(-5,5),y+random.randint(-5,5); d.rectangle([a,b,a+1,b+1],fill=(96,66,40)); d.point((a,b),fill=(188,150,100))
for x,y,n in ((150,462,110),(500,620,120),(215,655,90),(390,462,80),(272,52,40),(350,665,60)):
    for _ in range(n):
        a,b=x+random.gauss(0,7),y+random.gauss(0,5)
        if lake[int(b),int(a)]<.97 or north[int(b),int(a)]<.95: d.rectangle([a,b,a+1,b+1],fill=random.choice([(46,128,96),(96,170,80)]))
# piers and cabins
def pier(x,y,dx,dy,n):
    d.line([(x,y),(x+dx*n,y+dy*n)],fill=(150,108,62),width=4); ex,ey=x+dx*n,y+dy*n; d.line([(ex-5*abs(dy),ey-5*abs(dx)),(ex+5*abs(dy),ey+5*abs(dx))],fill=(150,108,62),width=4)
def cabin(x,y):
    d.rectangle([x-6,y-5,x+6,y+5],fill=(122,82,50),outline=(60,40,26)); d.polygon([(x-7,y-4),(x,y-11),(x+7,y-4)],fill=(160,62,48),outline=(70,30,24))
def boat(x,y): d.ellipse([x-5,y-3,x+5,y+3],fill=(178,134,80),outline=(80,56,30))
def shore(cx,cy,ang,m):
    x,y=cx,cy
    while m[int(y),int(x)]<1.02: x+=np.cos(ang); y+=np.sin(ang)
    return int(x),int(y)
spots=[]
for ang in (-np.pi*.80,np.pi*.70,np.pi*.10,-np.pi*.42,np.pi*.36,np.pi*.24,-np.pi*.62):
    x,y=shore(300,545,ang,lake); ux,uy=((int(np.sign(np.cos(ang))),0) if abs(np.cos(ang))>abs(np.sin(ang)) else (0,int(np.sign(np.sin(ang)))))
    pier(x+ux*3,y+uy*3,-ux,-uy,22); cabin(x+ux*16,y+uy*16); boat(x-ux*14+9*abs(uy),y-uy*14+9*abs(ux)); spots.append((x,y))
cabin(374,46); pier(366,62,-1,0,20); cabin(578,330); pier(562,372,0,-1,2)
img=img.resize((W*K,H*K),Image.NEAREST); d=ImageDraw.Draw(img)
F=lambda s:ImageFont.truetype('/usr/share/fonts/opentype/tlwg/Loma-Bold.otf',s)
def tag(x,y,t,s=30):
    f=F(s); b=d.textbbox((0,0),t,font=f); w,h=b[2]-b[0],b[3]-b[1]; X,Y=x*K-w//2,y*K-h//2
    d.rounded_rectangle([X-12,Y-10,X+w+12,Y+h+14],10,fill=(20,26,30)); d.text((X,Y-b[1]),t,font=f,fill=(255,255,255))
tag(130,30,'ป่าสน (ไบโอมหนาว)'); tag(300,62,'ทะเลสาบในป่าสน',26); tag(120,262,'ทุ่งเรียบ (ไบโอมหนาว)'); tag(168,318,'ลำธารตื้น: เทราต์',26); tag(548,330,'แม่น้ำ',28); tag(300,552,'ทะเลสาบใหญ่: แบส')
tag(50,590,'หน้าผา',26); tag(452,428,'หน้าผา',26); tag(376,490,'เกาะ',24); tag(180,425,'ซากไม้ + สาหร่าย',24); tag(470,695,'กระท่อม + ท่าเรือ',24)
d.line([(24,H*K-30),(24+100*K,H*K-30)],fill=(255,255,255),width=6); d.text((24,H*K-72),'100 บล็อก',font=F(28),fill=(255,255,255))
d.text((W*K-60,14),'N',font=F(34),fill=(255,255,255)); d.polygon([(W*K-46,62),(W*K-58,92),(W*K-34,92)],fill=(255,255,255))
img.save('plan.png'); ys,xs=np.where(lake<1);print('lake',xs.max()-xs.min(),ys.max()-ys.min(),img.size, features.check('raqm'), int((lake<1).sum()))
