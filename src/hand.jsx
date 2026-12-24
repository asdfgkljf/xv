import { useEffect, useRef, useState } from 'react'
import { Camera, ChevronDown, ChevronUp } from 'lucide-react'
import { createHandTracker, idleHand } from './hand-gesture'

const handLinks = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
]

let handsScript
function mediapipeUrl(file) {
  return './mediapipe/hands/' + file
}
function loadHands() {
  if (!handsScript) {
    handsScript = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = mediapipeUrl('hands.js')
      script.onload = resolve
      script.onerror = () => {
        script.remove()
        handsScript = undefined
        reject(new Error('MediaPipe failed to load'))
      }
      document.head.append(script)
    })
  }
  return handsScript
}

const GESTURE_LABELS = {
  idle: '未检测到手掌',
  hover: '食指 · 旋转视角',
  open: '张掌 · 星光绽放',
  fist: '握拳 · 凝聚树影',
  pinch: '捏合 · 绽放星焰',
}

export function HandController({ handRef, onStatus }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const cursorRef = useRef(null)
  const [expanded, setExpanded] = useState(true)
  const [status, setStatus] = useState('loading')
  const [gestureText, setGestureText] = useState('未检测到手掌')

  useEffect(() => {
    let stream
    let engine
    let timer
    let cancelled = false
    let sending = false
    let lastTime = -1
    const tracker = createHandTracker()
    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')

    const updateStatus = (val) => {
      if (!cancelled) {
        setStatus(val)
        onStatus?.(val)
      }
    }

    function publish(val) {
      handRef.current = val
      if (!cancelled) setGestureText(val.present ? GESTURE_LABELS[val.gesture] || '手势识别中' : '将手掌置于镜头前')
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

    function handleError() {
      if (cancelled) return
      clearInterval(timer)
      stopStream()
      publish(idleHand)
      updateStatus('error')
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
      publish(tracker(marks, w / Math.max(1, h), performance.now(), worldMarks))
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
      ctx.fillStyle = '#ffe5ab'
      for (const p of marks) {
        ctx.beginPath()
        ctx.arc(p.x * w, p.y * h, 2.7, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    async function start() {
      if (location.protocol === 'file:') {
        updateStatus('local')
        return
      }
      updateStatus('loading')
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('No camera')
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        })
        if (cancelled) {
          stopStream()
          return
        }
        video.srcObject = stream
        await Promise.all([loadHands(), video.play()])
        if (cancelled) return
        engine = new window.Hands({ locateFile: (file) => mediapipeUrl(file) })
        engine.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.54,
          minTrackingConfidence: 0.5,
        })
        engine.onResults(onResults)
        sending = true
        try {
          await engine.initialize()
        } finally {
          sending = false
          if (cancelled) closeEngine()
        }
        if (cancelled) return
        updateStatus('ready')
        timer = setInterval(async () => {
          if (cancelled || sending || video.readyState < 2 || lastTime === video.currentTime) return
          lastTime = video.currentTime
          sending = true
          try {
            await engine.send({ image: video })
          } catch {
            handleError()
          } finally {
            sending = false
            if (cancelled || !video.srcObject) closeEngine()
          }
        }, 72)
      } catch {
        handleError()
      }
    }

    start()
    return () => {
      cancelled = true
      clearInterval(timer)
      stopStream()
      closeEngine()
      handRef.current = idleHand
    }
  }, [handRef, onStatus])

  const statusText = {
    loading: '引擎加载中…',
    ready: gestureText,
    error: '摄像头不可用或未授权',
    local: '请通过本地服务打开以启用摄像头',
  }[status]

  return (
    <>
      <span className="hand-cursor" ref={cursorRef} aria-hidden="true" />
      <aside className="hand-preview" aria-label="手势摄像头预览">
        <div className="camera-feed" hidden={!expanded}>
          <video ref={videoRef} muted autoPlay playsInline />
          <canvas ref={canvasRef} />
          <span className={'camera-badge ' + status}>{statusText}</span>
        </div>
        <button
          type="button"
          className="camera-toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <Camera size={14} />
          <span>{expanded ? '收起画面' : status === 'ready' ? '展开手势画面' : statusText}</span>
          {expanded ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
        </button>
      </aside>
    </>
  )
}
