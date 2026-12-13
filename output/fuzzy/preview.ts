import '@fontsource-variable/outfit'
import {WebGLRenderer, OrthographicCamera, DirectionalLight, HemisphereLight, Scene, Group} from 'three'
import {shopper,trolley} from '../../src/three/shoppers.ts'
import {panda} from './panda'
const old=shopper(1)
old.animate(0,0,0)
const view=new WebGLRenderer({alpha:true, antialias:true})
view.setSize(1140,1092)
const camera=new OrthographicCamera(-1.33,1.33,1.274,-1.274,.1,20)
const scene=new Scene()
const sun=new DirectionalLight(0xfff1db,2.05)
sun.position.set(-10,19,7)
const edge=new DirectionalLight(0xffefd9,1.27)
edge.position.set(2,4,-6)
const ground=new HemisphereLight(0xfffafa,0xffd3de,1.53)
scene.add(sun,ground,edge)
const cart=trolley('#58c69c')
cart.position.z=.99
for(const [i,actor] of [old.root,panda()].entries()){
 const group=new Group()
 group.add(actor,cart)
 scene.add(group)
 for (let j=0;j<3;j++){
  const angle=j===2?.57:.317
  const y=j===2?.66:1.026
  camera.position.set(0,y+8*Math.sin(angle),8*Math.cos(angle))
  camera.lookAt(0,y,0)
  cart.visible=j===2
  group.rotation.y=[0,.86,-.33][j]
  group.position.x=[.053,.056,.09][j]
  camera.zoom=j===2?.88:1
  camera.updateProjectionMatrix()
  view.render(scene,camera)
  const canvas=document.createElement('canvas')
  canvas.width=1140;canvas.height=1092
  const ctx=canvas.getContext('2d')
  const shadow=(x,y,w,d)=>{
    ctx.save();ctx.translate(x,y);ctx.scale(w,d)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'#4d2d2770');g.addColorStop(1,'#4d2d2700')
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  shadow(584,j===2?815:971,382,79)
  if(j===2)shadow(455,955,274,88)
  ctx.drawImage(view.domElement,0,0)
  document.querySelectorAll('section')[i].append(canvas)
 }
 scene.remove(group)
}
