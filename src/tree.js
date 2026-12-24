import * as THREE from 'three'
import { createRng } from './random'

export const TREE_START_Y = -5.6
export const TREE_HEIGHT = 13.4
export const TREE_RADIUS = 5.25
const TAU = Math.PI * 2

function treeWidthAt(t) {
  const tierWave = 0.88 + 0.14 * Math.sin(t * TAU * 7.5 + 0.4) * (1 - t * 0.55)
  return TREE_RADIUS * Math.pow(Math.max(0, 1 - t), 0.82) * (0.86 + 0.14 * Math.min(1, t * 9)) * tierWave
}

function burstPoint(rng) {
  const yaw = rng() * TAU
  const vertical = rng() * 2 - 1
  const reach = Math.pow(rng(), 0.38)
  const horiz = Math.sqrt(Math.max(0, 1 - vertical * vertical)) * reach
  return new THREE.Vector3(
    Math.cos(yaw) * horiz * 20.5,
    1.4 + vertical * reach * 12.2,
    Math.sin(yaw) * horiz * 14.0,
  )
}

function heartPoint(rng) {
  const t = rng() * TAU
  const hx = 16 * Math.pow(Math.sin(t), 3)
  const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
  // 76% on tight luminous outer shell + 24% warm glowing inner core
  const onShell = rng() < 0.76
  const rFactor = onShell ? 0.90 + rng() * 0.12 : 0.20 + Math.pow(rng(), 0.52) * 0.68
  const scale = 0.36
  const x = hx * scale * rFactor
  const y = hy * scale * rFactor + 2.05
  const radial = Math.min(1, rFactor)
  const depthProfile = Math.sqrt(Math.max(0.12, 1 - radial * radial * 0.62))
  const z = (rng() * 2 - 1) * (onShell ? 2.15 : 2.65) * depthProfile * (0.62 + 0.38 * Math.abs(Math.sin(t)))
  return [x, y, z]
}

const particleVertex = `
  uniform float uTime;
  uniform float uBuild;
  uniform float uSpread;
  uniform float uFloating;
  uniform float uHeart;
  uniform float uBurstWidth;
  uniform float uPixels;
  uniform float uBass;
  uniform float uMid;
  uniform float uTreble;
  uniform float uGarland;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform vec3 uRibbon;

  attribute vec3 aDrift;
  attribute vec3 aHeartPos;
  attribute float aColorMix; // 0=primary, 1=secondary, 2=accent, 3=white/frost, 4=ribbon
  attribute float aBrightness;
  attribute float aSeed;
  attribute float aSize;
  attribute float aKind;
  attribute float aHeight;

  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vAlpha;

  void main() {
    float s = aSeed * 6.2831853;
    float hNorm = clamp(aHeight, 0.0, 1.0);

    // Graceful spiral build-in animation
    float buildWindow = smoothstep(hNorm * 0.68, hNorm * 0.68 + 0.32, uBuild);
    float swirlAngle = (1.0 - buildWindow) * (3.6 + hNorm * 2.5);
    float swirlRad = (1.0 - buildWindow) * (4.2 + aSeed * 3.5);

    vec3 basePos = position;
    float ca = cos(swirlAngle);
    float sa = sin(swirlAngle);
    basePos.xz = mat2(ca, -sa, sa, ca) * basePos.xz;
    basePos.xz += normalize(basePos.xz + vec2(0.0001)) * swirlRad;
    basePos.y -= (1.0 - buildWindow) * 3.4;

    // Gentle living breathing motion synced to bass
    float breathe = 1.0 + uBass * 0.028 * (1.0 - hNorm * 0.5);
    basePos.xz *= breathe;

    // Romantic double-peak lub-dub beating 3D heart target
    float beatPhase = fract(uTime * 1.15);
    float lub = exp(-pow((beatPhase - 0.14) * 14.0, 2.0));
    float dub = exp(-pow((beatPhase - 0.30) * 18.0, 2.0)) * 0.65;
    float heartbeat = lub + dub;
    float heartScale = 1.0 + heartbeat * (0.11 + uBass * 0.045);
    vec3 heartCenter = vec3(0.0, 2.15, 0.0);
    vec3 heartTarget = (aHeartPos - heartCenter) * heartScale + heartCenter;
    heartTarget.x += sin(uTime * 1.4 + s) * 0.035;
    heartTarget.y += cos(uTime * 1.2 + s) * 0.035;

    float heartT = smoothstep(0.0, 1.0, uHeart);
    vec3 morphedPos = mix(basePos, heartTarget, heartT);
    float swirlArc = sin(heartT * 3.1415926);
    if (swirlArc > 0.002) {
      float arcAngle = swirlArc * (1.9 + aSeed * 1.6);
      float ch = cos(arcAngle);
      float sh = sin(arcAngle);
      morphedPos.xz = mat2(ch, -sh, sh, ch) * morphedPos.xz;
    }

    // Nebula burst & floating mode
    vec3 target = morphedPos + aDrift * (1.0 - heartT * 0.2);
    target.xz *= uBurstWidth;
    float expansion = mix(uFloating * 0.78, 1.0, uSpread);
    vec3 p = mix(morphedPos, target, expansion);
    p += expansion * vec3(
      sin(uTime * 0.58 + s) * 0.65,
      cos(uTime * 0.45 + s) * 0.58,
      sin(uTime * 0.52 + s) * 0.66
    );

    // Subtle organic sway when built as a tree
    float treeOnly = (1.0 - expansion) * (1.0 - heartT);
    p.x += sin(uTime * 0.8 + hNorm * 4.5 + s * 0.3) * 0.045 * hNorm * treeOnly;
    p.z += cos(uTime * 0.7 + hNorm * 4.1 + s * 0.3) * 0.045 * hNorm * treeOnly;

    // Resolve dynamic palette color directly in shader so color changes are instantaneous & smooth!
    vec3 col;
    if (aColorMix < 0.5) col = uPrimary;
    else if (aColorMix < 1.5) col = uSecondary;
    else if (aColorMix < 2.5) col = uAccent;
    else if (aColorMix < 3.5) col = mix(vec3(0.95, 0.98, 1.0), uSecondary, 0.25);
    else col = uRibbon;

    // Blend harmoniously using the user's active palette colors (primary / accent / ribbon / secondary)!
    vec3 heartCol = mix(
      mix(uPrimary, uAccent, clamp(aSeed * 0.85, 0.0, 1.0)),
      mix(uRibbon, vec3(1.0, 0.98, 0.96), 0.35),
      smoothstep(0.55, 1.0, clamp(aColorMix * 0.32 + 0.1, 0.0, 1.0)) * 0.65
    );
    col = mix(col, heartCol, heartT * 0.9);

    vBurst = smoothstep(0.05, 0.78, uSpread);
    float wave = 0.5 + 0.5 * sin(uTime * (1.4 + aSeed * 3.2) + s * 4.0);
    float chase = pow(0.5 + 0.5 * sin(hNorm * 16.0 - uTime * (2.1 + uMid * 2.4)), 3.2);
    float sparkle = mix(
      0.66 + 0.65 * pow(wave, 2.2) + uTreble * 0.35 * aKind,
      0.86 + 0.25 * wave + 0.42 * chase + uMid * 0.32,
      uGarland
    );

    float audioBoost = 1.0 + uBass * 0.24 + uMid * 0.22 + uTreble * 0.16 * aKind + heartbeat * heartT * 0.38;
    float heartDim = mix(1.0, 0.78, heartT);
    vColor = col * aBrightness * sparkle * audioBoost * (1.0 + 1.15 * vBurst) * heartDim;
    vKind = aKind;
    vAlpha = smoothstep(0.0, 0.18, buildWindow);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float sparkSize = aSize * mix(1.0, 0.90, heartT) + vBurst * (3.2 + 4.8 * aSeed * aSeed) + chase * uGarland * 3.2 * (1.0 - heartT) + heartbeat * heartT * 1.9;
    gl_PointSize = clamp(sparkSize * uPixels * 34.0 / max(1.0, -mv.z) * (1.0 + uBass * 0.08), 0.8, 92.0);
    gl_Position = projectionMatrix * mv;
  }
`

const particleFragment = `
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float core = exp(-r * r * mix(42.0, 16.0, vBurst));
    float halo = exp(-r * r * mix(8.6, 5.8, vBurst)) * (1.0 - smoothstep(0.54, 1.0, r));
    float glint = exp(-abs(p.x) * 34.0 - abs(p.y) * 5.8) + exp(-abs(p.y) * 38.0 - abs(p.x) * 5.8);
    float brightness = (halo * (0.64 + 0.2 * vBurst) + core * 0.86 + glint * vKind * 0.72) * vAlpha;
    if (brightness < 0.014) discard;
    gl_FragColor = vec4(vColor + core * 0.62, brightness);
    #include <colorspace_fragment>
  }
`

function createParticleCloud(rows, sharedUniforms, isGarland = false) {
  const geo = new THREE.BufferGeometry()
  const count = rows.length
  const positions = new Float32Array(count * 3)
  const drifts = new Float32Array(count * 3)
  const hearts = new Float32Array(count * 3)
  const colorMix = new Float32Array(count)
  const brightness = new Float32Array(count)
  const seeds = new Float32Array(count)
  const sizes = new Float32Array(count)
  const kinds = new Float32Array(count)
  const heights = new Float32Array(count)

  for (let i = 0; i < count; i++) {
    const r = rows[i]
    const i3 = i * 3
    positions[i3] = r.position[0]
    positions[i3 + 1] = r.position[1]
    positions[i3 + 2] = r.position[2]
    drifts[i3] = r.drift[0]
    drifts[i3 + 1] = r.drift[1]
    drifts[i3 + 2] = r.drift[2]
    hearts[i3] = r.heart[0]
    hearts[i3 + 1] = r.heart[1]
    hearts[i3 + 2] = r.heart[2]
    colorMix[i] = r.colorMix
    brightness[i] = r.brightness
    seeds[i] = r.seed
    sizes[i] = r.size
    kinds[i] = r.kind
    heights[i] = r.height
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 3))
  geo.setAttribute('aHeartPos', new THREE.BufferAttribute(hearts, 3))
  geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1))
  geo.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1))
  geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1))

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...sharedUniforms,
      uGarland: { value: isGarland ? 1.0 : 0.0 },
    },
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })

  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  return pts
}

function buildTreeParticleRows(count) {
  const rng = createRng(70931)
  const burstRng = createRng(48219)
  const heartRng = createRng(5201314)
  const rows = []
  const tiers = 19

  for (let i = 0; i < count; i++) {
    const mode = rng()
    let x, y, z, hNorm, colorMix, brightness, size, kind

    if (mode < 0.62) {
      // Sculpted drooping bough whorls — unmistakable layered fir silhouette!
      const tierIdx = Math.floor(Math.pow(rng(), 1.24) * tiers)
      const baseH = 0.04 + (tierIdx / (tiers - 1)) * 0.93
      const spokes = Math.max(5, Math.round(15 - baseH * 9))
      const spoke = Math.floor(rng() * spokes)
      const angle = (spoke / spokes) * TAU + tierIdx * 0.87 + (rng() - 0.5) * 0.34
      const along = Math.pow(rng(), 0.65)
      const reach = treeWidthAt(baseH) * (0.24 + along * 0.84)
      const droop = -along * along * 0.52 * (1 - baseH * 0.65) + (rng() - 0.5) * 0.24
      const sideSpread = (rng() - 0.5) * (0.14 + (1 - along) * 0.28)
      const nx = Math.cos(angle)
      const nz = Math.sin(angle)
      x = nx * reach - nz * sideSpread
      z = nz * reach + nx * sideSpread
      y = TREE_START_Y + TREE_HEIGHT * baseH + droop
      hNorm = baseH

      const tip = along > 0.78
      const p = rng()
      colorMix = tip ? (p < 0.48 ? 3 : p < 0.78 ? 0 : 1) : p < 0.58 ? 0 : p < 0.82 ? 1 : 2
      brightness = tip ? 0.56 + rng() * 0.55 : 0.26 + rng() * 0.44
      const b = rng()
      size = tip ? 1.1 + b * b * 4.9 : 0.85 + b * b * 3.4
      kind = tip && b > 0.94 ? 0.82 : b > 0.98 ? 0.6 : 0
    } else if (mode < 0.84) {
      // Inner luminous ethereal cone filling volume softly
      const t = Math.pow(rng(), 1.38) * 0.97
      const angle = rng() * TAU
      const r = treeWidthAt(t) * (0.18 + Math.pow(rng(), 0.7) * 0.72)
      x = Math.cos(angle) * r
      z = Math.sin(angle) * r
      y = TREE_START_Y + TREE_HEIGHT * t + (rng() - 0.5) * 0.35
      hNorm = t
      const p = rng()
      colorMix = p < 0.55 ? 0 : p < 0.82 ? 1 : 2
      brightness = 0.22 + rng() * 0.36
      size = 1.0 + Math.pow(rng(), 2.2) * 3.8
      kind = 0
    } else {
      // Sparkling outer diamond aura halo drifting gently off the branches
      const t = Math.pow(rng(), 1.15) * 0.99
      const angle = rng() * TAU
      const r = treeWidthAt(t) * (0.94 + rng() * 0.32)
      x = Math.cos(angle) * r
      z = Math.sin(angle) * r
      y = TREE_START_Y + TREE_HEIGHT * t + (rng() - 0.5) * 0.5
      hNorm = t
      const p = rng()
      colorMix = p < 0.34 ? 3 : p < 0.62 ? 1 : p < 0.82 ? 2 : 0
      const b = rng()
      brightness = 0.48 + b * 0.75
      size = 1.2 + b * b * (b > 0.96 ? 11.2 : 5.4)
      kind = b > 0.86 ? 0.88 : 0.22
    }

    const target = burstPoint(burstRng)
    rows.push({
      position: [x, y, z],
      drift: [target.x - x, target.y - y, target.z - z],
      heart: heartPoint(heartRng),
      colorMix,
      brightness,
      seed: rng(),
      size,
      kind,
      height: Math.max(0, Math.min(1, hNorm)),
    })
  }
  return rows
}

function createInnerCore() {
  // Subtle translucent frosted pine core that gives sculptural depth without looking blocky
  const group = new THREE.Group()
  const rng = createRng(19843)
  const mat = new THREE.MeshStandardMaterial({
    color: '#081a24',
    emissive: '#09222c',
    emissiveIntensity: 0.24,
    roughness: 0.9,
    metalness: 0.08,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  })
  const cones = []
  const layers = 8
  for (let i = 0; i < layers; i++) {
    const t = i / layers
    const h = 3.2 - t * 1.45
    const r = treeWidthAt(t * 0.86) * 0.74
    const geo = new THREE.ConeGeometry(r, h, 24, 1, true)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.y = TREE_START_Y + TREE_HEIGHT * (0.14 + t * 0.78)
    mesh.rotation.y = rng() * TAU
    group.add(mesh)
    cones.push(mesh)
  }
  return { group, material: mat }
}

function createTwinRibbons(sharedUniforms, lite) {
  const group = new THREE.Group()
  const rng = createRng(88421)

  const curvePoint = (t, phase, dir = 1, radiusBoost = 1.045) => {
    const k = 0.055 + t * 0.905
    const angle = dir * t * TAU * 6.2 + phase
    const r = treeWidthAt(k) * radiusBoost + 0.14 + Math.sin(angle * 2.0 + phase) * 0.08
    const y = TREE_START_Y + TREE_HEIGHT * k + Math.cos(angle * 2.0) * 0.09
    return new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r)
  }

  const samples = lite ? 240 : 380
  const curveA = new THREE.CatmullRomCurve3(Array.from({ length: samples }, (_, i) => curvePoint(i / (samples - 1), 0, 1, 1.05)))
  const curveB = new THREE.CatmullRomCurve3(Array.from({ length: samples }, (_, i) => curvePoint(i / (samples - 1), Math.PI, -1, 1.08)))

  const matA = new THREE.MeshStandardMaterial({
    color: '#ffe4a8',
    emissive: '#ffd188',
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.65,
    transparent: true,
    opacity: 0.68,
  })
  const matB = new THREE.MeshStandardMaterial({
    color: '#9ef2dc',
    emissive: '#63e6c5',
    emissiveIntensity: 0.62,
    roughness: 0.28,
    metalness: 0.6,
    transparent: true,
    opacity: 0.48,
  })

  const tubeA = new THREE.Mesh(new THREE.TubeGeometry(curveA, lite ? 260 : 420, 0.022, 6, false), matA)
  const tubeB = new THREE.Mesh(new THREE.TubeGeometry(curveB, lite ? 260 : 420, 0.015, 5, false), matB)
  group.add(tubeA, tubeB)

  // Glowing traveling pearls along both counter-rotating spirals
  const burstRng = createRng(99317)
  const heartRng = createRng(1314520)
  const bulbRows = []
  const bulbCount = lite ? 220 : 380
  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1)
    const isA = i % 2 === 0
    const pos = (isA ? curveA : curveB).getPointAt(t)
    const target = burstPoint(burstRng)
    const glint = i % 17 === 0
    const accent = i % 9 === 3
    bulbRows.push({
      position: [pos.x, pos.y, pos.z],
      drift: [target.x - pos.x, target.y - pos.y, target.z - pos.z],
      heart: heartPoint(heartRng),
      colorMix: glint ? 3 : accent ? 2 : isA ? 4 : 0,
      brightness: glint ? 1.85 : 1.25 + rng() * 0.3,
      seed: rng(),
      size: glint ? 18.0 : accent ? 10.2 : 6.8 + rng() * 3.0,
      kind: glint ? 0.92 : accent ? 0.24 : 0.05,
      height: t,
    })
  }
  const bulbs = createParticleCloud(bulbRows, sharedUniforms, true)
  group.add(bulbs)

  return { group, matA, matB, tubeA, tubeB, bulbs }
}

function createCrystalSnowflakeGeometry() {
  const positions = []
  const pushSeg = (a, b) => positions.push(a[0], a[1], a[2], b[0], b[1], b[2])
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    const c = Math.cos(a)
    const s = Math.sin(a)
    pushSeg([0, 0, 0], [c, s, 0])
    for (const r of [0.42, 0.72]) {
      const len = r === 0.42 ? 0.25 : 0.18
      for (const side of [-1, 1]) {
        const ba = a + side * 0.82
        pushSeg([c * r, s * r, 0], [c * r + Math.cos(ba) * len, s * r + Math.sin(ba) * len, 0])
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geo
}

function createDecorations(lite) {
  const rng = createRng(55613)
  const burstRng = createRng(33109)
  const group = new THREE.Group()
  const dummy = new THREE.Object3D()

  // Floating 3D glossy baubles
  const ballCount = lite ? 72 : 140
  const ballGeo = new THREE.SphereGeometry(1, 14, 12)
  const ballMat = new THREE.MeshPhysicalMaterial({
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.4,
  })
  const balls = new THREE.InstancedMesh(ballGeo, ballMat, ballCount)
  const capGeo = new THREE.CylinderGeometry(0.42, 0.5, 0.34, 8)
  const capMat = new THREE.MeshStandardMaterial({ color: '#ffd994', metalness: 0.86, roughness: 0.26 })
  const caps = new THREE.InstancedMesh(capGeo, capMat, ballCount)
  balls.frustumCulled = false
  caps.frustumCulled = false

  const ballHomes = []
  const ballKinds = []
  for (let i = 0; i < ballCount; i++) {
    const k = 0.08 + Math.pow(rng(), 1.15) * 0.82
    const a = rng() * TAU
    const r = treeWidthAt(k) * (0.85 + rng() * 0.22)
    const s = 0.095 + Math.pow(rng(), 1.8) * 0.17
    const pos = new THREE.Vector3(Math.cos(a) * r, TREE_START_Y + TREE_HEIGHT * k, Math.sin(a) * r)
    ballHomes.push({
      home: pos,
      target: burstPoint(burstRng),
      scale: s,
      spin: (0.6 + rng() * 1.8) * (rng() < 0.5 ? -1 : 1),
      axis: new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      phase: rng() * TAU,
    })
    ballKinds.push(rng())
    dummy.position.copy(pos)
    dummy.scale.setScalar(s)
    dummy.rotation.set(0, 0, 0)
    dummy.updateMatrix()
    balls.setMatrixAt(i, dummy.matrix)
    dummy.position.set(pos.x, pos.y + s * 0.96, pos.z)
    dummy.updateMatrix()
    caps.setMatrixAt(i, dummy.matrix)
  }
  group.add(balls, caps)

  // Hanging delicate crystal snowflakes around the tree
  const flakeGeo = createCrystalSnowflakeGeometry()
  const flakeMat = new THREE.LineBasicMaterial({
    color: '#e8f7ff',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const flakes = []
  const flakeCount = lite ? 14 : 26
  for (let i = 0; i < flakeCount; i++) {
    const mesh = new THREE.LineSegments(flakeGeo, flakeMat)
    const k = 0.12 + rng() * 0.78
    const a = rng() * TAU
    const r = treeWidthAt(k) * (1.06 + rng() * 0.28)
    const home = new THREE.Vector3(Math.cos(a) * r, TREE_START_Y + TREE_HEIGHT * k, Math.sin(a) * r)
    const scale = 0.18 + rng() * 0.22
    mesh.position.copy(home)
    mesh.scale.setScalar(scale)
    mesh.userData = {
      home,
      target: burstPoint(burstRng),
      scale,
      phase: rng() * TAU,
      spinY: (rng() < 0.5 ? -1 : 1) * (0.28 + rng() * 0.55),
    }
    group.add(mesh)
    flakes.push(mesh)
  }

  // Minimalist frosted gift boxes nestled around the tree base
  const boxCount = lite ? 16 : 26
  const wrapGeo = new THREE.BoxGeometry(1, 1, 1)
  const ribGeo = new THREE.BoxGeometry(1, 1, 1)
  const bowGeo = new THREE.TorusGeometry(0.24, 0.075, 6, 12)
  const wrapMat = new THREE.MeshStandardMaterial({ roughness: 0.46, metalness: 0.26, envMapIntensity: 1.0 })
  const ribMat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.68, envMapIntensity: 1.3 })

  const wraps = new THREE.InstancedMesh(wrapGeo, wrapMat, boxCount)
  const ribA = new THREE.InstancedMesh(ribGeo, ribMat, boxCount)
  const ribB = new THREE.InstancedMesh(ribGeo, ribMat, boxCount)
  const bows = new THREE.InstancedMesh(bowGeo, ribMat, boxCount * 2)
  wraps.frustumCulled = ribA.frustumCulled = ribB.frustumCulled = bows.frustumCulled = false

  const boxData = []
  for (let i = 0; i < boxCount; i++) {
    const a = (i / boxCount) * TAU + (rng() - 0.5) * 0.28
    const dist = 2.6 + Math.pow(rng(), 0.72) * 3.1
    const size = 0.48 + rng() * 0.66
    const tall = size * (0.55 + rng() * 0.62)
    const bx = Math.cos(a) * dist
    const bz = Math.sin(a) * dist
    const by = TREE_START_Y - 0.42 + tall * 0.5
    const rot = rng() * TAU
    boxData.push({
      home: new THREE.Vector3(bx, by, bz),
      target: burstPoint(burstRng),
      size,
      tall,
      rot,
      kind: rng(),
    })
  }
  group.add(wraps, ribA, ribB, bows)

  const colorTmp = new THREE.Color()
  function applyPalette(settings) {
    const p1 = new THREE.Color(settings.treePrimary)
    const p2 = new THREE.Color(settings.treeSecondary)
    const acc = new THREE.Color(settings.accent)
    const rib = new THREE.Color(settings.ribbon)

    for (let i = 0; i < ballCount; i++) {
      const k = ballKinds[i]
      if (k < 0.36) colorTmp.copy(p2)
      else if (k < 0.68) colorTmp.copy(acc)
      else if (k < 0.88) colorTmp.copy(p1)
      else colorTmp.set('#f4f8ff')
      balls.setColorAt(i, colorTmp)
    }
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true

    for (let i = 0; i < boxCount; i++) {
      const k = boxData[i].kind
      const bodyCol = k < 0.45 ? p1.clone().multiplyScalar(0.55) : k < 0.8 ? acc.clone().multiplyScalar(0.62) : new THREE.Color('#dce8ee').multiplyScalar(0.75)
      const bowCol = k < 0.8 ? rib : acc
      wraps.setColorAt(i, bodyCol)
      ribA.setColorAt(i, bowCol)
      ribB.setColorAt(i, bowCol)
      bows.setColorAt(i * 2, bowCol)
      bows.setColorAt(i * 2 + 1, bowCol)
    }
    for (const m of [wraps, ribA, ribB, bows]) {
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }

    flakeMat.color.copy(p2).lerp(new THREE.Color('#ffffff'), 0.65)
    capMat.color.copy(rib)
  }

  const posTmp = new THREE.Vector3()
  const quatTmp = new THREE.Quaternion()
  const eulerTmp = new THREE.Euler()
  const scaleTmp = new THREE.Vector3()

  function update(time, spread, build, burstWidth) {
    const showScale = Math.max(0.001, THREE.MathUtils.smoothstep(build, 0.35, 0.98))
    const rise = Math.sin(spread * Math.PI) * 1.4

    for (let i = 0; i < ballCount; i++) {
      const b = ballHomes[i]
      posTmp.set(
        THREE.MathUtils.lerp(b.home.x, b.target.x * burstWidth, spread),
        THREE.MathUtils.lerp(b.home.y, b.target.y, spread) + rise * 0.45 + Math.sin(time * 0.9 + b.phase) * 0.03,
        THREE.MathUtils.lerp(b.home.z, b.target.z * burstWidth, spread),
      )
      const s = b.scale * showScale
      dummy.position.copy(posTmp)
      dummy.rotation.set(0, time * 0.25 + b.phase, 0)
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      balls.setMatrixAt(i, dummy.matrix)
      dummy.position.y += s * 0.96
      dummy.updateMatrix()
      caps.setMatrixAt(i, dummy.matrix)
    }
    balls.instanceMatrix.needsUpdate = true
    caps.instanceMatrix.needsUpdate = true

    for (const f of flakes) {
      const d = f.userData
      f.position.set(
        THREE.MathUtils.lerp(d.home.x, d.target.x * burstWidth, spread),
        THREE.MathUtils.lerp(d.home.y, d.target.y, spread) + Math.sin(time * 1.1 + d.phase) * 0.14 + rise * 0.7,
        THREE.MathUtils.lerp(d.home.z, d.target.z * burstWidth, spread),
      )
      f.scale.setScalar(d.scale * showScale)
      f.rotation.set(Math.sin(time * 0.4 + d.phase) * 0.28, time * d.spinY + d.phase, Math.cos(time * 0.35 + d.phase) * 0.18)
    }

    for (let i = 0; i < boxCount; i++) {
      const d = boxData[i]
      const bx = THREE.MathUtils.lerp(d.home.x, d.target.x * burstWidth, spread)
      const by = THREE.MathUtils.lerp(d.home.y, Math.max(TREE_START_Y + 0.2, d.target.y), spread) + rise
      const bz = THREE.MathUtils.lerp(d.home.z, d.target.z * burstWidth, spread)
      const bs = showScale
      eulerTmp.set(0, d.rot + spread * 1.4, 0)
      quatTmp.setFromEuler(eulerTmp)

      dummy.position.set(bx, by, bz)
      dummy.quaternion.copy(quatTmp)
      dummy.scale.set(d.size * bs, d.tall * bs, d.size * bs)
      dummy.updateMatrix()
      wraps.setMatrixAt(i, dummy.matrix)

      dummy.scale.set(d.size * 0.16 * bs, d.tall * 1.02 * bs, d.size * 1.015 * bs)
      dummy.updateMatrix()
      ribA.setMatrixAt(i, dummy.matrix)

      dummy.scale.set(d.size * 1.015 * bs, d.tall * 1.022 * bs, d.size * 0.16 * bs)
      dummy.updateMatrix()
      ribB.setMatrixAt(i, dummy.matrix)

      for (let n = 0; n < 2; n++) {
        const sgn = n ? 1 : -1
        dummy.position.set(
          bx + Math.cos(d.rot) * sgn * d.size * 0.13 * bs,
          by + d.tall * 0.56 * bs,
          bz - Math.sin(d.rot) * sgn * d.size * 0.13 * bs,
        )
        dummy.rotation.set(Math.PI * 0.42, d.rot, sgn * 0.28)
        scaleTmp.set(d.size * 0.62 * bs, d.size * 0.42 * bs, d.size * 0.56 * bs)
        dummy.scale.copy(scaleTmp)
        dummy.updateMatrix()
        bows.setMatrixAt(i * 2 + n, dummy.matrix)
      }
    }
    wraps.instanceMatrix.needsUpdate = true
    ribA.instanceMatrix.needsUpdate = true
    ribB.instanceMatrix.needsUpdate = true
    bows.instanceMatrix.needsUpdate = true
  }

  return { group, applyPalette, update }
}

function createStarTopper() {
  const group = new THREE.Group()
  group.position.y = TREE_START_Y + TREE_HEIGHT + 0.58

  const vertices = []
  const colors = []
  const rim = new THREE.Color('#ffd380').multiplyScalar(1.35)
  const core = new THREE.Color('#fff7dc').multiplyScalar(2.6)
  const front = [0, 0, 0.34]
  const back = [0, 0, -0.34]
  const tips = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i * TAU) / 10
    const r = i % 2 ? 0.44 : 1.06
    return [Math.cos(a) * r, Math.sin(a) * r, 0]
  })
  for (let i = 0; i < 10; i++) {
    const a = tips[i]
    const b = tips[(i + 1) % 10]
    vertices.push(...front, ...a, ...b, ...back, ...b, ...a)
    const f = i % 2 ? rim : core
    colors.push(
      f.r, f.g, f.b, core.r, core.g, core.b, rim.r, rim.g, rim.b,
      f.r, f.g, f.b, rim.r, rim.g, rim.b, core.r, core.g, core.b,
    )
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffe6ad',
    vertexColors: true,
    emissive: '#ffbd63',
    emissiveIntensity: 0.95,
    metalness: 0.5,
    roughness: 0.18,
    side: THREE.DoubleSide,
  })
  const starMesh = new THREE.Mesh(geo, mat)

  // Soft diffraction spike halo billboard
  const flareMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#ffe6ad') },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      float spike(vec2 p, float w, float f) {
        return exp(-abs(p.y) * w) * exp(-abs(p.x) * f) * (1.0 - smoothstep(0.55, 1.0, abs(p.x)));
      }
      void main() {
        float r = length(vUv);
        vec2 diag = vec2(vUv.x + vUv.y, vUv.x - vUv.y) * 0.7071;
        float rays = spike(vUv, 150.0, 4.6) * 0.88
          + spike(vUv.yx, 138.0, 5.2) * 0.78
          + (spike(diag, 120.0, 8.0) + spike(diag.yx, 120.0, 8.0)) * 0.36;
        float falloff = pow(max(0.0, 1.0 - r), 2.8);
        float core = 1.05 * exp(-r * r * 52.0);
        float halo = 0.34 * exp(-r * r * 11.5) * falloff;
        float a = (core + halo + rays * falloff) * uIntensity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(uColor * (1.0 + core * 0.45), a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), flareMat)

  const lamp = new THREE.PointLight('#ffe0a3', 10, 16, 1.8)
  group.add(starMesh, flare, lamp)

  return { group, starMesh, flare, mat, flareMat, lamp }
}

function createFireflies(sharedUniforms, lite) {
  const rng = createRng(62171)
  const count = lite ? 80 : 180
  const positions = new Float32Array(count * 3)
  const seeds = new Float32Array(count)
  const sizes = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU
    const r = 1.8 + Math.sqrt(rng()) * 9.5
    positions[i * 3] = Math.cos(a) * r
    positions[i * 3 + 1] = TREE_START_Y + rng() * (TREE_HEIGHT + 4)
    positions[i * 3 + 2] = Math.sin(a) * r
    seeds[i] = rng()
    sizes[i] = 1.6 + Math.pow(rng(), 2) * 3.8
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uPixels: sharedUniforms.uPixels,
      uBass: sharedUniforms.uBass,
      uColorA: sharedUniforms.uPrimary,
      uColorB: sharedUniforms.uSecondary,
    },
    vertexShader: `
      uniform float uTime, uPixels, uBass;
      attribute float aSeed, aSize;
      varying float vAlpha, vMix;
      void main() {
        vec3 p = position;
        float speed = 0.25 + aSeed * 0.42;
        p.y = mod(p.y + uTime * speed + 6.0, 18.0) - 6.0;
        p.x += sin(uTime * 0.42 + aSeed * 35.0) * 0.9;
        p.z += cos(uTime * 0.36 + aSeed * 29.0) * 0.9;
        float heightFade = smoothstep(-5.8, -3.5, p.y) * (1.0 - smoothstep(8.5, 11.8, p.y));
        vAlpha = heightFade * (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.9 + aSeed * 42.0))) * (1.0 + uBass * 0.4);
        vMix = fract(aSeed * 7.3);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(aSize * uPixels * 32.0 / max(1.5, -mv.z), 1.0, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColorA, uColorB;
      varying float vAlpha, vMix;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float glow = exp(-r * r * 6.5);
        vec3 col = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(col * 1.2, glow * vAlpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  return pts
}

function createHeartLines(lite) {
  // Poetic layered glowing silk heart contours + delicate wireframe meridians + twin orbital halos
  const group = new THREE.Group()
  const centerY = 2.05
  group.position.set(0, centerY, 0)

  const makeHeartCurve = (scale, zOffset = 0, wobble = 0) => {
    const segs = lite ? 96 : 160
    const pts = []
    for (let i = 0; i < segs; i++) {
      const t = (i / segs) * TAU
      const hx = 16 * Math.pow(Math.sin(t), 3)
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
      pts.push(new THREE.Vector3(hx * scale, hy * scale, zOffset + Math.sin(t * 2) * wobble))
    }
    return new THREE.CatmullRomCurve3(pts, true)
  }

  // Three nested luminous silk heart ribbons
  const matOuter = new THREE.MeshBasicMaterial({
    color: '#ffe4a8',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const matMid = new THREE.MeshBasicMaterial({
    color: '#63f0c4',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const matEcho = new THREE.MeshBasicMaterial({
    color: '#ff8ea3',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })

  const tubeOuter = new THREE.Mesh(new THREE.TubeGeometry(makeHeartCurve(0.365, 0.25, 0.18), lite ? 120 : 200, 0.036, 6, true), matOuter)
  const tubeBack = new THREE.Mesh(new THREE.TubeGeometry(makeHeartCurve(0.365, -0.25, -0.18), lite ? 120 : 200, 0.028, 5, true), matMid)
  const tubeInner = new THREE.Mesh(new THREE.TubeGeometry(makeHeartCurve(0.30, 0.45, 0.1), lite ? 100 : 160, 0.018, 5, true), matEcho)
  const tubeEcho = new THREE.Mesh(new THREE.TubeGeometry(makeHeartCurve(0.415, -0.55, 0.25), lite ? 100 : 160, 0.015, 5, true), matEcho)
  group.add(tubeOuter, tubeBack, tubeInner, tubeEcho)

  // Delicate harmonic crystalline wireframe threads spanning front & back lobes
  const threadPositions = []
  const meridianCount = lite ? 16 : 26
  for (let i = 0; i < meridianCount; i++) {
    const t = (i / meridianCount) * TAU
    const hx = 16 * Math.pow(Math.sin(t), 3) * 0.362
    const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.362
    const depth = 1.65 * (0.55 + 0.45 * Math.abs(Math.sin(t)))
    const steps = 8
    for (let s = 0; s < steps; s++) {
      const a1 = -Math.PI * 0.5 + (s / steps) * Math.PI
      const a2 = -Math.PI * 0.5 + ((s + 1) / steps) * Math.PI
      const f1 = Math.cos(a1)
      const f2 = Math.cos(a2)
      threadPositions.push(
        hx * (0.28 + f1 * 0.72), hy * (0.28 + f1 * 0.72), Math.sin(a1) * depth,
        hx * (0.28 + f2 * 0.72), hy * (0.28 + f2 * 0.72), Math.sin(a2) * depth,
      )
    }
  }
  const threadGeo = new THREE.BufferGeometry()
  threadGeo.setAttribute('position', new THREE.Float32BufferAttribute(threadPositions, 3))
  const threadMat = new THREE.LineBasicMaterial({
    color: '#ffe4a8',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const threads = new THREE.LineSegments(threadGeo, threadMat)
  group.add(threads)

  // Twin tilted gossamer orbital halo rings gently circling the beating heart
  const makeOrbit = (rx, ry, rotX, rotY, rotZ) => {
    const pts = Array.from({ length: 128 }, (_, i) => {
      const a = (i / 128) * TAU
      return new THREE.Vector3(Math.cos(a) * rx, Math.sin(a) * ry, 0)
    })
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    const mat = new THREE.LineBasicMaterial({
      color: '#ffe4a8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    const loop = new THREE.LineLoop(geo, mat)
    loop.rotation.set(rotX, rotY, rotZ)
    return { loop, mat, rx, ry }
  }
  const orbitA = makeOrbit(8.4, 2.55, 0.28, -0.18, 0.24)
  const orbitB = makeOrbit(7.6, 2.25, -0.32, 0.24, -0.30)
  group.add(orbitA.loop, orbitB.loop)

  // Two luminous tiny traveling pearls sliding smoothly along the orbital halos
  const pearlGeo = new THREE.SphereGeometry(0.14, 12, 10)
  const pearlMat = new THREE.MeshBasicMaterial({
    color: '#fff8ec',
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const pearlA = new THREE.Mesh(pearlGeo, pearlMat)
  const pearlB = new THREE.Mesh(pearlGeo, pearlMat)
  orbitA.loop.add(pearlA)
  orbitB.loop.add(pearlB)

  function update(time, heart, beatPulse, colors, bass) {
    const vis = THREE.MathUtils.smoothstep(heart, 0.12, 0.92)
    group.visible = vis > 0.005
    if (!group.visible) return

    const pulseScale = 1.0 + beatPulse * (0.105 + bass * 0.04)
    const appear = 0.5 + 0.5 * vis
    group.scale.setScalar(appear * pulseScale)

    // Sync EVERY glowing heart line directly to the user's chosen palette!
    matOuter.color.copy(colors.ribbon).lerp(new THREE.Color('#ffffff'), 0.28)
    matMid.color.copy(colors.primary)
    matEcho.color.copy(colors.accent)
    threadMat.color.copy(colors.primary).lerp(colors.secondary, 0.4)
    orbitA.mat.color.copy(colors.ribbon)
    orbitB.mat.color.copy(colors.accent)
    pearlMat.color.copy(colors.secondary).lerp(new THREE.Color('#ffffff'), 0.45)

    matOuter.opacity = vis * (0.58 + beatPulse * 0.34)
    matMid.opacity = vis * (0.36 + beatPulse * 0.22)
    matEcho.opacity = vis * (0.28 + Math.sin(time * 1.4) * 0.08 + beatPulse * 0.18)
    threadMat.opacity = vis * (0.15 + beatPulse * 0.12)
    orbitA.mat.opacity = vis * (0.44 + bass * 0.18)
    orbitB.mat.opacity = vis * (0.34 + bass * 0.16)
    pearlMat.opacity = vis * 0.92

    tubeEcho.rotation.z = Math.sin(time * 0.8) * 0.035
    tubeInner.rotation.z = -Math.sin(time * 0.9) * 0.025
    orbitA.loop.rotation.z = 0.24 + Math.sin(time * 0.45) * 0.06
    orbitB.loop.rotation.z = -0.30 + Math.cos(time * 0.4) * 0.07

    const a1 = time * 0.72
    const a2 = -time * 0.58 + Math.PI
    pearlA.position.set(Math.cos(a1) * orbitA.rx, Math.sin(a1) * orbitA.ry, 0)
    pearlB.position.set(Math.cos(a2) * orbitB.rx, Math.sin(a2) * orbitB.ry, 0)
    pearlA.scale.setScalar(1 + beatPulse * 0.55)
    pearlB.scale.setScalar(1 + beatPulse * 0.45)
  }

  return { group, update }
}

export function createTree(lite, initialSettings) {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const sharedUniforms = {
    uTime: { value: 0 },
    uBuild: { value: 0 },
    uSpread: { value: 0 },
    uFloating: { value: 0 },
    uHeart: { value: 0 },
    uBurstWidth: { value: 1 },
    uPixels: { value: 1 },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uTreble: { value: 0 },
    uPrimary: { value: new THREE.Color(initialSettings.treePrimary) },
    uSecondary: { value: new THREE.Color(initialSettings.treeSecondary) },
    uAccent: { value: new THREE.Color(initialSettings.accent) },
    uRibbon: { value: new THREE.Color(initialSettings.ribbon) },
  }

  const innerCore = createInnerCore()
  const ribbons = createTwinRibbons(sharedUniforms, lite)
  const decor = createDecorations(lite)
  const topper = createStarTopper()
  const fireflies = createFireflies(sharedUniforms, lite)
  const heartLines = createHeartLines(lite)
  const heartGlow = new THREE.PointLight('#63f0c4', 0, 22, 1.8)
  heartGlow.position.set(0, 2.15, 2.6)

  // Keep bulbs in root so they morph into the heart cleanly even when ornaments dissolve!
  ribbons.group.remove(ribbons.bulbs)
  body.add(innerCore.group, ribbons.group, decor.group, topper.group)
  root.add(ribbons.bulbs, heartLines.group, fireflies, heartGlow)

  let particleCount = initialSettings.particles
  let cloud = createParticleCloud(buildTreeParticleRows(lite ? Math.min(particleCount, 3800) : particleCount), sharedUniforms, false)
  root.add(cloud)

  const targetColors = {
    primary: new THREE.Color(initialSettings.treePrimary),
    secondary: new THREE.Color(initialSettings.treeSecondary),
    accent: new THREE.Color(initialSettings.accent),
    ribbon: new THREE.Color(initialSettings.ribbon),
    star: new THREE.Color(initialSettings.star),
  }

  function applySettings(settings) {
    targetColors.primary.set(settings.treePrimary)
    targetColors.secondary.set(settings.treeSecondary)
    targetColors.accent.set(settings.accent)
    targetColors.ribbon.set(settings.ribbon)
    targetColors.star.set(settings.star)
    decor.applyPalette(settings)

    const nextCount = lite ? Math.min(settings.particles, 3800) : settings.particles
    if (nextCount !== particleCount) {
      particleCount = nextCount
      root.remove(cloud)
      cloud.geometry.dispose()
      cloud.material.dispose()
      cloud = createParticleCloud(buildTreeParticleRows(nextCount), sharedUniforms, false)
      root.add(cloud)
    }
  }
  applySettings(initialSettings)

  function update({ time, dt, build, spread, floating, heart = 0, burstWidth, audio, pixels, camera }) {
    const colorLerp = Math.min(1, dt * 4.5)
    sharedUniforms.uPrimary.value.lerp(targetColors.primary, colorLerp)
    sharedUniforms.uSecondary.value.lerp(targetColors.secondary, colorLerp)
    sharedUniforms.uAccent.value.lerp(targetColors.accent, colorLerp)
    sharedUniforms.uRibbon.value.lerp(targetColors.ribbon, colorLerp)

    sharedUniforms.uTime.value = time
    sharedUniforms.uBuild.value = build
    sharedUniforms.uSpread.value = spread
    sharedUniforms.uFloating.value = floating
    sharedUniforms.uHeart.value = heart
    sharedUniforms.uBurstWidth.value = burstWidth
    sharedUniforms.uPixels.value = pixels
    sharedUniforms.uBass.value = audio.bass
    sharedUniforms.uMid.value = audio.mid
    sharedUniforms.uTreble.value = audio.treble

    const nonHeart = Math.max(0, 1 - THREE.MathUtils.smoothstep(heart, 0.05, 0.55))

    // Inner core softly follows primary color and dissolves cleanly when bursting or morphing to heart
    innerCore.material.color.copy(sharedUniforms.uPrimary.value).multiplyScalar(0.11)
    innerCore.material.emissive.copy(sharedUniforms.uPrimary.value).multiplyScalar(0.12)
    const coreVis = (1 - THREE.MathUtils.smoothstep(spread, 0.04, 0.58)) * THREE.MathUtils.smoothstep(build, 0.2, 0.92) * (1 - floating) * nonHeart
    innerCore.material.opacity = 0.20 * coreVis
    innerCore.group.visible = coreVis > 0.01

    // Ribbons recolor smoothly and dissolve during nebula burst or heart morph
    ribbons.matA.color.copy(sharedUniforms.uRibbon.value)
    ribbons.matA.emissive.copy(sharedUniforms.uRibbon.value)
    ribbons.matA.emissiveIntensity = 0.72 + audio.mid * 0.7
    ribbons.matB.color.copy(sharedUniforms.uPrimary.value)
    ribbons.matB.emissive.copy(sharedUniforms.uPrimary.value)
    ribbons.matB.emissiveIntensity = 0.56 + audio.bass * 0.65
    const ribVis = (1 - THREE.MathUtils.smoothstep(spread, 0.08, 0.65)) * THREE.MathUtils.smoothstep(build, 0.15, 0.95) * (1 - floating) * nonHeart
    ribbons.matA.opacity = 0.68 * ribVis
    ribbons.matB.opacity = 0.52 * ribVis
    ribbons.tubeA.visible = ribVis > 0.02
    ribbons.tubeB.visible = ribVis > 0.02

    // Floating / Heart mode gracefully shrinks ornaments so pure particle nebula/heart shines
    const bodyScale = Math.max(0.001, (1 - floating * 0.98) * (1 - THREE.MathUtils.smoothstep(heart, 0.04, 0.68)))
    body.visible = bodyScale > 0.015
    body.scale.setScalar(bodyScale)

    // Palette-synced glow & delicate luminous silk lines pulsing with heartbeat
    const bp = (time * 1.15) % 1
    const beatPulse = Math.exp(-Math.pow((bp - 0.14) * 14, 2)) + Math.exp(-Math.pow((bp - 0.30) * 18, 2)) * 0.65
    heartGlow.color.copy(sharedUniforms.uPrimary.value).lerp(sharedUniforms.uAccent.value, 0.45)
    heartGlow.intensity = heart * (9 + beatPulse * 14 + audio.bass * 6)
    heartLines.update(time, heart, beatPulse, {
      primary: sharedUniforms.uPrimary.value,
      secondary: sharedUniforms.uSecondary.value,
      accent: sharedUniforms.uAccent.value,
      ribbon: sharedUniforms.uRibbon.value,
    }, audio.bass)

    // Star topper gleams with build-in & music beat
    const starAppear = THREE.MathUtils.smoothstep(build, 0.68, 1.0) * nonHeart
    topper.group.scale.setScalar(Math.max(0.001, starAppear * (1 + audio.bass * 0.22)))
    topper.starMesh.rotation.y = Math.sin(time * 0.52) * 0.65
    topper.starMesh.rotation.z = Math.sin(time * 0.64) * 0.08
    topper.flare.quaternion.copy(camera.quaternion)
    topper.mat.color.lerp(targetColors.star, colorLerp)
    topper.mat.emissive.lerp(targetColors.star, colorLerp)
    topper.flareMat.uniforms.uColor.value.lerp(targetColors.star, colorLerp)
    topper.flareMat.uniforms.uIntensity.value = (0.72 + audio.bass * 0.68) * starAppear
    topper.lamp.color.lerp(targetColors.star, colorLerp)
    topper.lamp.intensity = (6.5 + audio.bass * 12) * starAppear

    decor.update(time, spread, build, burstWidth)
  }

  return {
    root,
    topperGroup: topper.group,
    applySettings,
    update,
    dispose() {
      cloud.geometry.dispose()
      cloud.material.dispose()
      root.traverse((obj) => {
        obj.geometry?.dispose()
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
          else obj.material.dispose()
        }
      })
    },
  }
}
