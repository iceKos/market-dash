import {Vector3,BufferGeometry,BufferAttribute} from 'three'
export function fringe(surface,length){
 const {position,normal,color}=surface.attributes
 let seed=32728
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const xyz=[],n=[],colors=[],ids=[]
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),t=new Vector3(),p=new Vector3(),q=new Vector3(),u=new Vector3(),v=new Vector3(),w=new Vector3(),dir=new Vector3()
 const index=surface.index
 for(let i=0;i<index.count;i+=3){
   const ia=index.getX(i),ib=index.getX(i+1),ic=index.getX(i+2)
   a.fromBufferAttribute(position,ia); b.fromBufferAttribute(position,ib); c.fromBufferAttribute(position,ic)
   const area=u.subVectors(c,a).cross(v.subVectors(b,a)).length()*.5
   const count=Math.floor(area*16800+rand())
   for(let k=0;k<count;k++){
     const r=Math.sqrt(rand()),s=rand()
     const interp=(target,attr)=>target.fromBufferAttribute(attr,ia).multiplyScalar(1-r).addScaledVector(u.fromBufferAttribute(attr,ib),r*s).addScaledVector(v.fromBufferAttribute(attr,ic),r*(1-s))
     interp(p,position)
     if(p.z>.41&&Math.abs(p.x)<.387&&p.y<.18&&p.y>-.269)continue
     interp(q,normal).normalize()
     interp(w,color)
     const len=length*(.44+.69*rand())
     t.set(rand()-.5,rand()-.5,rand()-.5).cross(q).normalize().multiplyScalar(.0022+rand()*.002)
     dir.copy(q).multiplyScalar(.72).add(u.set(p.x*.46+rand()*.4-.2,-.45+rand()*.36,-.16+rand()*.36)).multiplyScalar(len)
     const shade=.91+rand()*.25
     const start=xyz.length/3
     for(const sign of [-1,1,0]){
       if(sign)u.copy(p).addScaledVector(t,sign).addScaledVector(q,-.0017)
       else u.copy(p).add(dir)
       xyz.push(u.x,u.y,u.z)
       n.push(q.x,q.y,q.z)
       const f=shade*(sign?.88:1.18)
       colors.push(w.x*f,w.y*f,w.z*f)
     }
     ids.push(start,start+1,start+2,start+2,start+1,start)
   }
 }
 const g=new BufferGeometry()
 for (const [attr,data] of [['position',xyz],['normal',n],['color',colors]])g.setAttribute(attr,new BufferAttribute(new Float32Array(data),3))
 g.setAttribute('uv',new BufferAttribute(new Float32Array(xyz.length/3*2),2))
 g.setIndex(ids)
 return g
}
