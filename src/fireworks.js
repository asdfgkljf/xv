import * as THREE from 'three'

const MAX_PARTICLES = 4500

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
    gl_PointSize = clamp(aSize * uPixels * 34.0 / max(1.5, -mv.z), 0.0, 62.0);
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
    float alpha = (core * 0.92 + halo * 0.48) * vAlpha;
    gl_FragColor = vec4(vColor + core * 0.58, alpha);
    #include <colorspace_fragment>
  }
`

export const FIREWORK_PALETTES = [
  ['#63f0c4', '#ffe49e', '#38d9ff'],
  ['#ff7eb6', '#ffd6e7', '#ff4f9a'],
  ['#70e1ff', '#e8f8ff', '#8f9dff'],
  ['#ffd166', '#fff2cc', '#ff8c42'],
  ['#c792ff', '#f0dcff', '#ff7eb6'],
  ['#ff8a65', '#ffe0b2', '#ff5c8d'],
  ['#5efce8', '#c7fff8', '#88a8ff'],
  ['#ff6ec7', '#ffd166', '#9b5de5'],
  ['#82aaff', '#c3e8ff', '#f78c6c'],
  ['#ffe5b4', '#ffffff', '#ffb6c1'],
]

export const FIREWORK_PHRASES = [
  'Merry Christmas XJY',
  '天天开心',
  '岁岁平安',
  '平安喜乐',
  '好运加倍',
  '心想事成',
  '好运连连',
  '甜甜蜜蜜',
]

export function createFireworks() {
  const positions = new Float32Array(MAX_PARTICLES * 3)
  const velocities = new Float32Array(MAX_PARTICLES * 3)
  const colors = new Float32Array(MAX_PARTICLES * 3)
  const sizes = new Float32Array(MAX_PARTICLES)
  const alphas = new Float32Array(MAX_PARTICLES)
  const ages = new Float32Array(MAX_PARTICLES)
  const lives = new Float32Array(MAX_PARTICLES)
  const gravities = new Float32Array(MAX_PARTICLES)
  const drags = new Float32Array(MAX_PARTICLES)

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
  const rockets = []
  const tempColor = new THREE.Color()

  function spawnParticle(pos, vel, hex, size, life, gravity = 2.15, drag = 1.5, boost = 1.6) {
    const idx = cursor
    cursor = (cursor + 1) % MAX_PARTICLES
    const i3 = idx * 3
    positions[i3] = pos.x
    positions[i3 + 1] = pos.y
    positions[i3 + 2] = pos.z
    velocities[i3] = vel.x
    velocities[i3 + 1] = vel.y
    velocities[i3 + 2] = vel.z

    tempColor.set(hex)
    if (Math.random() < 0.2) tempColor.lerp(new THREE.Color('#fff9ee'), 0.6)
    tempColor.multiplyScalar(boost)
    colors[i3] = tempColor.r
    colors[i3 + 1] = tempColor.g
    colors[i3 + 2] = tempColor.b

    sizes[idx] = size
    ages[idx] = 0
    lives[idx] = life
    alphas[idx] = 1
    gravities[idx] = gravity
    drags[idx] = drag
  }

  function burst(origin, paletteColors, count = 165, speed = 7.2, scale = 1.2, pattern = 'sphere') {
    const vel = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      let theta, phi, v
      if (pattern === 'ring') {
        theta = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.08
        phi = Math.PI * 0.5 + (Math.random() - 0.5) * 0.14
        v = speed * (0.86 + Math.random() * 0.22) * scale
      } else if (pattern === 'chrysanthemum') {
        theta = Math.random() * Math.PI * 2
        phi = Math.acos(2 * Math.random() - 1)
        const layer = i % 3 === 0 ? 1.15 : i % 3 === 1 ? 0.78 : 0.52
        v = speed * layer * (0.9 + Math.random() * 0.18) * scale
      } else {
        theta = Math.random() * Math.PI * 2
        phi = Math.acos(2 * Math.random() - 1)
        v = speed * (0.45 + Math.pow(Math.random(), 0.55) * 0.85) * scale
      }

      vel.set(Math.sin(phi) * Math.cos(theta) * v, Math.cos(phi) * v + 0.8 * scale, Math.sin(phi) * Math.sin(theta) * v)
      const jitterPos = {
        x: origin.x + (Math.random() - 0.5) * 0.12,
        y: origin.y + (Math.random() - 0.5) * 0.12,
        z: origin.z + (Math.random() - 0.5) * 0.12,
      }
      const hex = paletteColors[i % paletteColors.length]
      spawnParticle(
        jitterPos,
        vel,
        hex,
        (2.4 + Math.random() * 4.4) * scale,
        1.75 + Math.random() * 1.35,
        pattern === 'willow' ? 3.1 : 2.05,
        pattern === 'willow' ? 1.05 : 1.45,
        1.6 + Math.random() * 0.65,
      )
    }
  }

  function launchRocket({ start, target, paletteColors, grand = false, onExplode }) {
    const travelTime = grand ? 1.15 : 0.82 + Math.random() * 0.34
    const dx = target.x - start.x
    const dy = target.y - start.y
    const dz = target.z - start.z
    rockets.push({
      pos: start.clone(),
      vel: new THREE.Vector3(dx / travelTime, dy / travelTime, dz / travelTime),
      targetY: target.y,
      elapsed: 0,
      travelTime,
      paletteColors,
      grand,
      onExplode,
      trailAccum: 0,
    })
  }

  function update(dt, pixels) {
    mat.uniforms.uPixels.value = pixels

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]
      r.elapsed += dt
      r.pos.addScaledVector(r.vel, dt)
      const progress = Math.min(1, r.elapsed / r.travelTime)
      const tailColor = r.grand ? '#ffe8a8' : r.paletteColors[0]

      r.trailAccum += dt
      const emitStep = r.grand ? 0.009 : 0.013
      while (r.trailAccum >= emitStep) {
        r.trailAccum -= emitStep
        spawnParticle(
          {
            x: r.pos.x + (Math.random() - 0.5) * (r.grand ? 0.16 : 0.1),
            y: r.pos.y + (Math.random() - 0.5) * 0.1,
            z: r.pos.z + (Math.random() - 0.5) * 0.1,
          },
          {
            x: (Math.random() - 0.5) * (r.grand ? 1.1 : 0.65),
            y: -1.6 - Math.random() * 1.6,
            z: (Math.random() - 0.5) * 0.6,
          },
          Math.random() < 0.3 ? '#fff8e3' : tailColor,
          r.grand ? 5.6 + Math.random() * 2.8 : 3.4 + Math.random() * 2.0,
          r.grand ? 0.72 + Math.random() * 0.35 : 0.48 + Math.random() * 0.28,
          1.4,
          1.65,
          r.grand ? 2.2 : 1.75,
        )
      }

      spawnParticle(
        r.pos,
        { x: 0, y: 0.1, z: 0 },
        '#fffaf0',
        r.grand ? 8.6 : 5.4,
        0.11,
        0,
        1,
        2.5,
      )

      if (progress >= 1 || r.pos.y >= r.targetY) {
        if (r.grand) {
          // Grand multi-layer vivid starburst explosion framing the blooming blessing text!
          burst(r.pos, r.paletteColors, 270, 9.6, 1.58, 'chrysanthemum')
          burst(r.pos, ['#fff8dc', ...r.paletteColors], 130, 6.8, 1.4, 'ring')
        } else {
          const patterns = ['sphere', 'chrysanthemum', 'ring', 'willow']
          const pattern = patterns[Math.floor(Math.random() * patterns.length)]
          burst(r.pos, r.paletteColors, 165, 7.2, 1.25 + Math.random() * 0.28, pattern)
        }
        r.onExplode?.(r.pos.clone(), r.paletteColors, r.grand)
        rockets.splice(i, 1)
      }
    }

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
      const drag = Math.exp(-drags[i] * dt)
      velocities[i3] *= drag
      velocities[i3 + 1] = velocities[i3 + 1] * drag - gravities[i] * dt
      velocities[i3 + 2] *= drag
      positions[i3] += velocities[i3] * dt
      positions[i3 + 1] += velocities[i3 + 1] * dt
      positions[i3 + 2] += velocities[i3 + 2] * dt

      const fadeIn = Math.min(1, ages[i] / 0.06)
      const fadeOut = 1 - Math.pow(t, 1.55)
      const twinkle = 0.7 + 0.3 * Math.sin(ages[i] * 19 + i)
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
    launchRocket,
    update,
    dispose() {
      rockets.length = 0
      geo.dispose()
      mat.dispose()
    },
  }
}
