import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, Vector3, type MeshPhongMaterial,
} from 'three';

export type Finish = 'smooth' | 'fur' | 'cloth';

// One repeatable texture shared by all players. Artwork lives in model space
// so the pile and weave stay attached as the character turns and bobs.
function fabricTile() {
  const n = 128;
  const data = new Uint8Array(n*n*4);
  let seed = 541;
  const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  const noise = Float32Array.from({length:n*n},random);
  const sample = (x:number,y:number) => noise[(x & 127) + (y & 127)*n];
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const i = (x+y*n)*4;
    const fiber = (sample(x,y)+sample(x,y+1)+sample(x,y+2)+sample(x+1,y+3))*.25;
    const twill = Math.cos((x+y)*Math.PI/4)*Math.cos((x-y)*Math.PI/2);
    data[i] = 255*fiber;
    data[i+1] = 128+74*twill+44*(sample(x,y)-.5);
    data[i+2] = 255*sample(x,y);
    data[i+3] = 255;
  }
  const map = new DataTexture(data,n,n);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}
const tile = fabricTile();

export function plushMaterial(material: MeshPhongMaterial) {
  material.specular.setHex(0x181415);
  material.onBeforeCompile = shader => {
    shader.uniforms.fabricTile = { value: tile };
    const varyings = `
      varying vec3 localPoint;
      varying vec3 localNormal;
      varying vec2 pile;
    `;
    shader.vertexShader = varyings + 'attribute vec2 fibers;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
      #include <begin_vertex>
      localPoint = position;
      localNormal = normal;
      pile = fibers;
    `);
    shader.fragmentShader = varyings + 'uniform sampler2D fabricTile;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
      vec3 w = pow(abs(localNormal),vec3(4.0));
      w /= max(.001, dot(w,vec3(1.0)));
      vec3 p = localPoint * 1.24;
      vec3 texel = w.x * texture2D(fabricTile,p.zy).rgb
                 + w.y * texture2D(fabricTile,p.xz).rgb
                 + w.z * texture2D(fabricTile,p.xy).rgb - .5;
      float nap = pile.x * (texel.r * .74 + texel.b * .14) + pile.y * texel.g * .56;
      float grazing = 1.0 - clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
      float soft = pile.x + pile.y;
      float rim = grazing*grazing;
      // Wrap the key light around the cheeks with a soft warm bounce beneath.
      vec3 key = normalize(vec3(-.42,.72,.54));
      float light = clamp(dot(normal,key)*.53+.53,0.0,1.0);
      vec3 studio = diffuseColor.rgb * mix(vec3(.46,.34,.31),vec3(1.14,1.1,1.06),light);
      outgoingLight = mix(outgoingLight,studio,.21+.31*soft);
      float facing = 1.0-grazing;
      outgoingLight *= (1.0+nap)*(1.0-.29*soft*grazing);
      outgoingLight += soft * pow(facing,5.0) * vec3(.035,.024,.017);
      outgoingLight += soft*rim*(diffuseColor.rgb*.69+vec3(.106,.071,.036))*(.32+light);
      #include <opaque_fragment>
    `);
  };
}

export {fringe} from './fur'
