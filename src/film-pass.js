import * as THREE from 'three';

// One lightweight pass; no blur, chromatic aberration or exaggerated film noise.
export class FilmPass {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: true
    });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: { image: { value: this.target.texture }, time: { value: 0 }, enabled: { value: 1 } },
      vertexShader: `varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
        uniform sampler2D image;
        uniform float time;
        uniform float enabled;
        varying vec2 uv0;
        void main() {
          vec3 c=texture2D(image,uv0).rgb;
          vec2 p=uv0-.5;
          float shade=1.-enabled*.32*smoothstep(.1,.72,length(p));
          float grain=fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5;
          c*=shade;
          c+=grain*.003*enabled;
          gl_FragColor=vec4(max(c,vec3(0.)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.size = new THREE.Vector2();
  }
  render(scene, camera, peaceful) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) {
      this.target.setSize(this.size.x, this.size.y);
    }
    this.material.uniforms.time.value = performance.now() / 1000;
    this.material.uniforms.enabled.value = peaceful ? 0 : 1;
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.camera);
  }
}