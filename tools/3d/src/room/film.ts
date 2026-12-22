// The picture: glow around bright things, then film tone, grain and dark edges in one pass.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
export class Film {
  private rt: THREE.WebGLRenderTarget; private bloom?: UnrealBloomPass; private quad: FullScreenQuad; private mat: THREE.ShaderMaterial; exposure = 1; fade = 0; fadeColor = new THREE.Color(0); grain = 1;
  constructor(private gl: THREE.WebGLRenderer, samples: number, bloom: boolean) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); if (bloom) this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.02, 0.55, 2.5);
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, look: { value: null }, time: { value: 0 }, exposure: { value: 1 }, fade: { value: 0 }, fadeColor: { value: this.fadeColor }, grain: { value: 1 }, res: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: /* glsl */ `
      precision highp sampler3D;
      varying vec2 v; uniform sampler2D t; uniform sampler3D look; uniform float time, fade, grain, exposure; uniform vec3 fadeColor; uniform vec2 res;
      // Blender's own AgX, Medium High Contrast, exported as a table (13-lut.py): scene light in, screen colour out
      vec3 film(vec3 c){ vec3 x=clamp((log2(max(c*exposure,1e-10))+12.47393)/16.5,0.0,1.0); return texture(look,x*(32.0/33.0)+.5/33.0).rgb; }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec2 c=v-.5; float d=dot(c,c); vec2 o=c*d*.0045*grain; // a hair of colour split towards the edges
        vec3 a=vec3(texture2D(t,v-o).r,texture2D(t,v).g,texture2D(t,v+o).b);
        vec3 s=mix(film(a*(1.0-d*.34)),fadeColor,fade); float l=dot(s,vec3(.2126,.7152,.0722));
        float n=h(floor(v*res)+fract(time*7.13)*vec2(613.0,397.0))+h(floor(v*res)*1.31+fract(time*3.77)*vec2(211.0,731.0))-1.0; s+=n*(.012+.030*grain*(1.0-smoothstep(.0,.95,l)));
        gl_FragColor=vec4(s,1.0);
      }` }); this.quad = new FullScreenQuad(this.mat);
  }
  look(b: ImageBitmap) {
    const n = 33, c = document.createElement('canvas'); c.width = n * n; c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, n * n, n).data, d = new Uint8Array(n * n * n * 4);
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set(p.subarray(((n - 1 - y) * n * n + z * n + x) * 4, ((n - 1 - y) * n * n + z * n + x) * 4 + 4), (z * n * n + y * n + x) * 4);
    const t = new THREE.Data3DTexture(d, n, n, n); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.mat.uniforms.look.value = t;
  }
  size(w: number, h: number) { this.rt.setSize(w, h); this.bloom?.setSize(w, h); this.mat.uniforms.res.value.set(w, h); }
  setBloom(on: boolean) { if (!on && this.bloom) { this.bloom.dispose(); this.bloom = undefined; } }
  render(scene: THREE.Scene, cam: THREE.Camera, time: number) {
    const gl = this.gl; gl.toneMapping = THREE.NoToneMapping; gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, cam); this.bloom?.render(gl, this.rt, this.rt, 0, false);
    const u = this.mat.uniforms; u.t.value = this.rt.texture; u.time.value = time % 100; u.exposure.value = this.exposure; u.fade.value = this.fade; u.grain.value = this.grain; gl.setRenderTarget(null); this.quad.render(gl);
  }
  dispose() { this.rt.dispose(); this.bloom?.dispose(); (this.mat.uniforms.look.value as THREE.Texture | null)?.dispose(); this.mat.dispose(); this.quad.dispose(); }
}
