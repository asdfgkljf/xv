import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Snowflake, Sparkles } from 'lucide-react'
import { createRng } from './random'

export function Intro({ onUnlock, onReveal, onFinish }) {
  const canvasRef = useRef(null)
  const [closing, setClosing] = useState(false)
  const [ready, setReady] = useState(false)
  const closedRef = useRef(false)
  const cbRef = useRef({ onUnlock, onReveal, onFinish })
  cbRef.current = { onUnlock, onReveal, onFinish }

  function enter(skip = false) {
    if (closedRef.current) return
    closedRef.current = true
    cbRef.current.onUnlock()
    cbRef.current.onReveal()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (skip || reduced) {
      cbRef.current.onFinish()
      return
    }
    setClosing(true)
    setTimeout(() => cbRef.current.onFinish(), 950)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const rng = createRng(122501)
    let width = 0
    let height = 0
    let raf = 0
    let px = 0
    let py = 0
    const start = performance.now()

    const motes = Array.from({ length: 180 }, () => ({
      x: rng(),
      y: rng(),
      depth: 0.2 + rng() * 0.8,
      speed: 0.01 + rng() * 0.028,
      phase: rng() * Math.PI * 2,
      size: 0.8 + Math.pow(rng(), 4) * 4.5,
      glyph: rng() > 0.86,
      gold: rng() > 0.6,
    }))

    function resize() {
      width = canvas.clientWidth
      height = canvas.clientHeight
      const dpr = Math.min(1.6, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function paint(now) {
      if (!width || !height) return
      const t = (now - start) / 1000
      ctx.clearRect(0, 0, width, height)
      ctx.globalCompositeOperation = 'lighter'
      for (const m of motes) {
        const x = ((m.x * width + px * m.depth * 24 + Math.sin(t * 0.35 + m.phase) * 14) % width + width) % width
        const y = ((m.y + t * m.speed) % 1) * height + py * m.depth * 14
        const alpha = (0.22 + m.depth * 0.58) * (0.62 + 0.38 * Math.sin(t * 1.1 + m.phase))
        ctx.fillStyle = m.gold ? '#ffe4a8' : '#a8ffe7'
        ctx.globalAlpha = alpha
        if (m.glyph) {
          ctx.font = `${6 + m.size * 2.1}px Georgia, serif`
          ctx.fillText('✦', x, y)
        } else {
          ctx.beginPath()
          ctx.arc(x, y, m.size * 0.55, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      if (!reduced) raf = requestAnimationFrame(paint)
    }

    const onMove = (e) => {
      px = e.clientX / Math.max(1, window.innerWidth) - 0.5
      py = e.clientY / Math.max(1, window.innerHeight) - 0.5
    }

    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove)
    resize()
    if (!reduced) raf = requestAnimationFrame(paint)
    const readyTimer = setTimeout(() => setReady(true), reduced ? 300 : 1200)

    return () => {
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
      clearTimeout(readyTimer)
    }
  }, [])

  return (
    <section
      className={'intro ' + (closing ? 'is-closing' : '')}
      aria-label="圣诞开场"
      onClick={() => enter(false)}
    >
      <div className="intro-aurora" aria-hidden="true" />
      <canvas ref={canvasRef} aria-hidden="true" />

      <div className="intro-content">
        <div className="intro-emblem" aria-hidden="true">
          <Snowflake size={30} strokeWidth={1.1} />
        </div>
        <p className="intro-to">FOR MISS XU</p>
        <h1 className="intro-title" lang="en">
          Merry <em>Christmas</em>
        </h1>
        <p className="intro-wish">
          星落冬夜，极光倾洒。<br />
          愿徐小姐岁岁平安，眼中常有光。
        </p>
        <div className="intro-divider" aria-hidden="true">
          <span />
          <Sparkles size={13} />
          <span />
        </div>
        <button
          type="button"
          className={'intro-btn ' + (ready ? 'is-ready' : '')}
          onClick={(e) => {
            e.stopPropagation()
            enter(false)
          }}
        >
          <span>轻触开启 · 极光与星雪</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
