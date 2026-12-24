import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { createSky } from './sky'
import { createTree, TREE_START_Y } from './tree'
import { createFireworks, FIREWORK_PALETTES, FIREWORK_PHRASES } from './fireworks'
import { createRng } from './random'

const TAU = Math.PI * 2
const damp = THREE.MathUtils.damp

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky = sky
    this.scene = scene
    this.camera = camera
    this.needsSwap = false
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene, this.sky.camera)
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
  }
}

function createGroundAurora() {
  const group = new THREE.Group()

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128)
  grad.addColorStop(0, 'rgba(255,255,255,0.44)')
  grad.addColorStop(0.26, 'rgba(200,235,245,0.28)')
  grad.addColorStop(0.56, 'rgba(130,175,205,0.14)')
  grad.addColorStop(1, 'rgba(20,30,45,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  const rng = createRng(9124)
  for (let i = 0; i < 3200; i++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * 124
    const s = 0.25 + rng() * 1.5
    ctx.fillStyle = `rgba(255,255,255,${(1 - r / 124) * 0.22})`
    ctx.fillRect(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, s, s)
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const glowMat = new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color('#63f0c4'),
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(25, 22), glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.y = TREE_START_Y - 0.44
  glow.renderOrder = -4
  group.add(glow)

  // Static inner shimmer ring
  const baseRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffe4a8'),
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  })
  const baseRing = new THREE.Mesh(new THREE.RingGeometry(6.2, 6.26, 128), baseRingMat)
  baseRing.rotation.x = -Math.PI / 2
  baseRing.position.y = TREE_START_Y - 0.42
  baseRing.renderOrder = -3
  group.add(baseRing)

  // Expanding beat-synced ripple rings
  const ripples = []
  for (let i = 0; i < 3; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#63f0c4'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(new THREE.RingGeometry(5.9, 6.08, 128), rMat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = TREE_START_Y - 0.415
    mesh.userData = { progress: i / 3, active: false }
    group.add(mesh)
    ripples.push(mesh)
  }

  let nextRipple = 0
  function triggerRipple() {
    const r = ripples[nextRipple]
    nextRipple = (nextRipple + 1) % ripples.length
    r.userData.progress = 0
    r.userData.active = true
  }

  function update(dt, time, primaryColor, ribbonColor, bass) {
    glowMat.color.lerp(primaryColor, Math.min(1, dt * 4))
    glowMat.opacity = 0.42 + bass * 0.26
    baseRingMat.color.lerp(ribbonColor, Math.min(1, dt * 4))
    baseRingMat.opacity = 0.22 + Math.sin(time * 0.9) * 0.05 + bass * 0.2

    for (const r of ripples) {
      r.material.color.lerp(primaryColor, Math.min(1, dt * 4))
      if (!r.userData.active) continue
      r.userData.progress += dt * 0.52
      if (r.userData.progress >= 1) {
        r.userData.active = false
        r.material.opacity = 0
        continue
      }
      const p = r.userData.progress
      const scale = 0.95 + p * 1.65
      r.scale.set(scale, scale, 1)
      r.material.opacity = (1 - p) * (1 - p) * 0.45
    }
  }

  return { group, triggerRipple, update }
}

function createSnowfall(lite) {
  const maxCount = lite ? 700 : 2000
  const rng = createRng(241225)
  const positions = new Float32Array(maxCount * 3)
  const sizes = new Float32Array(maxCount)
  const seeds = new Float32Array(maxCount)

  for (let i = 0; i < maxCount; i++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * 32
    positions[i * 3] = Math.cos(a) * r
    positions[i * 3 + 1] = rng() * 30
    positions[i * 3 + 2] = Math.sin(a) * r
    sizes[i] = 0.9 + Math.pow(rng(), 3.6) * 4.6
    seeds[i] = rng()
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1))

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixels: { value: 1 },
      uTreble: { value: 0 },
    },
    vertexShader: `
      uniform float uTime, uPixels, uTreble;
      attribute float aSize, aSeed;
      varying float vAlpha, vSpark;
      void main() {
        vec3 p = position;
        float fallSpeed = 0.42 + aSeed * 0.92;
        p.y = mod(p.y - uTime * fallSpeed + 34.0, 30.0) - 10.5;
        p.x += sin(uTime * 0.48 + aSeed * 39.0 + p.y * 0.28) * (0.48 + aSeed * 0.65);
        p.z += cos(uTime * 0.37 + aSeed * 43.0) * 0.62;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float nearFade = smoothstep(2.8, 10.5, -mv.z);
        float groundFade = smoothstep(-9.8, -6.2, p.y);
        vSpark = 0.78 + 0.22 * sin(uTime * 2.5 + aSeed * 72.0) + uTreble * 0.35;
        vAlpha = nearFade * groundFade * (0.26 + aSeed * 0.58) * vSpark;
        gl_PointSize = clamp(aSize * uPixels * 38.0 / max(2.0, -mv.z), 1.0, 14.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vAlpha, vSpark;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p);
        float a = (1.0 - smoothstep(0.05, 0.49, r)) * vAlpha;
        if (a < 0.015) discard;
        vec3 col = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.98, 0.95), clamp(vSpark - 0.75, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })

  const points = new THREE.Points(geo, mat)
  points.frustumCulled = false
  return { points, maxCount, mat }
}

export function createWorld(container, { lite, settings, handRef, audioRef, onStatus, onHeartChange, onFireworksChange, onGrandText }) {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer = new THREE.WebGLRenderer({
    alpha: false,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.autoClear = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.14
  renderer.domElement.setAttribute('aria-label', '极光与飘雪中的 3D 圣诞树，拖动旋转，滚轮缩放，双击绽放星焰')
  container.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog('#0c1f30', 38, 76)

  const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 160)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enablePan = false
  controls.enableDamping = !reduceMotion
  controls.dampingFactor = 0.075
  controls.minDistance = 10
  controls.maxDistance = 46
  controls.minPolarAngle = 0.48
  controls.maxPolarAngle = Math.PI * 0.56
  controls.target.set(0, 0.85, 0)

  const sky = createSky(lite)
  const tree = createTree(lite, settings)
  const ground = createGroundAurora()
  const snow = createSnowfall(lite)
  const fireworks = createFireworks()

  scene.add(tree.root, ground.group, snow.points, fireworks.points)

  // Balanced three-point aurora lighting
  scene.add(new THREE.HemisphereLight('#b8e6fa', '#263442', 1.18))
  const coolKey = new THREE.DirectionalLight('#a4e2ff', 1.8)
  coolKey.position.set(-9, 8, -7)
  const warmKey = new THREE.DirectionalLight('#ffe4b3', 1.75)
  warmKey.position.set(7, 6, 10)
  const rimLight = new THREE.DirectionalLight('#72e6c0', 0.85)
  rimLight.position.set(-6, 3, 8)
  scene.add(coolKey, warmKey, rimLight)

  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envTex = pmrem.fromScene(room, 0.032)
  scene.environment = envTex.texture
  scene.environmentIntensity = 0.42
  room.dispose()
  pmrem.dispose()

  const worldPass = new WorldPass(sky, scene, camera)
  const composer = lite ? null : new EffectComposer(renderer)
  const bloom = lite ? null : new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.52, 0.56)
  const output = lite ? null : new OutputPass()
  if (composer) {
    composer.addPass(worldPass)
    composer.addPass(bloom)
    composer.addPass(output)
  }

  let currentSettings = { ...settings }
  let mode = 'tree' // 'tree' | 'float'
  let heartMode = false
  let heart = 0
  let fireworksButtonMode = false
  let fireworksActive = false
  let lastFireworksActive = false
  let nextRocketAt = 0
  let nextGrandAt = 0
  let grandId = 0
  let paletteBag = []
  let phraseBag = []
  let cnFontBag = []
  let enFontBag = []
  let lastPaletteIdx = -1
  let lastPhraseIdx = -1
  let lastCnFontIdx = -1
  let lastEnFontIdx = -1
  let lastHeartRipple = 0
  let time = 0
  let build = reduceMotion ? 1 : 0
  let spread = 0
  let floating = 0
  let pixels = 1
  let burstWidth = 1
  let status = 'idle'
  let prevFrame = null
  let rafId = 0
  let disposed = false
  let initialSized = false
  let lastPinchBurst = 0
  let lastAutoBurst = 0
  let introBurstFired = false
  let spinVelocity = 0

  function drawShuffled(length, bag, lastIdx) {
    if (bag.length === 0) {
      for (let i = 0; i < length; i++) bag.push(i)
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j], bag[i]]
      }
      if (bag[bag.length - 1] === lastIdx && bag.length > 1) {
        ;[bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]]
      }
    }
    return bag.pop()
  }

  function nextFireworkPalette() {
    const idx = drawShuffled(FIREWORK_PALETTES.length, paletteBag, lastPaletteIdx)
    lastPaletteIdx = idx
    return FIREWORK_PALETTES[idx]
  }

  function nextGrandPhrase() {
    const idx = drawShuffled(FIREWORK_PHRASES.length, phraseBag, lastPhraseIdx)
    lastPhraseIdx = idx
    return FIREWORK_PHRASES[idx]
  }

  function nextGrandFontIndex(isCn) {
    const count = isCn ? 6 : 7
    const bag = isCn ? cnFontBag : enFontBag
    const last = isCn ? lastCnFontIdx : lastEnFontIdx
    const idx = drawShuffled(count, bag, last)
    if (isCn) lastCnFontIdx = idx
    else lastEnFontIdx = idx
    return idx
  }

  const projTmp = new THREE.Vector3()
  function spawnRisingRocket(grand = false) {
    const palette = nextFireworkPalette()
    const aspect = Math.max(0.65, container.clientWidth / Math.max(1, container.clientHeight))
    const spreadX = Math.min(14.5, 10.5 * aspect)
    const side = Math.random() < 0.5 ? -1 : 1
    // Grand text rockets spread freely across a wide natural upper-sky range!
    const grandTargetX = (Math.random() - 0.5) * Math.min(14.0, 9.2 * aspect)
    const startX = grand ? grandTargetX + (Math.random() - 0.5) * 2.2 : side * (3.6 + Math.random() * spreadX)
    const targetX = grand ? grandTargetX : startX + (Math.random() - 0.5) * 2.6
    const targetY = grand ? 4.4 + Math.random() * 4.0 : 3.6 + Math.random() * 5.2
    const z = grand ? -2.2 - Math.random() * 1.8 : -3.5 - Math.random() * 5.5

    fireworks.launchRocket({
      start: new THREE.Vector3(startX, -11.2, z),
      target: new THREE.Vector3(targetX, targetY, z),
      paletteColors: palette,
      grand,
      onExplode: (worldPos) => {
        ground.triggerRipple()
        if (grand) {
          const text = nextGrandPhrase()
          const isCn = /[\u4e00-\u9fff]/.test(text)
          projTmp.copy(worldPos).project(camera)
          // Keep randomly scattered within upper-middle sky, away from edges & top-left blessing text
          const sx = THREE.MathUtils.clamp((projTmp.x * 0.5 + 0.5) * 100, 30, 76)
          const sy = THREE.MathUtils.clamp((-projTmp.y * 0.5 + 0.5) * 100, 14, 38)
          onGrandText?.({
            id: ++grandId,
            text,
            isCn,
            x: sx,
            y: sy,
            colors: palette,
            fontIndex: nextGrandFontIndex(isCn),
          })
        }
      },
    })
  }

  function setFireworksShow(next) {
    fireworksButtonMode = Boolean(next)
  }

  const targetAuroraA = new THREE.Color(settings.auroraA)
  const targetAuroraB = new THREE.Color(settings.auroraB)
  const targetAccent = new THREE.Color(settings.accent)
  const targetPrimary = new THREE.Color(settings.treePrimary)
  const targetRibbon = new THREE.Color(settings.ribbon)

  const audioSmooth = { level: 0, bass: 0, mid: 0, treble: 0 }
  const mouse = { down: false, downAt: 0, dragStart: { x: 0, y: 0 }, moved: false }
  let clickBurst = false
  let pendingClickTimer = null
  const surface = renderer.domElement
  const raycaster = new THREE.Raycaster()

  function getPaletteArray() {
    return [
      currentSettings.treePrimary,
      currentSettings.treeSecondary,
      currentSettings.accent,
      currentSettings.ribbon,
    ]
  }

  function launchFirework(ndcX = (Math.random() - 0.5) * 1.1, ndcY = 0.25 + Math.random() * 0.45, scale = 1) {
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera)
    const origin = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(27 + Math.random() * 6))
    fireworks.burst(origin, getPaletteArray(), lite ? 70 : 120, 5.6, scale)
  }

  function launchCelebration() {
    launchFirework(-0.52, 0.46, 0.95)
    setTimeout(() => !disposed && launchFirework(0.5, 0.54, 1.05), 220)
    setTimeout(() => !disposed && launchFirework(0.0, 0.64, 1.18), 460)
  }

  function setHeart(next) {
    const val = Boolean(next)
    if (val === heartMode) return
    heartMode = val
    onHeartChange?.(val)
    ground.triggerRipple()
    if (val) {
      fireworks.burst(new THREE.Vector3(0, 2.0, 0), getPaletteArray(), lite ? 60 : 110, 4.6, 0.95)
    }
  }

  function replayIntro() {
    heartMode = false
    onHeartChange?.(false)
    build = 0
    introBurstFired = false
    ground.triggerRipple()
  }

  const onPointerDown = (e) => {
    if (e.button !== 0) return
    mouse.down = true
    mouse.downAt = performance.now()
    mouse.moved = false
    mouse.dragStart = { x: e.clientX, y: e.clientY }
  }
  const onPointerMove = (e) => {
    if (!mouse.down) return
    const dx = e.clientX - mouse.dragStart.x
    const dy = e.clientY - mouse.dragStart.y
    if (Math.hypot(dx, dy) > 6) mouse.moved = true
  }
  const onPointerUp = (e) => {
    if (!mouse.down) return
    const wasCleanClick = !mouse.moved && performance.now() - mouse.downAt < 380 && e.target === surface
    mouse.down = false
    mouse.moved = false
    if (wasCleanClick) {
      // Wait briefly so double-click launches fireworks without toggling burst
      clearTimeout(pendingClickTimer)
      pendingClickTimer = setTimeout(() => {
        if (!disposed) clickBurst = !clickBurst
      }, 210)
    }
  }
  const onDoubleClick = (e) => {
    clearTimeout(pendingClickTimer)
    const rect = surface.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
    const y = 1 - ((e.clientY - rect.top) / rect.height) * 2
    launchFirework(x, y, 1.08)
    ground.triggerRipple()
  }

  const keyState = { left: false, right: false }
  const onKeyDown = (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
    if (e.key === 'ArrowLeft') keyState.left = true
    else if (e.key === 'ArrowRight') keyState.right = true
  }
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft') keyState.left = false
    else if (e.key === 'ArrowRight') keyState.right = false
  }

  surface.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  surface.addEventListener('dblclick', onDoubleClick)

  function resize() {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return
    const mobile = w < 760
    const ratio = w / h
    burstWidth = THREE.MathUtils.clamp(ratio * 0.84, 0.48, 1.08)
    pixels = Math.min(lite ? 1 : 1.5, window.devicePixelRatio || 1)
    renderer.setPixelRatio(pixels)
    renderer.setSize(w, h, false)
    if (composer) {
      composer.setPixelRatio(pixels)
      composer.setSize(w, h)
    }
    sky.resize(w, h)
    camera.aspect = ratio
    if (!initialSized) {
      camera.position.set(0, 3.0, mobile ? Math.min(43, Math.max(36, 20.5 / ratio)) : 28.5)
      camera.lookAt(controls.target)
      initialSized = true
    }
    // Keep the tree gracefully framed slightly right of the blessing text on wide screens
    camera.setViewOffset(w, h, mobile ? 0 : -w * 0.045, mobile ? h * 0.04 : -h * 0.015, w, h)
    camera.updateProjectionMatrix()
    controls.update()
  }

  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()

  function updateSettings(next) {
    currentSettings = { ...next }
    targetAuroraA.set(next.auroraA)
    targetAuroraB.set(next.auroraB)
    targetAccent.set(next.accent)
    targetPrimary.set(next.treePrimary)
    targetRibbon.set(next.ribbon)
    tree.applySettings(next)
    snow.points.geometry.setDrawRange(0, Math.round(snow.maxCount * THREE.MathUtils.clamp(next.snowDensity, 0.2, 1)))
  }
  updateSettings(settings)

  function tick(now) {
    if (disposed) return
    rafId = requestAnimationFrame(tick)
    const dt = prevFrame === null ? 1 / 60 : Math.min(0.1, Math.max(0.001, (now - prevFrame) / 1000))
    prevFrame = now
    if (!reduceMotion) time += dt

    // Smooth build-in convergence animation (~3.2 seconds)
    if (build < 1) {
      build = Math.min(1, build + dt * 0.34)
      if (!introBurstFired && build > 0.92) {
        introBurstFired = true
        launchCelebration()
        ground.triggerRipple()
      }
    }

    // Smooth 3-band audio reactivity
    const rawAudio = audioRef.current
    audioSmooth.level = damp(audioSmooth.level, rawAudio.level, 8, dt)
    audioSmooth.bass = damp(audioSmooth.bass, rawAudio.bass, 10, dt)
    audioSmooth.mid = damp(audioSmooth.mid, rawAudio.mid, 8, dt)
    audioSmooth.treble = damp(audioSmooth.treble, rawAudio.treble, 9, dt)

    if (rawAudio.beat > 0.5) {
      rawAudio.beat = 0
      ground.triggerRipple()
      if (now - lastAutoBurst > 2600 && audioSmooth.bass > 0.62) {
        lastAutoBurst = now
        launchFirework((Math.random() - 0.5) * 1.25, 0.34 + Math.random() * 0.36, 0.85)
      }
    }

    // Hand gesture integration
    const h = handRef.current
    const handOpen = h.present && h.gesture === 'open'
    const handPinch = h.present && h.gesture === 'pinch'
    const handFist = h.present && h.gesture === 'fist'
    const handPointUp = h.present && h.gesture === 'pointUp'

    // Continuous fireworks show while index finger points UP (or toggled via top-right button)
    fireworksActive = handPointUp || fireworksButtonMode
    if (fireworksActive !== lastFireworksActive) {
      lastFireworksActive = fireworksActive
      onFireworksChange?.(fireworksActive)
      if (fireworksActive) {
        // Immediate lively kickoff + first grand pyrotechnic text firework quickly (~1.5s)!
        spawnRisingRocket(false)
        spawnRisingRocket(false)
        nextRocketAt = now + 450
        nextGrandAt = now + 1450
      }
    }
    if (fireworksActive) {
      if (now >= nextRocketAt) {
        spawnRisingRocket(false)
        if (Math.random() < 0.3) spawnRisingRocket(false)
        nextRocketAt = now + 480 + Math.random() * 420
      }
      if (now >= nextGrandAt) {
        spawnRisingRocket(true)
        // Minimum 6–9 seconds between every grand firework text!
        nextGrandAt = now + 6000 + Math.random() * 3000
      }
    }

    // Consume one-shot vertical pull events (pull down -> beating heart, pull up / fist -> tree)
    if (h.present && h.pullEvent === 'down') {
      h.pullEvent = null
      clickBurst = false
      setHeart(true)
    } else if (h.present && (h.pullEvent === 'up' || (handFist && heartMode))) {
      h.pullEvent = null
      clickBurst = false
      setHeart(false)
    } else if (handFist && clickBurst) {
      clickBurst = false
    }

    if (handPinch && now - lastPinchBurst > 650) {
      lastPinchBurst = now
      launchFirework(h.x * 2 - 1, 1 - h.y * 2, 1.0)
      ground.triggerRipple()
    }

    // Burst triggers ONLY on explicit click toggle or open-palm gesture — NEVER when dragging/rotating!
    const burstActive = handOpen || clickBurst
    spread = damp(spread, burstActive ? 1 : 0, burstActive ? 6.2 : 5.0, dt)
    if (burstActive && spread > 0.998) spread = 1
    if (!burstActive && spread < 0.001) spread = 0

    floating = damp(floating, mode === 'float' && !heartMode ? 1 : 0, 2.6, dt)
    heart = damp(heart, heartMode ? 1 : 0, 4.4, dt)
    if (heartMode && heart > 0.998) heart = 1
    if (!heartMode && heart < 0.001) heart = 0

    // Pulse ground aurora ripple ring in sync with heartbeat!
    if (heart > 0.55) {
      const bp = (time * 1.15) % 1
      if (bp > 0.12 && bp < 0.18 && now - lastHeartRipple > 700) {
        lastHeartRipple = now
        ground.triggerRipple()
      }
    }

    // Tree / Heart rotation: responsive proportional left/right hand gestures + ArrowLeft/ArrowRight keys!
    let turnDir = null
    if (keyState.left && !keyState.right) turnDir = 'left'
    else if (keyState.right && !keyState.left) turnDir = 'right'
    else if (h.present && !handFist && (h.direction === 'left' || h.direction === 'right')) turnDir = h.direction

    if (turnDir === 'left' || turnDir === 'right') {
      // Smooth clear spin when index finger points left/right or arrow keys held
      const mag = 1.6
      const targetSpin = turnDir === 'left' ? -mag : mag
      spinVelocity = damp(spinVelocity, targetSpin, 6.8, dt)
      tree.root.rotation.y += spinVelocity * dt
    } else if (heartMode) {
      const gentleFacing = Math.sin(time * 0.65) * 0.22
      const cur = ((tree.root.rotation.y + Math.PI) % TAU + TAU) % TAU - Math.PI
      tree.root.rotation.y = damp(cur, gentleFacing, 3.2, dt)
      spinVelocity = 0
    } else {
      const targetSpin = reduceMotion ? 0 : floating > 0.1 ? 0.16 : 0.115
      spinVelocity = damp(spinVelocity, targetSpin, 5.5, dt)
      tree.root.rotation.y += spinVelocity * dt
    }

    controls.update()

    // Smoothly transition sky aurora colors
    const cLerp = Math.min(1, dt * 3.8)
    sky.uniforms.uTime.value = time
    sky.uniforms.uBass.value = audioSmooth.bass
    sky.uniforms.uAuroraA.value.lerp(targetAuroraA, cLerp)
    sky.uniforms.uAuroraB.value.lerp(targetAuroraB, cLerp)
    sky.uniforms.uAccent.value.lerp(targetAccent, cLerp)
    sky.terrainUniforms.uTint.value.lerp(targetAuroraA, cLerp)

    tree.update({
      time,
      dt,
      build,
      spread,
      floating,
      heart,
      burstWidth,
      audio: audioSmooth,
      pixels,
      camera,
    })

    // Ground aurora glow & ripple rings stay 100% synced to active palette colors in BOTH tree & heart mode!
    ground.update(
      dt,
      time,
      targetPrimary,
      targetRibbon,
      audioSmooth.bass + heart * 0.16,
    )

    snow.mat.uniforms.uTime.value = time
    snow.mat.uniforms.uPixels.value = pixels
    snow.mat.uniforms.uTreble.value = audioSmooth.treble

    fireworks.update(dt, pixels)

    const nextStatus = fireworksActive
      ? 'fireworks'
      : turnDir === 'left'
        ? 'left'
        : turnDir === 'right'
          ? 'right'
          : heartMode
            ? 'heart'
            : handPinch
              ? 'pinch'
              : burstActive
                ? 'burst'
                : h.present
                  ? h.gesture === 'fist'
                    ? 'fist'
                    : 'hand'
                  : mode === 'float'
                    ? 'float'
                    : 'idle'
    if (nextStatus !== status) {
      status = nextStatus
      onStatus?.(nextStatus)
    }

    if (composer) composer.render(dt)
    else {
      worldPass.renderToScreen = true
      worldPass.render(renderer, null, null)
    }
  }
  rafId = requestAnimationFrame(tick)

  return {
    updateSettings,
    setMode(next) {
      mode = next
      if (heartMode) setHeart(false)
    },
    setHeart,
    setFireworksShow,
    launchCelebration,
    replayIntro,
    dispose() {
      disposed = true
      clearTimeout(pendingClickTimer)
      cancelAnimationFrame(rafId)
      ro.disconnect()
      controls.dispose()
      surface.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      surface.removeEventListener('dblclick', onDoubleClick)
      tree.dispose()
      sky.dispose()
      fireworks.dispose()
      envTex.dispose()
      bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
