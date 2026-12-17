import * as T from 'three'
import type { Vec } from './data'

type Noise = { scale: Vec; coordinates: string }
type Surface = { ramp?: number[][]; base?: Noise; normal?: Noise; bump?: number }

export function surfaceMaterial(material: T.Material) {
  const surface = material.userData.procedural_surface as Surface | undefined
  if (!surface || !(material instanceof T.MeshStandardMaterial)) return
  const slope = surface.base?.scale ?? surface.normal?.scale ?? [7,7,7]
  const gltfScale = new T.Vector3(slope[0],slope[2],slope[1])
  const colors = surface.ramp?.map(c => new T.Vector3(...c)) ?? []
  material.customProgramCacheKey = () => colors.length ? 'courtyard-color' : 'courtyard-normal'
  material.onBeforeCompile = shader => {
    shader.uniforms.yianScale = { value: gltfScale }
    shader.uniforms.yianBump = { value: surface.bump ?? 0 }
    shader.uniforms.yianRamp = { value: colors }
    shader.vertexShader = 'attribute vec3 yianCoord;\nvarying vec3 yianLocal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nyianLocal = yianCoord;'
    )
    const ramp = colors.length ? 'uniform vec3 yianRamp[17];' : ''
    shader.fragmentShader = `varying vec3 yianLocal;
uniform vec3 yianScale;
uniform float yianBump;
${ramp}
float yianHash(vec3 p) { return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
float yianNoise(vec3 p) {
  vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(yianHash(i),yianHash(i+vec3(1,0,0)),f.x),
    mix(yianHash(i+vec3(0,1,0)),yianHash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(yianHash(i+vec3(0,0,1)),yianHash(i+vec3(1,0,1)),f.x),
    mix(yianHash(i+vec3(0,1,1)),yianHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}\n` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
float yianValue = mix(yianNoise(yianLocal*yianScale),yianNoise(yianLocal*yianScale*2.11),0.27);
${colors.length ? 'float yianT=clamp(yianValue*16.0,0.0,15.999); int yianIndex=int(floor(yianT)); diffuseColor.rgb=mix(yianRamp[yianIndex],yianRamp[yianIndex+1],fract(yianT));' : ''}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal + vec3(-dFdx(yianValue),-dFdy(yianValue),0.0)*clamp(yianBump*85.0,0.0,0.72));')
  }
}


