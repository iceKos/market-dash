import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, Euler,
  Mesh, MeshPhongMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fringe, plushMaterial, type Finish } from './plush.ts';

const rotation = new Quaternion();

const ball = new SphereGeometry(1, 14, 10);
const bead = new SphereGeometry(1, 8, 6);
const plush = new SphereGeometry(1, 28, 20);
const cube = new BoxGeometry();

// Bake the transforms and paint into vertices. A whole stand costs one draw call.
export class Model {
  private readonly soft: boolean;
  constructor(soft = false) { this.soft = soft; }
  finish: Finish = 'smooth';
  private parts: BufferGeometry[] = [];
  private add(geometry: BufferGeometry, paint: string, x: number, y: number, z: number,
    pitch: number, roll: number) {
    if (pitch || roll) geometry.applyQuaternion(rotation.setFromEuler(new Euler(pitch, 0, roll)));
    geometry.translate(x, y, z);
    if (!geometry.hasAttribute('color')) this.tint(geometry, paint);
    if (this.soft) {
      const fibers = new Float32Array(geometry.attributes.position.count*2);
      if (this.finish!=='smooth') {
        for (let i=this.finish==='fur' ? 0 : 1;i<fibers.length;i+=2) fibers[i]=1;
      }
      geometry.setAttribute('fibers',new BufferAttribute(fibers,2));
    }
    this.parts.push(geometry);
  }
  private tint(geometry: BufferGeometry, paint: string) {
    const color = new Color(paint);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
  }
  // Surface coordinates are local to the part, before its pose is applied.
  sculpt(paint: string, x: number, y: number, z: number, shape: (p: Vector3, c: Color) => void,
    pitch = 0, roll = 0, segments = 32, tuft = 0) {
    const geometry = new SphereGeometry(1, segments, segments/2);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const base = new Color(paint), color = new Color(), point = new Vector3();
    for (let i=0; i<positions.count; i++) {
      shape(point.fromBufferAttribute(positions,i),color.copy(base));
      positions.setXYZ(i,point.x,point.y,point.z);
      color.toArray(colors,i*3);
    }
    geometry.setAttribute('color',new BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    if (tuft) this.add(fringe(geometry,tuft),paint,x,y,z,pitch,roll);
    this.add(geometry,paint,x,y,z,pitch,roll);
  }
  cord(paint: string, radius: number, ...points: [number,number,number][]) {
    const path = new CatmullRomCurve3(points.map(p=>new Vector3(...p)));
    this.add(new TubeGeometry(path,points.length*3,radius,7,false),paint,0,0,0,0,0);
  }
  oval(paint: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, pitch = 0, roll = 0) {
    const size = Math.max(rx, ry, rz);
    const form = this.soft && size > .26 ? plush : size < (this.soft ? .06 : .19) ? bead : ball;
    this.add(form.clone().scale(rx, ry, rz), paint, x, y, z, pitch, roll);
  }
  ring(paint: string, x: number, y: number, z: number, radius: number, tube: number, pitch = Math.PI/2) {
    this.add(new TorusGeometry(radius,tube,6,16),paint,x,y,z,pitch,0);
  }
  box(paint: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, pitch = 0, roll = 0) {
    if (r < 0) throw new RangeError('Model corner radius must be non-negative');
    const geometry = r ? new RoundedBoxGeometry(w,h,d,1,r) : cube.clone().scale(w,h,d);
    if (r) geometry.setIndex(Array.from({length: geometry.attributes.position.count}, (_,i) => i));
    this.add(geometry, paint, x, y, z, pitch, roll);
  }
  build() {
    const mesh = new Mesh(mergeGeometries(this.parts), new MeshPhongMaterial({
      vertexColors: true, specular: 0x24202a, shininess: 25,
    }));
    if (this.soft) plushMaterial(mesh.material);
    mesh.castShadow = mesh.receiveShadow = true;
    this.parts = [];
    return mesh;
  }
}
