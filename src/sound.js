import { useEffect, useRef, useState } from 'react'

export const DEFAULT_MUSIC_URL = './audio/christmas-by-ikson.mp3'
export const FALLBACK_MUSIC_URL = './audio/silent-night-music-box.mp3'

export function useSound(audioRef) {
  const elementRef = useRef(null)
  const graphRef = useRef(null)
  const localUrlRef = useRef(null)
  const revisionRef = useRef(0)
  const wantPlayRef = useRef(true)

  const [mode, setModeState] = useState('default') // 'default' | 'local' | 'none'
  const [playing, setPlaying] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [title, setTitle] = useState('Christmas by Ikson')
  const [volume, setVolumeState] = useState(0.62)
  const [failed, setFailed] = useState(false)
  const [localName, setLocalName] = useState('')

  function ensureContext() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx || !elementRef.current) return
    if (!graphRef.current) {
      const ctx = new AudioCtx()
      const source = ctx.createMediaElementSource(elementRef.current)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.78
      source.connect(analyser)
      analyser.connect(ctx.destination)
      graphRef.current = {
        ctx,
        analyser,
        bins: new Uint8Array(analyser.frequencyBinCount),
      }
    }
    if (graphRef.current.ctx.state === 'suspended') {
      graphRef.current.ctx.resume().catch(() => {})
    }
  }

  async function tryPlay(userGesture = false) {
    const audio = elementRef.current
    if (!audio || mode === 'none') return
    const id = ++revisionRef.current
    wantPlayRef.current = true
    if (userGesture) {
      try {
        ensureContext()
      } catch {}
    }
    try {
      await audio.play()
      if (id !== revisionRef.current) return
      setBlocked(false)
      setFailed(false)
    } catch (err) {
      if (id !== revisionRef.current) return
      if (err?.name === 'NotAllowedError') setBlocked(true)
      else if (err?.name === 'NotSupportedError') setFailed(true)
    }
  }

  function pause() {
    revisionRef.current++
    wantPlayRef.current = false
    elementRef.current?.pause()
    setBlocked(false)
  }

  function unlock() {
    if (mode === 'none' || !wantPlayRef.current || !elementRef.current) return
    if (elementRef.current.paused) tryPlay(true)
    else {
      try {
        ensureContext()
      } catch {}
    }
  }

  function setMode(nextMode) {
    const audio = elementRef.current
    setModeState(nextMode)
    setFailed(false)
    if (!audio) return
    if (nextMode === 'none') {
      pause()
      setTitle('无音乐')
      return
    }
    if (nextMode === 'default') {
      audio.src = DEFAULT_MUSIC_URL
      setTitle('Christmas by Ikson')
      audio.load()
      wantPlayRef.current = true
      tryPlay(true)
      return
    }
    if (nextMode === 'local' && localUrlRef.current) {
      audio.src = localUrlRef.current
      setTitle(localName || '本地音乐')
      audio.load()
      wantPlayRef.current = true
      tryPlay(true)
    }
  }

  function uploadLocal(file) {
    if (!file || !elementRef.current) return
    if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current)
    const url = URL.createObjectURL(file)
    localUrlRef.current = url
    const displayName = file.name.replace(/\.[^/.]+$/, '')
    setLocalName(displayName)
    setTitle(displayName)
    setModeState('local')
    setFailed(false)
    elementRef.current.src = url
    elementRef.current.load()
    wantPlayRef.current = true
    tryPlay(true)
  }

  function setVolume(next) {
    const clamped = Math.min(1, Math.max(0, next))
    setVolumeState(clamped)
    if (elementRef.current) elementRef.current.volume = clamped
  }

  useEffect(() => {
    const audio = elementRef.current
    if (!audio) return
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onError = () => {
      setPlaying(false)
      if (audio.getAttribute('src') === DEFAULT_MUSIC_URL) {
        audio.src = FALLBACK_MUSIC_URL
        setTitle('Silent Night · 八音盒')
        if (wantPlayRef.current) tryPlay()
      } else {
        setFailed(true)
      }
    }
    audio.addEventListener('playing', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('error', onError)
    audio.volume = volume
    tryPlay()

    let rafId = 0
    let prevBass = 0
    let cooldown = 0

    const loop = () => {
      rafId = requestAnimationFrame(loop)
      const chain = graphRef.current
      const state = audioRef.current
      if (chain && !audio.paused && mode !== 'none') {
        chain.analyser.getByteFrequencyData(chain.bins)
        const n = chain.bins.length
        let bassSum = 0
        let midSum = 0
        let trebleSum = 0
        for (let i = 1; i < n; i++) {
          const val = chain.bins[i] / 255
          if (i < 10) bassSum += val
          else if (i < 42) midSum += val
          else trebleSum += val
        }
        const bass = Math.min(1, bassSum / 6.2)
        const mid = Math.min(1, midSum / 22)
        const treble = Math.min(1, trebleSum / 32)
        const level = Math.min(1, bass * 0.52 + mid * 0.34 + treble * 0.28)
        cooldown = Math.max(0, cooldown - 1)
        const isBeat = bass > 0.58 && bass - prevBass > 0.14 && cooldown === 0
        if (isBeat) cooldown = 26
        prevBass = bass

        state.level = level
        state.bass = bass
        state.mid = mid
        state.treble = treble
        if (isBeat) state.beat = 1
      } else {
        state.level *= 0.9
        state.bass *= 0.9
        state.mid *= 0.9
        state.treble *= 0.9
      }
    }
    rafId = requestAnimationFrame(loop)

    return () => {
      revisionRef.current++
      audio.pause()
      audio.removeEventListener('playing', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('error', onError)
      cancelAnimationFrame(rafId)
      graphRef.current?.ctx.close().catch(() => {})
      if (localUrlRef.current) URL.revokeObjectURL(localUrlRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioRef])

  return {
    elementRef,
    mode,
    setMode,
    playing,
    blocked,
    title,
    volume,
    setVolume,
    failed,
    localName,
    uploadLocal,
    unlock,
    toggle: () => {
      if (mode === 'none') {
        setMode('default')
        return
      }
      if (playing) pause()
      else tryPlay(true)
    },
  }
}
