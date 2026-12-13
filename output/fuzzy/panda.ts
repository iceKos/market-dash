import {Color, Group, MathUtils} from 'three'
import {Model} from './model'
const smooth=MathUtils.smoothstep
const cream='#fff0d6',rust='#dc6024',coffee='#5c291e',blue='#415783',navy='#273857',gold='#ffc469'
export function panda(){
 const h=new Model(true), b=new Model(true),root=new Group()
 const snow = new Color(cream), umber = new Color('#8a3418'), ginger=new Color('#fc8538')
 h.finish='fur'
 h.sculpt(rust,0,0,0,(p,c)=>{
    const {x,y,z}=p,a=Math.abs(x)
    const blob=(u,v,w,d)=>1-((a-u)/w)**2-((y-v)/d)**2
    const cheeks=blob(.742,-.369,.295,.382)
    const muzzle=blob(0,-.35,.391,.402)
    const eyes=blob(.398,-.061,.221,.293)
    c.lerp(ginger,smooth(y,-.55,1)*.67)
    if(z>0){
      c.lerp(umber,smooth(eyes,-.49,.8)*.96)
      c.lerp(snow,smooth(Math.max(cheeks,muzzle),-.1,.143))
      c.lerp(snow,smooth(blob(.39,.285+.37*(.39-a),.147,.082),-.28,.42))
      c.lerp(new Color('#ff957d'),smooth(blob(.613,-.313,.179,.119),-.44,.94)*.68)
      c.multiplyScalar(1-.46*smooth(eyes,.17,.88)-.23*smooth(blob(0,-.331,.267,.201),-.12,.65))
    }
    c.multiplyScalar(.87+.18*y)
    const full=1-.093*y+.079*Math.exp(-(((y+.36)/.355)**2))
    const snout=(z>0?.091:0)*smooth(muzzle,-.21,.95)
    p.set(x*.675*full,.548*y,.567*z*(1-.111*y)+snout)
 },0,0,144,.029)
 for(const s of [-1,1]){
   h.finish='fur'
   h.sculpt(cream,s*.434,.417,-.066,(p,c)=>{
     const inset=smooth(p.z,.653,.839)
     c.lerp(new Color('#99452a'),inset).multiplyScalar(1-.46*inset*(1-p.y))
     p.set(.232*p.x*(1-.245*p.y),p.y*.303,.153*p.z-inset*.09)
   },0,-s*.434,68,.031)
   h.finish='smooth'
   h.sculpt('#241415',s*.269,-.046,.519,(p,c)=>{
     c.lerp(new Color('#784022'),smooth(-p.y,.29,.95)*.9)
     c.lerp(new Color('#786265'),smooth(p.y,.49,.94)*.52)
     p.set(.086*p.x,.097*p.y,.058*p.z-s*.029*p.x)
   },0,0,48)
   h.oval('#fff9ea',s*.269-.018,-.011,.578-s*-.006,.018,.019,.009)
   h.oval('#ffd9a9',s*.269+.025,-.076,.574-s*.009,.007)
   h.cord('#512324',.012,[0,-.165,.66],[s*.045,-.192,.657],[s*.086,-.186,.647],[s*.108,-.162,.635])
 }
 h.sculpt('#36191a',0,-.124,.655,(p,c)=>{
   c.lerp(new Color('#895349'),smooth(p.y,.2,1)*.75)
   p.set(.084*p.x*(1+.27*p.y),.053*p.y,.046*p.z)
 },0,0,48)
 h.oval('#ffdbbe',-.021,-.096,.692,.018,.006,.006)
 const head=h.build()
 head.position.y=1.407
 head.rotation.x=-.29
 b.finish='fur'
 b.sculpt(rust,0,.689,0,(p,c)=>{
    c.lerp(umber,smooth(-p.y,-.44,.24))
    c.multiplyScalar(1-.45*smooth(p.y,.22,.75))
    p.set(.457*p.x,.527*p.y,.388*p.z)
 },0,0,64,.029)
 b.sculpt(coffee,-.427,.553,-.521,(p,c)=>{
    const t=p.y, r=.352-.056*t
    const stripe=smooth(Math.cos(10*t),-.42,.37)
    c.lerp(ginger,stripe)
    c.multiplyScalar(.92-.106*p.z)
    p.set(.508*t+r*p.x*.47,-.233*t+.135*t*t-r*p.z,.24*t-r*p.x*.923)
 },0,0,88,.029)
 b.finish='cloth'
 b.sculpt(blue,0,.525,0,(p,c)=>{
    c.multiplyScalar(1-.24*Math.abs(p.x)-.36*smooth(p.y,.24,.86))
    p.set(.487*p.x,.36*p.y,.427*p.z)
 },0,0,80)
 b.box(blue,0,.733,.327,.537,.38,.157,.067)
 b.box(navy,0,.569,.425,.3,.187,.037,.018)
 b.box('#566d95',0,.579,.445,.284,.166,.024,.012)
 for(let j=-3;j<=3;j++)b.box('#f1bd76',j*.038,.635,.459,.021,.009,.005)
 for(const s of [-1,1]){
   b.finish='cloth'
   b.cord(blue,.068,[s*.193,.766,.353],[s*.263,.961,.212],[s*.26,.979,-.131],[s*.132,.708,-.332])
   b.oval('#a15c23',s*.133,.756,.41,.057,.057,.024)
   b.oval(gold,s*.133,.766,.424,.048,.048,.023)
   b.oval('#fff5c0',s*.121,.781,.443,.012)
   b.oval(blue,s*.206,.336,0,.221,.146,.252)
   b.oval('#6c83aa',s*.21,.261,0,.21,.064,.221)
   b.finish='fur'
   b.sculpt(coffee,s*.211,.164,.061,(p,c)=>{
     c.multiplyScalar(.8+.19*p.y)
     p.set(.19*p.x,.17*p.y,.226*p.z)
   },0,0,44,.021)
   b.sculpt(coffee,s*.379,.775,.22,(p,c)=>{
     const t=p.z
     c.lerp(umber,.37*smooth(-t,.05,1))
     c.multiplyScalar(.742+.33*t)
     p.set(.161*p.x-s*.064*t,.165*p.y+.015*t,.335*t)
   },0,0,48,.028)
   b.sculpt('#73331d',s*.325,.799,.47,(p,c)=>{
     c.multiplyScalar(.9+.22*p.y)
     p.set(.163*p.x,.163*p.y,.172*p.z)
   },0,0,48,.031)
 }
 root.add(head,b.build())
 return root
}
