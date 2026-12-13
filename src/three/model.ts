import { Quaternion, BoxGeometry, BufferAttribute, BufferGeometry, Color, Euler, Mesh, MeshPhongMaterial, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const rotation = new Quaternion();

const ball = new SphereGeometry(1, 14, 10);
const bead = new SphereGeometry(1, 8, 6);
const cube = new BoxGeometry();

// Bake the transforms and paint into vertices. A whole stand costs one draw call.
export class Model {
  private parts: BufferGeometry[] = [];
  private add(geometry: BufferGeometry, paint: string, x: number, y: number, z: number,
    pitch: number, roll: number) {
    if (pitch || roll) geometry.applyQuaternion(rotation.setFromEuler(new Euler(pitch, 0, roll)));
    geometry.translate(x, y, z);
    const color = new Color(paint);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    this.parts.push(geometry);
  }
  oval(paint: string, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, pitch = 0, roll = 0) {
    this.add((Math.max(rx, ry, rz) < .19 ? bead : ball).clone().scale(rx, ry, rz), paint, x, y, z, pitch, roll);
  }
  box(paint: string, x: number, y: number, z: number, w: number, h: number, d: number, r = 0, pitch = 0, roll = 0) {
    const geometry = r ? new RoundedBoxGeometry(w,h,d,1,r) : cube.clone().scale(w,h,d);
    if (r) geometry.setIndex(Array.from({length: geometry.attributes.position.count}, (_,i) => i));
    this.add(geometry, paint, x, y, z, pitch, roll);
  }
  build() {
    const mesh = new Mesh(mergeGeometries(this.parts), new MeshPhongMaterial({
      vertexColors: true, specular: 0x24202a, shininess: 25,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    this.parts = [];
    return mesh;
  }
}
