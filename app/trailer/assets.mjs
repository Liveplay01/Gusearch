// Own material for the viewer scenes, so the trailer shows nobody else's document or photo.

export const paper = `<!doctype html><meta charset="utf-8"><title>Form</title>
<style>
@page{size:A4;margin:0}
body{margin:0;font-family:'Segoe UI',system-ui,sans-serif;color:#1d1d1f}
section{width:210mm;height:297mm;box-sizing:border-box;padding:22mm;break-after:page;position:relative;overflow:hidden}
h1{font-size:64pt;line-height:1;letter-spacing:-.03em;margin:0 0 8mm;font-weight:700}
p{font-size:12.5pt;line-height:1.65;max-width:135mm;color:#424245}
.sun{width:166mm;height:150mm;margin-top:12mm;border-radius:6mm;background:radial-gradient(circle at 50% 100%,#ffd9a8 0 18%,#f08a4b 34%,#b3413a 56%,#35213f 82%,#141021)}
.k{font-size:10pt;color:#e8651a;font-weight:600;margin-bottom:6mm}
</style>
<section><div class="k">Issue 04 · Winter</div><h1>Less,<br>but better.</h1><p>On things that work quietly: tools that never push to the front and still do everything.</p><div class="sun"></div></section>
<section><h1 style="font-size:36pt">Calm is a<br>feature.</h1><p>An interface that shows only what you need right now is faster to read and easier to use.</p></section>`

export const art = `<!doctype html><meta charset="utf-8"><title>Mountains</title><canvas width="2400" height="1600"></canvas><script>
const c=document.querySelector('canvas'),x=c.getContext('2d'),W=c.width,H=c.height
let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647
const sky=x.createLinearGradient(0,0,0,H);[['0','#0b1030'],['.45','#4a2f63'],['.68','#d8675a'],['.82','#ffc58a'],['1','#ffe0b8']].forEach(([a,b])=>sky.addColorStop(+a,b))
x.fillStyle=sky;x.fillRect(0,0,W,H)
for(let i=0;i<260;i++){x.fillStyle='rgba(255,255,255,'+(rnd()*.8)+')';x.fillRect(rnd()*W,rnd()*H*.35,2,2)}
const glow=x.createRadialGradient(W*.62,H*.64,0,W*.62,H*.64,420);glow.addColorStop(0,'rgba(255,236,200,1)');glow.addColorStop(.18,'rgba(255,214,160,.95)');glow.addColorStop(1,'rgba(255,190,130,0)')
x.fillStyle=glow;x.fillRect(0,0,W,H)
const ridge=(base,amp,color)=>{let pts=[[0,base],[W,base]]
  for(let d=0;d<9;d++){const n=[];for(let i=0;i<pts.length-1;i++){const[a,b]=[pts[i],pts[i+1]];n.push(a,[(a[0]+b[0])/2,(a[1]+b[1])/2+(rnd()-.5)*amp/Math.pow(1.85,d)])}n.push(pts.at(-1));pts=n}
  const g=x.createLinearGradient(0,base-amp/2,0,H);g.addColorStop(0,color);g.addColorStop(1,'#0d0a14')
  x.fillStyle=g;x.beginPath();x.moveTo(0,H);pts.forEach(p=>x.lineTo(...p));x.lineTo(W,H);x.fill()}
ridge(H*.66,520,'#8a4a6a');ridge(H*.74,460,'#5a3157');ridge(H*.83,380,'#33213f');ridge(H*.93,260,'#161022')
window.png=c.toDataURL('image/png')
</script>`
