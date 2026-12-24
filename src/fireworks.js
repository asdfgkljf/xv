import * as THREE from 'three'

const MAX_PARTICLES = 1800

const vertexShader = `
  uniform float uPixels;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixels * 32.0 / max(1.5, -mv.z), 0.0, 52.0);
    gl_Position = projectionMatrix * mv;
  }
`

const fragmentShader = `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * 18.0);
    float halo = exp(-r * r * 4.5) * (1.0 - smoothstep(0.55, 1.0, r));
    float alpha = (core * 0.9 + halo * 0.45) * vAlpha;
    gl_FragColor = vec4(vColor + core * 0.6, alpha);
    #include <colorspace_fragment>
  }
`

export function createFireworks() {
  const positions = new Float32Array(MAX_PARTICLES * 3)
  const velocities = new Float32Array(MAX_PARTICLES * 3)
  const colors = new Float32Array(MAX_PARTICLES * 3)
  const sizes = new Float32Array(MAX_PARTICLES)
  const alphas = new Float32Array(MAX_PARTICLES)
  const ages = new Float32Array(MAX_PARTICLES)
  const lives = new Float32Array(MAX_PARTICLES)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1))

  const mat = new THREE.ShaderMaterial({
    uniforms: { uPixels: { value: 1 } },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })

  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false

  let cursor = 0
  const tempColor = new THREE.Color()

  function burst(origin, paletteColors, count = 110, speed = 5.2, scale = 1) {
    for (let i = 0; i < count; i++) {
      const idx = cursor
      cursor = (cursor + 1) % MAX_PARTICLES
      const i3 = idx * 3

      // Fibonacci-ish soft spherical distribution with slight ring elegance
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const v = speed * (0.45 + Math.pow(Math.random(), 0.55) * 0.85) * scale

      positions[i3] = origin.x + (Math.random() - 0.5) * 0.12
      positions[i3 + 1] = origin.y + (Math.random() - 0.5) * 0.12
      positions[i3 + 2] = origin.z + (Math.random() - 0.5) * 0.12

      velocities[i3] = Math.sin(phi) * Math.cos(theta) * v
      velocities[i3 + 1] = Math.cos(phi) * v + 0.9 * scale
      velocities[i3 + 2] = Math.sin(phi) * Math.sin(theta) * v

      const baseHex = paletteColors[i % paletteColors.length]
      tempColor.set(baseHex)
      if (Math.random() < 0.25) tempColor.lerp(new THREE.Color('#fff8e6'), 0.65)
      tempColor.multiplyScalar(1.25 + Math.random() * 0.55)

      colors[i3] = tempColor.r
      colors[i3 + 1] = tempColor.g
      colors[i3 + 2] = tempColor.b

      sizes[idx] = (1.6 + Math.random() * 3.8) * scale
      ages[idx] = 0
      lives[idx] = 1.45 + Math.random() * 1.15
      alphas[idx] = 1
    }
  }

  function update(dt, pixels) {
    mat.uniforms.uPixels.value = pixels
    const drag = Math.exp(-1.55 * dt)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (lives[i] <= 0) {
        alphas[i] = 0
        continue
      }
      ages[i] += dt
      const t = ages[i] / lives[i]
      if (t >= 1) {
        lives[i] = 0
        alphas[i] = 0
        continue
      }
      const i3 = i * 3
      velocities[i3] *= drag
      velocities[i3 + 1] = velocities[i3 + 1] * drag - 2.35 * dt
      velocities[i3 + 2] *= drag
      positions[i3] += velocities[i3] * dt
      positions[i3 + 1] += velocities[i3 + 1] * dt
      positions[i3 + 2] += velocities[i3 + 2] * dt

      const fadeIn = Math.min(1, ages[i] / 0.08)
      const fadeOut = 1 - Math.pow(t, 1.6)
      const twinkle = 0.72 + 0.28 * Math.sin(ages[i] * 18 + i)
      alphas[i] = fadeIn * fadeOut * twinkle
    }
    geo.attributes.position.needsUpdate = true
    geo.attributes.aColor.needsUpdate = true
    geo.attributes.aSize.needsUpdate = true
    geo.attributes.aAlpha.needsUpdate = true
  }

  return {
    points,
    burst,
    update,
    dispose() {
      geo.dispose()
      mat.dispose()
    },
  }
}
