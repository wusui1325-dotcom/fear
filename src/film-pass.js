import * as THREE from 'three';

// One lightweight cinematic horror grading pass (bypassed in low-quality mode).
export class FilmPass {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, depthBuffer: true
    });
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        image: { value: this.target.texture },
        time: { value: 0 },
        enabled: { value: 1 },
        fear: { value: 0 }
      },
      vertexShader: `varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
        uniform sampler2D image;
        uniform float time;
        uniform float enabled;
        uniform float fear;
        varying vec2 uv0;
        void main() {
          vec3 c = texture2D(image, uv0).rgb;
          if (enabled > 0.5) {
            // Subtle cold clinical desaturation & deep shadow contrast for horror atmosphere
            float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
            vec3 graded = mix(vec3(luma) * vec3(0.92, 0.98, 1.02), c, 0.78 - fear * 0.14);
            // Gentle shadow crush so darkness feels genuinely oppressive
            graded = mix(graded, pow(max(graded, vec3(0.0)), vec3(1.12)), 0.55);
            vec2 p = uv0 - 0.5;
            float vigStrength = 0.40 + fear * 0.28;
            float shade = 1.0 - vigStrength * smoothstep(0.14, 0.74, length(p));
            float grain = fract(sin(dot(gl_FragCoord.xy + fract(time * 7.3) * 100.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
            c = graded * shade + grain * (0.008 + fear * 0.012);
          }
          gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      depthTest: false, depthWrite: false
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material));
    this.size = new THREE.Vector2();
  }

  render(scene, camera, peaceful, fear = 0) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) {
      this.target.setSize(this.size.x, this.size.y);
    }
    this.material.uniforms.time.value = performance.now() / 1000;
    this.material.uniforms.enabled.value = peaceful ? 0 : 1;
    this.material.uniforms.fear.value = peaceful ? 0 : Math.max(0, Math.min(1, fear));
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.scene, this.camera);
  }
}