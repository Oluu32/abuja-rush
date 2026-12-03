import { Vector2, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

/**
 * The printed-comic look: misregistered colour plates, a halftone screen,
 * posterised flats, ink-heavy vignette and radial speed lines on boost.
 *
 * OutputPass runs before the ink pass so the halftone and misprint baked into
 * this shader operate on display-referred (sRGB) colour.
 */
const ComicShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uNight: { value: 0 },
    uFlash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uBoost;
    uniform float uNight;
    uniform float uFlash;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      vec2 d = uv - 0.5;
      float radius = length(d);

      // --- misregistered plates (chromatic offset, stronger at the edges) ---
      vec2 shift = d * (0.0016 + uBoost * 0.006) * (0.5 + radius * 2.2);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + shift).r;
      col.g = texture2D(tDiffuse, uv + shift * 0.12).g;
      col.b = texture2D(tDiffuse, uv - shift).b;

      // --- boost tunnel: smear light toward the middle ---
      if (uBoost > 0.01) {
        vec3 smear = vec3(0.0);
        for (int i = 1; i <= 5; i++) {
          float t = float(i) / 5.0;
          smear += texture2D(tDiffuse, uv - d * t * 0.06 * uBoost).rgb;
        }
        col = mix(col, smear / 5.0, 0.32 * uBoost);
      }

      // --- hard comic flats ---
      col = floor(col * 7.0 + 0.5) / 7.0;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 1.28);

      // --- halftone screen, rotated 45 degrees ---
      vec2 grid = (uv * uResolution) / 3.4;
      float ca = 0.7071;
      float sa = 0.7071;
      vec2 g = vec2(ca * grid.x - sa * grid.y, sa * grid.x + ca * grid.y);
      vec2 cell = fract(g) - 0.5;
      float dots = smoothstep(0.36, 0.16, length(cell));
      float shade = 1.0 - smoothstep(0.12, 0.72, lum);
      col *= 1.0 - dots * shade * (0.12 + uNight * 0.12);

      // --- speed lines only while boosting ---
      float angle = atan(d.y, d.x);
      float lines = abs(fract(angle * 30.0 + 0.5) - 0.5);
      float ring = smoothstep(0.09, 0.24, radius) *
                   smoothstep(0.78, 0.5, radius);
      float streak = smoothstep(0.46, 0.41, lines) * ring;
      float flicker = 0.72 + 0.28 * sin(angle * 74.0 + uTime * 45.0);
      col = mix(col, vec3(1.0), streak * uBoost * 0.5 * flicker);
      col = mix(col, vec3(0.98, 1.0, 1.0), uBoost * 0.05);

      // --- ink vignette + a warm newsprint cast ---
      col *= 1.0 - smoothstep(0.32, 0.92, radius) * 0.34;
      col *= vec3(1.02, 1.0, 0.96);

      col = mix(col, vec3(1.0), clamp(uFlash, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
}

export function createComicPipeline(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new Vector2())
  const target = new WebGLRenderTarget(size.x, size.y, {
    depthBuffer: true,
    stencilBuffer: false,
  })

  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(new OutputPass())

  const inkPass = new ShaderPass(ComicShader)
  inkPass.uniforms.uResolution.value.set(
    size.x || window.innerWidth,
    size.y || window.innerHeight,
  )
  composer.addPass(inkPass)

  return {
    composer,
    uniforms: inkPass.uniforms,
    setSize(width, height) {
      composer.setSize(width, height)
      const draw = renderer.getDrawingBufferSize(new Vector2())
      inkPass.uniforms.uResolution.value.set(draw.x, draw.y)
    },
    render(time, { boost = 0, night = 0, flash = 0 } = {}) {
      inkPass.uniforms.uTime.value = time
      inkPass.uniforms.uBoost.value = boost
      inkPass.uniforms.uNight.value = night
      inkPass.uniforms.uFlash.value = flash
      composer.render()
    },
  }
}
