import * as THREE from 'three'
import { createRng } from './random'

const screenVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`

const skyFragment = `
  uniform float uTime;
  uniform float uAspect;
  uniform float uMobile;
  uniform float uBass;
  uniform vec3 uAuroraA;
  uniform vec3 uAuroraB;
  uniform vec3 uAccent;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    return 0.54 * noise(p) + 0.25 * noise(p * 2.08) + 0.13 * noise(p * 4.17) + 0.06 * noise(p * 8.3);
  }

  vec3 curtain(vec2 p, float id) {
    float x = p.x;
    float wave = 0.11 * sin(x * 2.15 + id * 1.38 + uTime * 0.068)
      + 0.062 * sin(x * 5.2 + id * 2.5 - uTime * 0.082)
      + 0.032 * sin(x * 10.4 + id * 0.9 + uTime * 0.10);
    float arc = 0.65 + id * 0.115 + wave;
    float h = p.y - arc;
    float fold = x + 0.042 * sin(9.5 * x + uTime * 0.16 + id * 2.1) + 0.02 * sin(p.y * 5.2 + x * 13.0);
    float ribs = pow(0.16 + 0.84 * noise(vec2(fold * 72.0, id * 5.7)), 1.55);
    float fine = noise(vec2(fold * 210.0, p.y * 8.5 + uTime * 0.11));
    float vein = 0.5 + 0.5 * sin(fold * 58.0 + id * 6.5);
    float band = exp(-abs(h) * 50.0);
    float rays = smoothstep(-0.04, 0.026, h) * exp(-max(h, 0.0) * 6.8);
    float envelope = smoothstep(-1.05, -0.45, x) * (1.0 - smoothstep(0.45, 1.15, x));
    float mod = 0.34 + 0.66 * fbm(vec2(x * 7.2 + id * 8.5, uTime * 0.15));

    vec3 lowCol = mix(uAuroraA * 0.52, uAuroraA * 1.18, pow(band, 1.35));
    vec3 highCol = mix(uAuroraB, uAccent * 0.82, 0.25 + 0.25 * sin(x * 3.1 + uTime * 0.12));
    vec3 shade = mix(lowCol, highCol, smoothstep(0.02, 0.18, h) * (0.58 + 0.38 * sin(x * 3.8 + id) * sin(x * 3.8 + id)));

    float energy = 1.0 + uBass * 0.58;
    vec3 core = shade * (band * (0.50 + 0.36 * fine) + rays * (0.18 + 1.85 * ribs * mix(0.42, 1.0, vein)));
    vec3 glow = mix(uAuroraA, uAuroraB, 0.45) * 0.16 * exp(-abs(h) * 14.0);
    return (core + glow) * mod * envelope * (1.0 - id * 0.14) * energy;
  }

  float starfield(vec2 p, float density, float cutoff) {
    vec2 g = p * density;
    vec2 cell = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash(cell + density);
    vec2 jitter = vec2(hash(cell + 56.3), hash(cell - 21.7)) - 0.5;
    float d = length(f - jitter * 0.72);
    float twinkle = 0.74 + 0.26 * sin(uTime * (0.7 + h * 1.4) + h * 110.0);
    return smoothstep(cutoff, 1.0, h) * (exp(-d * d * 780.0) + 0.22 * exp(-d * d * 105.0)) * twinkle;
  }

  float shootingStar(vec2 uv, float period, float offset, vec2 start, vec2 dir) {
    float t = mod(uTime + offset, period);
    if (t > 1.35) return 0.0;
    float prog = t / 1.35;
    vec2 head = start + dir * prog;
    vec2 rel = uv - head;
    vec2 unit = normalize(dir);
    float along = dot(rel, -unit);
    float perp = abs(dot(rel, vec2(-unit.y, unit.x)));
    if (along < 0.0 || along > 0.20) return 0.0;
    float tail = exp(-along * 20.0) * smoothstep(0.0, 0.004, along);
    float fade = sin(prog * 3.1415926);
    float width = exp(-perp * perp * 260000.0);
    return tail * fade * width;
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = vec2((uv.x - 0.5) * mix(clamp(uAspect, 0.85, 2.2), 1.32, uMobile), uv.y);

    // Rich deep-winter sky gradient delicately tinted by aurora
    vec3 horizonCol = mix(vec3(0.032, 0.095, 0.145), uAuroraA * 0.15, 0.34);
    vec3 zenithCol = mix(vec3(0.008, 0.018, 0.048), uAuroraB * 0.09, 0.28);
    vec3 col = mix(horizonCol, zenithCol, smoothstep(0.10, 0.96, uv.y));

    // Soft nebula blush
    col += uAuroraB * 0.09 * exp(-length((uv - vec2(0.74, 0.72)) * vec2(1.9, 2.9)) * 1.9);
    col += uAuroraA * 0.07 * exp(-length((uv - vec2(0.24, 0.62)) * vec2(1.7, 2.6)) * 2.1);
    col += mix(uAuroraA, vec3(0.02, 0.05, 0.07), 0.75) * fbm(vec2(p.x * 5.8, p.y * 10.5)) * sin(uv.y * 3.14159) * 0.24;

    // Multi-scale stars
    vec2 st = vec2(uv.x * uAspect, uv.y);
    float stars = starfield(st, 155.0, 0.70) * 0.68
      + starfield(st, 72.0, 0.92) * 1.02
      + starfield(st, 38.0, 0.975) * 1.35;
    col += vec3(0.76, 0.86, 1.0) * stars * smoothstep(0.18, 0.48, uv.y);

    // Flowing aurora curtains
    vec2 a = p;
    a.y += 0.16 * a.x + 0.032 * sin(a.x * 5.2 + uTime * 0.052);
    vec3 lights = curtain(a, 0.0) * 0.72
      + curtain(a + vec2(0.26, 0.15), 1.0) * 0.58
      + curtain(a - vec2(0.22, 0.02), 2.0) * 0.36;
    col += lights * smoothstep(0.26, 0.58, uv.y);

    // Two gentle shooting stars on staggered loops
    vec2 sUv = vec2(uv.x * uAspect, uv.y);
    float m1 = shootingStar(sUv, 11.5, 2.1, vec2(uAspect * 0.18, 0.88), vec2(0.42, -0.22));
    float m2 = shootingStar(sUv, 17.0, 9.4, vec2(uAspect * 0.78, 0.92), vec2(-0.38, -0.20));
    col += vec3(1.0, 0.95, 0.88) * (m1 + m2) * 1.5;

    // Crescent moon with soft halo
    vec2 moon = (uv - vec2(mix(0.84, 0.80, uMobile), 0.83)) * vec2(uAspect, 1.0);
    float moonR = length(moon);
    float moonMask = 1.0 - smoothstep(0.016, 0.0175, moonR);
    vec2 moonSurf = moon * 60.0;
    float moonLight = 0.56 + 0.26 * fbm(moonSurf * 7.5) + 0.26 * sqrt(max(0.0, 1.0 - length(moonSurf)));
    float crescent = smoothstep(0.016, 0.026, length(moon - vec2(0.009, 0.004)));
    col += vec3(0.88, 0.91, 0.94) * moonMask * moonLight * (0.08 + 0.92 * crescent);
    col += mix(vec3(0.22, 0.28, 0.40), uAuroraA * 0.36, 0.25) * exp(-moonR * 25.0) * 0.55;

    // Subtle film dithering to eliminate gradient banding
    float grain = hash(gl_FragCoord.xy + fract(uTime) * 0.001) - 0.5;
    gl_FragColor = vec4(pow(max(col + grain * 0.010, 0.0), vec3(2.25)), 1.0);
    #include <colorspace_fragment>
  }
`

export function createSky(lite) {
  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const quad = new THREE.PlaneGeometry(2, 2)

  const uniforms = {
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uMobile: { value: 0 },
    uBass: { value: 0 },
    uAuroraA: { value: new THREE.Color('#13e6a3') },
    uAuroraB: { value: new THREE.Color('#6a38b8') },
    uAccent: { value: new THREE.Color('#ff8ea3') },
  }

  const skyMesh = new THREE.Mesh(
    quad,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: screenVertex,
      fragmentShader: skyFragment,
      depthTest: false,
      depthWrite: false,
    }),
  )
  skyMesh.frustumCulled = false
  scene.add(skyMesh)

  const terrainCanvas = document.createElement('canvas')
  const terrainTexture = new THREE.CanvasTexture(terrainCanvas)
  terrainTexture.colorSpace = THREE.SRGBColorSpace

  const terrainMat = new THREE.ShaderMaterial({
    uniforms: {
      uImage: { value: terrainTexture },
      uTint: { value: new THREE.Color('#13e6a3') },
    },
    vertexShader: screenVertex,
    fragmentShader: `
      uniform sampler2D uImage;
      uniform vec3 uTint;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uImage, vUv);
        vec3 tinted = mix(tex.rgb, tex.rgb * (0.68 + uTint * 0.65), 0.22);
        gl_FragColor = vec4(tinted, tex.a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })

  const terrainMesh = new THREE.Mesh(quad, terrainMat)
  terrainMesh.frustumCulled = false
  terrainMesh.renderOrder = 1
  scene.add(terrainMesh)

  return {
    scene,
    camera,
    uniforms,
    terrainUniforms: terrainMat.uniforms,
    resize(width, height) {
      uniforms.uAspect.value = width / Math.max(1, height)
      uniforms.uMobile.value = width < 760 ? 1 : 0
      drawTerrain(terrainCanvas, width, height, lite)
      terrainTexture.needsUpdate = true
    },
    dispose() {
      quad.dispose()
      skyMesh.material.dispose()
      terrainMat.dispose()
      terrainTexture.dispose()
    },
  }
}

function drawTerrain(canvas, width, height, lite) {
  const scale = Math.min(1.5, window.devicePixelRatio || 1)
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const w = width
  const h = height
  const rng = createRng(20261225)
  const narrow = w < 760
  const horizon = narrow ? 0.61 : 0.70

  const fillPoly = (points, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)))
    ctx.closePath()
    ctx.fill()
  }

  // Soft distant alpine ranges
  const ranges = [
    { offset: 0, height: 0.16, color: '#11253a', snow: '#4f6d86', shade: '#17314a', haze: '#102736' },
    { offset: 0.036, height: 0.115, color: '#0d2031', snow: '#3b586d', shade: '#12293a', haze: '#0d2130' },
    { offset: 0.068, height: 0.078, color: '#0a1b2a', snow: '#264252', shade: '#0d2130', haze: '#0a1b27' },
  ]

  for (const [idx, layer] of ranges.entries()) {
    const base = horizon - 0.048 + layer.offset
    const outline = [[-0.14, base]]
    const faces = []
    let x = -0.15 + idx * 0.03
    while (x < 1.2) {
      const span = 0.075 + rng() * 0.16
      const elev = layer.height * (0.4 + rng() * 0.65)
      const peak = x + span * (0.34 + rng() * 0.25)
      const top = base - elev
      const left = [x, base]
      const tip = [peak, top]
      const right = [x + span, base]
      const a = [x + (peak - x) * 0.56, base - elev * 0.52]
      const b = [peak + (x + span - peak) * 0.28, base - elev * 0.68]
      const c = [peak + (x + span - peak) * 0.62, base - elev * 0.34]
      outline.push(left, a, tip, b, c, right)
      faces.push({ tip, right, a, b, c, elev, span })
      x += span * 0.85
    }
    const grad = ctx.createLinearGradient(0, (base - layer.height) * h, 0, (base + 0.06) * h)
    grad.addColorStop(0, layer.color)
    grad.addColorStop(1, layer.haze)
    fillPoly([...outline, [1.2, horizon + 0.1], [-0.2, horizon + 0.1]], grad)

    for (const { tip, right, a, b, c, elev, span } of faces) {
      const [px, py] = tip
      const ridge = [px + span * 0.12, py + elev * 0.74]
      fillPoly([tip, b, c, right, ridge, [px + span * 0.02, py + elev * 0.3]], layer.shade)
      ctx.globalAlpha = 0.58
      fillPoly(
        [
          a,
          tip,
          b,
          [px + span * 0.04, py + elev * 0.22],
          [px + span * 0.055, py + elev * 0.44],
          [px - span * 0.02, py + elev * 0.35],
          [px - span * 0.065, py + elev * 0.49],
        ],
        layer.snow,
      )
      ctx.globalAlpha = 1
    }
  }

  // Horizon evergreen silhouettes
  function pine(x, y, tall, color, widthFactor) {
    const half = tall * widthFactor
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - tall)
    for (let i = 1; i <= 6; i++) {
      const k = i / 6
      const yy = y - tall + tall * k * 0.94
      const xx = half * k
      ctx.lineTo(x - xx, yy)
      ctx.lineTo(x - xx * 0.55, yy - tall * 0.026)
    }
    ctx.lineTo(x - half * 0.1, y)
    ctx.lineTo(x + half * 0.1, y)
    for (let i = 6; i > 0; i--) {
      const k = i / 6
      const yy = y - tall + tall * k * 0.94
      const xx = half * k
      ctx.lineTo(x + xx * 0.5, yy - tall * 0.022)
      ctx.lineTo(x + xx, yy + tall * 0.02)
    }
    ctx.closePath()
    ctx.fill()
  }

  for (let row = 0; row < 3; row++) {
    const y = h * (horizon + row * 0.017)
    const color = ['#122b3d', '#0b1f2e', '#071622'][row]
    for (let x = -18; x < w + 18; x += 5 + rng() * 11) {
      const edge = Math.pow(Math.abs(x / w - 0.5) * 1.9, 1.45)
      pine(x, y + rng() * h * 0.014, (0.012 + rng() * 0.036) * (1 + edge * 0.72) * h, color, 0.18 + rng() * 0.1)
    }
  }

  // Rolling snowy ground field
  const snowGrad = ctx.createLinearGradient(0, (horizon + 0.02) * h, 0, h)
  snowGrad.addColorStop(0, '#0f2738')
  snowGrad.addColorStop(0.22, '#162f42')
  snowGrad.addColorStop(0.58, '#0c1c2c')
  snowGrad.addColorStop(1, '#040a14')
  fillPoly(
    [
      [-0.1, horizon + 0.032],
      [0.08, horizon + 0.041],
      [0.26, horizon + 0.026],
      [0.5, horizon + 0.038],
      [0.74, horizon + 0.026],
      [0.92, horizon + 0.04],
      [1.1, horizon + 0.032],
      [1.1, 1],
      [-0.1, 1],
    ],
    snowGrad,
  )

  // Soft snow drifts
  for (let j = 0; j < 10; j++) {
    const y = h * (horizon + 0.055 + j * 0.024)
    const drift = ctx.createLinearGradient(0, y, 0, y + h * 0.028)
    drift.addColorStop(0, 'rgba(145,190,215,0)')
    drift.addColorStop(0.45, 'rgba(145,190,215,0.08)')
    drift.addColorStop(1, 'rgba(145,190,215,0)')
    ctx.fillStyle = drift
    ctx.beginPath()
    ctx.moveTo(-20, y)
    ctx.bezierCurveTo(w * 0.25, y - h * 0.015, w * 0.72, y + h * 0.026, w + 20, y - h * 0.006)
    ctx.lineTo(w + 20, y + h * 0.016)
    ctx.bezierCurveTo(w * 0.65, y + h * 0.035, w * 0.3, y + h * 0.012, -20, y + h * 0.022)
    ctx.fill()
  }

  // Subtle snow sparkle grain
  const count = lite ? 1800 : 7200
  for (let i = 0; i < count; i++) {
    const x = rng() * w
    const y = h * (horizon + 0.048 + rng() * (0.95 - horizon))
    const depth = (y / h - horizon) * 3
    ctx.fillStyle = rng() < 0.55 ? 'rgba(195,222,240,0.09)' : 'rgba(2,10,22,0.14)'
    ctx.fillRect(x, y, (0.3 + rng() * 3.8) * depth, 0.4 + depth * rng() * 0.9)
  }

  // Foreground framing pines along left/right edges
  for (let i = 0; i < 24; i++) {
    const side = i % 2
    const x = (side ? 0.87 + rng() * 0.16 : rng() * 0.14 - 0.02) * w
    const y = h * (horizon + 0.042 + rng() * 0.026)
    pine(x, y, h * (0.026 + rng() * 0.056) * (narrow ? 0.76 : 1), '#06131e', 0.19 + rng() * 0.09)
  }

  // Soft bottom vignette
  const vig = ctx.createLinearGradient(0, h * 0.76, 0, h)
  vig.addColorStop(0, 'rgba(3,8,16,0)')
  vig.addColorStop(1, 'rgba(3,8,16,0.68)')
  ctx.fillStyle = vig
  ctx.fillRect(0, h * 0.76, w, h * 0.24)
}
