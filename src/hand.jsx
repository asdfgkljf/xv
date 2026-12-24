import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, ChevronDown, ChevronUp, RotateCw } from 'lucide-react'
import { createHandTracker, idleHand } from './hand-gesture'

const handLinks = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

const LOCAL_BASE = new URL('./mediapipe/hands/', location.href).href
const CDN_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/'
const INIT_TIMEOUT_MS = 20000

async function probeBase(baseUrl, timeoutMs = 3500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(baseUrl + 'hands.binarypb', {
      method: 'HEAD',
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) throw new Error('probe-failed')
    return baseUrl
  } finally {
    clearTimeout(timer)
  }
}

async function orderSources(isLocalHost) {
  const local = { base: LOCAL_BASE, label: '加载轻量手势模型' }
  const cdn = { base: CDN_BASE, label: '加速源加载模型' }
  if (isLocalHost) return [local]
  try {
    const winner = await Promise.any([probeBase(LOCAL_BASE), probeBase(CDN_BASE)])
    return winner === CDN_BASE ? [cdn, local] : [local, cdn]
  } catch {
    return [cdn, local]
  }
}

const loadedScripts = new Map()
function loadScript(src, timeoutMs = 15000) {
  if (loadedScripts.has(src)) return loadedScripts.get(src)
  const promise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.crossOrigin = 'anonymous'
    const timer = setTimeout(() => {
      script.remove()
      loadedScripts.delete(src)
      reject(new Error('script-timeout'))
    }, timeoutMs)
    script.onload = () => {
      clearTimeout(timer)
      resolve()
    }
    script.onerror = () => {
      clearTimeout(timer)
      script.remove()
      loadedScripts.delete(src)
      reject(new Error('script-error'))
    }
    document.head.append(script)
  })
  loadedScripts.set(src, promise)
  return promise
}

function withTimeout(promise, ms, code = 'timeout') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(code)), ms)
    promise.then(
      (val) => {
        clearTimeout(timer)
        resolve(val)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

const GESTURE_LABELS = {
  idle: '将手掌置于镜头前',
  hover: '食指指左/指右旋转 · 指上烟花 · 下拉爱心',
  left: '← 食指指左 · 向左旋转',
  right: '→ 食指指右 · 向右旋转',
  pointUp: '☝ 食指指上 · 烟花盛典',
  down: '↓ 往下拉 · 跳动爱心',
  up: '↑ 上抬 · 变回圣诞树',
  open: '张掌 · 星光绽放',
  fist: '握拳 · 变回树影',
  pinch: '捏合 · 绽放星焰',
}

export function HandController({ handRef, onStatus }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const cursorRef = useRef(null)
  const [expanded, setExpanded] = useState(true)
  const [status, setStatus] = useState('permission') // permission | loading | ready | error | local
  const [hint, setHint] = useState('请求摄像头权限…')
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    let stream
    let engine
    let timer
    let tickTimer
    let cancelled = false
    let sending = false
    let lastTime = -1
    const tracker = createHandTracker()
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const update = (nextStatus, nextHint) => {
      if (cancelled) return
      setStatus(nextStatus)
      if (nextHint !== undefined) setHint(nextHint)
      onStatus?.(nextStatus)
    }

    function publish(val) {
      handRef.current = val
      if (!cancelled) {
        if (!val.present) setHint('将手掌置于镜头前')
        else if (val.gesture === 'pointUp') setHint(GESTURE_LABELS.pointUp)
        else if (val.pullEvent === 'down') setHint(GESTURE_LABELS.down)
        else if (val.pullEvent === 'up') setHint(GESTURE_LABELS.up)
        else if (val.gesture === 'pinch') setHint(GESTURE_LABELS.pinch)
        else if (val.gesture === 'open') setHint(GESTURE_LABELS.open)
        else if (val.gesture === 'fist') setHint(GESTURE_LABELS.fist)
        else if (val.direction === 'left') setHint(GESTURE_LABELS.left)
        else if (val.direction === 'right') setHint(GESTURE_LABELS.right)
        else setHint(GESTURE_LABELS.hover)
      }
      if (cursorRef.current) {
        cursorRef.current.style.display = val.present && val.gesture !== 'fist' ? 'block' : 'none'
        cursorRef.current.style.left = val.x * 100 + '%'
        cursorRef.current.style.top = val.y * 100 + '%'
        cursorRef.current.dataset.gesture = val.gesture
      }
    }

    function stopStream() {
      stream?.getTracks().forEach((t) => t.stop())
      if (video) video.srcObject = null
    }

    function closeEngine() {
      if (engine && !sending) {
        const active = engine
        engine = null
        Promise.resolve(active.close()).catch(() => {})
      }
    }

    function fail(message) {
      if (cancelled) return
      clearInterval(timer)
      clearInterval(tickTimer)
      stopStream()
      publish(idleHand)
      update('error', message)
      closeEngine()
    }

    function onResults(results) {
      if (cancelled || !video) return
      const marks = results.multiHandLandmarks?.[0]
      const w = video.videoWidth || 320
      const h = video.videoHeight || 240
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      const worldMarks = results.multiHandWorldLandmarks?.[0]
      const tracked = tracker(marks, w / Math.max(1, h), performance.now(), worldMarks)
      publish(tracked)
      ctx.clearRect(0, 0, w, h)
      if (!marks) return
      ctx.strokeStyle = '#71f0c4'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (const [a, b] of handLinks) {
        ctx.moveTo(marks[a].x * w, marks[a].y * h)
        ctx.lineTo(marks[b].x * w, marks[b].y * h)
      }
      ctx.stroke()
      // Highlight index finger clearly when pointing left / right / straight up
      if (tracked.direction === 'left' || tracked.direction === 'right' || tracked.gesture === 'pointUp') {
        ctx.strokeStyle = tracked.gesture === 'pointUp' ? '#ff9ad5' : '#ffe5ab'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(marks[5].x * w, marks[5].y * h)
        ctx.lineTo(marks[6].x * w, marks[6].y * h)
        ctx.lineTo(marks[7].x * w, marks[7].y * h)
        ctx.lineTo(marks[8].x * w, marks[8].y * h)
        ctx.stroke()
      }
      ctx.fillStyle = '#ffe5ab'
      for (const p of marks) {
        ctx.beginPath()
        ctx.arc(p.x * w, p.y * h, 2.7, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    async function initFromBase(baseUrl, label) {
      const startTs = performance.now()
      clearInterval(tickTimer)
      tickTimer = setInterval(() => {
        if (cancelled) return
        const sec = Math.max(1, Math.round((performance.now() - startTs) / 1000))
        update('loading', `${label} (${sec}s)…`)
      }, 1000)
      update('loading', `${label}…`)

      // Load hands.js from the selected base if not already available on window
      if (!window.Hands) {
        await loadScript(baseUrl + 'hands.js', 12000)
      }
      if (cancelled) return

      const candidate = new window.Hands({ locateFile: (file) => baseUrl + file })
      candidate.setOptions({
        maxNumHands: 1,
        modelComplexity: 0, // Lightweight 2.0MB model: ~2.6x faster load & smoother tracking
        minDetectionConfidence: 0.54,
        minTrackingConfidence: 0.5,
      })
      candidate.onResults(onResults)

      sending = true
      try {
        await withTimeout(candidate.initialize(), INIT_TIMEOUT_MS, 'init-timeout')
      } catch (err) {
        sending = false
        try {
          Promise.resolve(candidate.close()).catch(() => {})
        } catch {}
        throw err
      } finally {
        sending = false
        clearInterval(tickTimer)
      }
      return candidate
    }

    async function start() {
      if (location.protocol === 'file:') {
        update('local', '需通过网页地址访问以启用摄像头')
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        update('error', '当前浏览器不支持摄像头')
        return
      }

      update('permission', '请求摄像头权限…')

      // Start fetching the lightweight script in parallel with camera permission
      const scriptPrefetch = window.Hands ? Promise.resolve() : loadScript(LOCAL_BASE + 'hands.js', 12000).catch(() => {})

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        })
      } catch (err) {
        if (cancelled) return
        const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
        fail(denied ? '摄像头权限被拒绝' : '未检测到可用摄像头')
        return
      }

      if (cancelled) {
        stopStream()
        return
      }

      video.srcObject = stream
      update('loading', '启动摄像头画面…')
      try {
        await Promise.all([scriptPrefetch, withTimeout(video.play(), 8000, 'video-timeout')])
      } catch {
        if (cancelled) return
        fail('摄像头画面启动失败')
        return
      }
      if (cancelled) return

      // Race lightweight 550B probes so whichever origin is faster in the user's network goes first!
      const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname)
      const sources = await orderSources(isLocalHost)
      if (cancelled) return

      let readyEngine = null
      for (const src of sources) {
        if (cancelled) return
        try {
          readyEngine = await initFromBase(src.base, src.label)
          break
        } catch {
          if (cancelled) return
        }
      }

      if (!readyEngine) {
        fail('模型加载超时，请点击重试')
        return
      }
      if (cancelled) {
        Promise.resolve(readyEngine.close()).catch(() => {})
        return
      }

      engine = readyEngine
      update('ready', '将手掌置于镜头前')
      timer = setInterval(async () => {
        if (cancelled || sending || video.readyState < 2 || lastTime === video.currentTime) return
        lastTime = video.currentTime
        sending = true
        try {
          await engine.send({ image: video })
        } catch {
          fail('手势识别中断，请重试')
        } finally {
          sending = false
          if (cancelled || !video.srcObject) closeEngine()
        }
      }, 72)
    }

    start()
    return () => {
      cancelled = true
      clearInterval(timer)
      clearInterval(tickTimer)
      stopStream()
      closeEngine()
      handRef.current = idleHand
    }
  }, [handRef, onStatus, attempt])

  return (
    <>
      <span className="hand-cursor" ref={cursorRef} aria-hidden="true" />
      <aside className="hand-preview" aria-label="手势摄像头预览">
        <div className="camera-feed" hidden={!expanded}>
          <video ref={videoRef} muted autoPlay playsInline />
          <canvas ref={canvasRef} />
          <span className={'camera-badge ' + status}>{hint}</span>
          {status === 'error' && (
            <button type="button" className="camera-retry" onClick={retry}>
              <RotateCw size={12} /> 重试
            </button>
          )}
        </div>
        <button
          type="button"
          className="camera-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <Camera size={14} />
          <span>{expanded ? '收起画面' : status === 'ready' ? '展开手势画面' : hint}</span>
          {expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </aside>
    </>
  )
}
