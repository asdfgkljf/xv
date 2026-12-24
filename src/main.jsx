import { useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CircleHelp,
  Eye,
  EyeOff,
  Hand,
  Heart,
  Mouse,
  Music2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  TreePine,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react'
import { DEFAULT_SETTINGS, THEME_PRESETS } from './themes'
import { useSound } from './sound'
import { HandController } from './hand'
import { Intro } from './intro'
import './styles.css'

const lite = new URLSearchParams(location.search).has('lite')
const STORAGE_KEY = 'xu-aurora-christmas:settings-v1'
let scenePromise
const loadScene = () => (scenePromise ??= import('./scene'))

function readSavedSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw)
    return { ...DEFAULT_SETTINGS, ...parsed }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function ColorSwatch({ label, value, onChange }) {
  return (
    <label className="color-item">
      <span>{label}</span>
      <span className="color-chip" style={{ background: value }}>
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  )
}

function SliderRow({ label, value, min, max, step, format, onChange }) {
  const id = useId()
  return (
    <div className="slider-row">
      <div className="slider-head">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{format ? format(value) : value}</output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

function PaletteSheet({ settings, setSettings, mode, setMode, onReplay, onClose }) {
  const applyPreset = (preset) => {
    setSettings((prev) => ({
      ...prev,
      preset: preset.id,
      ...preset.colors,
    }))
  }
  const updateField = (key, val) => {
    setSettings((prev) => ({
      ...prev,
      preset: key === 'particles' || key === 'snowDensity' ? prev.preset : 'custom',
      [key]: val,
    }))
  }

  return (
    <div className="sheet" role="dialog" aria-modal="false" aria-label="配色与氛围调节">
      <div className="sheet-head">
        <h2>配色与氛围</h2>
        <button type="button" className="icon-close" onClick={onClose} aria-label="关闭">
          <X size={17} />
        </button>
      </div>

      <div className="sheet-section">
        <h3>主题配色</h3>
        <div className="preset-grid">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={'preset-btn ' + (settings.preset === preset.id ? 'is-active' : '')}
              onClick={() => applyPreset(preset)}
            >
              <span className="preset-dots">
                {preset.swatch.map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </span>
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sheet-section">
        <h3>自定义微调</h3>
        <div className="color-grid">
          <ColorSwatch label="树身主色" value={settings.treePrimary} onChange={(v) => updateField('treePrimary', v)} />
          <ColorSwatch label="星光辅色" value={settings.treeSecondary} onChange={(v) => updateField('treeSecondary', v)} />
          <ColorSwatch label="点缀彩光" value={settings.accent} onChange={(v) => updateField('accent', v)} />
          <ColorSwatch label="流光丝带" value={settings.ribbon} onChange={(v) => updateField('ribbon', v)} />
          <ColorSwatch label="极光主色" value={settings.auroraA} onChange={(v) => updateField('auroraA', v)} />
          <ColorSwatch label="极光辅色" value={settings.auroraB} onChange={(v) => updateField('auroraB', v)} />
        </div>
      </div>

      <div className="sheet-section">
        <h3>粒子与雪景</h3>
        <SliderRow
          label="星光粒子"
          value={settings.particles}
          min={3000}
          max={15000}
          step={1000}
          format={(v) => v.toLocaleString('zh-CN')}
          onChange={(v) => updateField('particles', v)}
        />
        <SliderRow
          label="飘雪密度"
          value={settings.snowDensity}
          min={0.2}
          max={1}
          step={0.1}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(v) => updateField('snowDensity', v)}
        />
      </div>

      <div className="sheet-section">
        <h3>展示形态</h3>
        <div className="segmented">
          <button type="button" aria-pressed={mode === 'tree'} onClick={() => setMode('tree')}>
            <TreePine size={15} /> 圣诞树
          </button>
          <button type="button" aria-pressed={mode === 'float'} onClick={() => setMode('float')}>
            <Sparkles size={15} /> 星光漂浮
          </button>
        </div>
        <button type="button" className="ghost-action" onClick={onReplay}>
          <RotateCcw size={14} /> 重新播放星尘汇聚开场
        </button>
      </div>
    </div>
  )
}

function MusicSheet({ sound, onClose }) {
  const fileRef = useRef(null)

  return (
    <div className="sheet sheet-compact" role="dialog" aria-modal="false" aria-label="背景音乐设置">
      <div className="sheet-head">
        <h2>背景音乐</h2>
        <button type="button" className="icon-close" onClick={onClose} aria-label="关闭">
          <X size={17} />
        </button>
      </div>

      <div className="sheet-section">
        <div className="music-modes" role="radiogroup" aria-label="音乐来源">
          <button
            type="button"
            className={'music-option ' + (sound.mode === 'default' ? 'is-active' : '')}
            onClick={() => sound.setMode('default')}
          >
            <Music2 size={16} />
            <div>
              <strong>默认音乐</strong>
              <span>Christmas by Ikson</span>
            </div>
          </button>

          <button
            type="button"
            className={'music-option ' + (sound.mode === 'local' ? 'is-active' : '')}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={16} />
            <div>
              <strong>本地上传</strong>
              <span>{sound.localName || '选择 mp3 / wav / m4a 等音频'}</span>
            </div>
          </button>

          <button
            type="button"
            className={'music-option ' + (sound.mode === 'none' ? 'is-active' : '')}
            onClick={() => sound.setMode('none')}
          >
            <VolumeX size={16} />
            <div>
              <strong>无音乐</strong>
              <span>安静欣赏雪夜与极光</span>
            </div>
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          hidden
          accept="audio/*"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) sound.uploadLocal(file)
            e.target.value = ''
          }}
        />
      </div>

      {sound.mode !== 'none' && (
        <div className="sheet-section">
          <div className="now-playing">
            <button
              type="button"
              className="play-circle"
              onClick={sound.toggle}
              aria-label={sound.playing ? '暂停' : '播放'}
            >
              {sound.playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <div className="track-info">
              <span>{sound.playing ? '正在播放 · 律动已开启' : '已暂停'}</span>
              <strong title={sound.title}>{sound.title}</strong>
            </div>
          </div>

          <div className="volume-row">
            <Volume2 size={15} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={sound.volume}
              aria-label="音量"
              onChange={(e) => sound.setVolume(Number(e.target.value))}
            />
            <span>{Math.round(sound.volume * 100)}%</span>
          </div>
          {sound.failed && <p className="sheet-note">当前音频无法解码，请换一个文件试试。</p>}
        </div>
      )}
    </div>
  )
}

const LATIN_GRAND_FONTS = [
  { family: "'Cormorant Local', Georgia, serif", style: 'italic', weight: 500, spacing: '0.04em' },
  { family: "'Cormorant Local', Georgia, serif", style: 'normal', weight: 600, spacing: '0.11em' },
  { family: "'Brush Script MT', 'Segoe Script', 'Apple Chancery', cursive", style: 'normal', weight: 400, spacing: '0.03em' },
  { family: "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif", style: 'italic', weight: 600, spacing: '0.05em' },
  { family: "'Lucida Handwriting', 'Segoe Print', 'Comic Sans MS', cursive", style: 'normal', weight: 400, spacing: '0.02em' },
  { family: "Georgia, 'Times New Roman', serif", style: 'italic', weight: 700, spacing: '0.05em' },
  { family: "'Trebuchet MS', 'Optima', 'Avenir Next', sans-serif", style: 'normal', weight: 600, spacing: '0.14em' },
]

const CHINESE_GRAND_FONTS = [
  { family: "'STXingkai', 'STKaiti', 'KaiTi', serif", style: 'normal', weight: 400, spacing: '0.16em' },
  { family: "'STKaiti', 'KaiTi', 'Kaiti SC', serif", style: 'normal', weight: 600, spacing: '0.18em' },
  { family: "'LiSu', 'STKaiti', 'KaiTi', serif", style: 'normal', weight: 400, spacing: '0.18em' },
  { family: "'STSong', 'Songti SC', 'SimSun', serif", style: 'normal', weight: 600, spacing: '0.2em' },
  { family: "'FangSong', 'STFangsong', serif", style: 'normal', weight: 600, spacing: '0.2em' },
  { family: "'YouYuan', 'Microsoft YaHei', sans-serif", style: 'normal', weight: 600, spacing: '0.16em' },
]

function FireworkTexts({ items }) {
  return (
    <div className="fw-text-layer" aria-hidden="true">
      {items.map((item) => {
        const list = item.isCn ? CHINESE_GRAND_FONTS : LATIN_GRAND_FONTS
        const font = list[item.fontIndex % list.length]
        const [c1, c2, c3] = item.colors
        return (
          <div
            key={item.id}
            className={'fw-text-burst ' + (item.isCn ? 'is-cn' : '')}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              fontFamily: font.family,
              fontStyle: font.style,
              fontWeight: font.weight,
              letterSpacing: font.spacing,
              '--fw-c1': c1,
              '--fw-c2': c2,
              '--fw-c3': c3,
            }}
          >
            {item.text}
          </div>
        )
      })}
    </div>
  )
}

function GuideDialog({ onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const dlg = ref.current
    if (dlg && !dlg.open) dlg.showModal()
    return () => {
      if (dlg?.open) dlg.close()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="guide-dialog"
      aria-labelledby="guide-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet-head">
        <h2 id="guide-title">操作指南</h2>
        <button type="button" className="icon-close" onClick={onClose} aria-label="关闭指南">
          <X size={18} />
        </button>
      </div>
      <div className="guide-list">
        <div className="guide-row">
          <Mouse size={19} />
          <div>
            <strong>视角旋转与缩放</strong>
            <p>拖动画面可 360° 环视圣诞树，滚轮或双指捏合可拉近/拉远视角。</p>
          </div>
        </div>
        <div className="guide-row">
          <Sparkles size={19} />
          <div>
            <strong>星光绽放与星焰</strong>
            <p>单击画面可切换星光绽放 / 汇聚（拖动旋转不会误触）；双击画面可绽放一朵极光星焰。</p>
          </div>
        </div>
        <div className="guide-row">
          <Hand size={19} />
          <div>
            <strong>摄像头手势互动</strong>
            <p>
              点击底部「手势」开启摄像头：<br />
              • <strong>食指向上指（其余握拳）</strong>：持续从底部升起多彩烟花，松开手势恢复原状；<br />
              • <strong>食指指向左边 / 右边</strong>（或键盘 ← / →）：控制圣诞树 / 爱心向左 / 向右旋转；<br />
              • <strong>手掌往下拉</strong>：圣诞树化作一颗<strong>跳动的 3D 爱心</strong>；<br />
              • <strong>手掌上抬或握拳</strong>：变回璀璨圣诞树；<br />
              • <strong>张开手掌</strong>：星光绽放；<strong>捏合</strong>：绽放星焰。<br />
              （也可以点击右上角爱心 / 魔法棒图标一键切换；视频仅在本地处理。）
            </p>
          </div>
        </div>
        <div className="guide-row">
          <Palette size={19} />
          <div>
            <strong>配色与氛围调节</strong>
            <p>点击底部「配色」可一键切换 5 套极光主题，或手动微调树身、星光、丝带与极光的每一种颜色。</p>
          </div>
        </div>
        <div className="guide-row">
          <Music2 size={19} />
          <div>
            <strong>背景音乐与律动</strong>
            <p>点击底部「音乐」可切换默认曲目、上传本地音频或选择无音乐。播放时灯光、地面光环与极光会随节拍实时律动。</p>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function App() {
  const [intro, setIntro] = useState(true)
  const [revealing, setRevealing] = useState(false)
  const [settings, setSettings] = useState(readSavedSettings)
  const [mode, setMode] = useState('tree')
  const [heartActive, setHeartActive] = useState(false)
  const [fireworksActive, setFireworksActive] = useState(false)
  const [grandTexts, setGrandTexts] = useState([])
  const [panel, setPanel] = useState(null) // 'palette' | 'music' | 'guide' | null
  const textTimersRef = useRef(new Set())
  const [tracking, setTracking] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('off')
  const [sceneStatus, setSceneStatus] = useState('idle')
  const [cleanView, setCleanView] = useState(false)
  const [webglError, setWebglError] = useState(false)

  const mountRef = useRef(null)
  const worldRef = useRef(null)
  const handRef = useRef({ x: 0.5, y: 0.5, present: false, gesture: 'idle' })
  const audioRef = useRef({ level: 0, bass: 0, mid: 0, treble: 0, beat: 0 })
  const latestRef = useRef({ settings, mode })
  latestRef.current = { settings, mode }

  const sound = useSound(audioRef)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {}
    worldRef.current?.updateSettings(settings)
  }, [settings])

  useEffect(() => {
    worldRef.current?.setMode(mode)
  }, [mode])

  useEffect(() => {
    loadScene().catch(() => {})
  }, [])

  useEffect(() => {
    if (!revealing) return
    let cancelled = false
    loadScene()
      .then(({ createWorld }) => {
        if (cancelled || !mountRef.current) return
        const latest = latestRef.current
        worldRef.current = createWorld(mountRef.current, {
          lite,
          settings: latest.settings,
          handRef,
          audioRef,
          onStatus: setSceneStatus,
          onHeartChange: setHeartActive,
          onFireworksChange: setFireworksActive,
          onGrandText: (payload) => {
            setGrandTexts((prev) => [...prev.slice(-2), payload])
            const t = setTimeout(() => {
              setGrandTexts((prev) => prev.filter((item) => item.id !== payload.id))
              textTimersRef.current.delete(t)
            }, 4100)
            textTimersRef.current.add(t)
          },
        })
        worldRef.current.setMode(latest.mode)
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setWebglError(true)
      })
    return () => {
      cancelled = true
      textTimersRef.current.forEach(clearTimeout)
      textTimersRef.current.clear()
      worldRef.current?.dispose()
      worldRef.current = null
    }
  }, [revealing])

  const statusLabel = {
    idle: '静夜极光',
    float: '星光漂浮',
    fireworks: '烟花盛典',
    heart: '心跳爱意',
    left: '向左旋转',
    right: '向右旋转',
    burst: '星光绽放',
    pinch: '星焰降临',
    hand: '手势引导',
    fist: '凝聚树影',
  }[sceneStatus]

  return (
    <div
      className={'app ' + (cleanView ? 'is-clean' : '')}
      style={{
        '--accent-a': settings.treePrimary,
        '--accent-b': settings.treeSecondary,
        '--accent-c': settings.accent,
      }}
      onPointerDownCapture={(e) => {
        if (!e.target.closest('[data-sound-control]')) sound.unlock()
      }}
    >
      <audio ref={sound.elementRef} src="./audio/christmas-by-ikson.mp3" preload="auto" loop />
      <div className="world" ref={mountRef} />

      {revealing && (
        <>
          <div className="vignette" aria-hidden="true" />
          <FireworkTexts items={grandTexts} />

          {/* Minimal delicate top-right quick controls */}
          <div className="top-actions" data-sound-control>
            <button
              type="button"
              className={'mini-btn ' + (heartActive ? 'is-heart' : '')}
              title={heartActive ? '变回圣诞树' : '化身跳动爱心'}
              aria-label={heartActive ? '变回圣诞树' : '化身跳动爱心'}
              aria-pressed={heartActive}
              onClick={() => worldRef.current?.setHeart(!heartActive)}
            >
              <Heart size={16} fill={heartActive ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className={'mini-btn ' + (fireworksActive ? 'is-fireworks' : '')}
              title={fireworksActive ? '停止烟花盛典' : '开启烟花盛典'}
              aria-label={fireworksActive ? '停止烟花盛典' : '开启烟花盛典'}
              aria-pressed={fireworksActive}
              onClick={() => worldRef.current?.setFireworksShow(!fireworksActive)}
            >
              <Wand2 size={16} />
            </button>
            <button
              type="button"
              className={'mini-btn ' + (sound.playing ? 'is-playing' : '')}
              title={sound.playing ? '暂停音乐' : '播放音乐'}
              aria-label={sound.playing ? '暂停音乐' : '播放音乐'}
              onClick={sound.toggle}
            >
              {sound.playing ? (
                <span className="eq-bars" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <Music2 size={16} />
              )}
            </button>
            <button
              type="button"
              className="mini-btn"
              title={cleanView ? '显示祝福与工具栏' : '纯净观赏模式'}
              aria-label={cleanView ? '显示祝福与工具栏' : '纯净观赏模式'}
              onClick={() => {
                setCleanView((v) => !v)
                setPanel(null)
              }}
            >
              {cleanView ? <Eye size={16} /> : <EyeOff size={16} />}
            </button>
          </div>

          {/* Poetic minimal blessing tailored for Miss Xu */}
          <header className="blessing" aria-label="圣诞祝福">
            <span className="status-pill">
              <i className="pulse-dot" />
              {statusLabel}
            </span>
            <h1 className="blessing-title" lang="en">
              Merry <em>Christmas</em>
            </h1>
            <p className="blessing-to">致 XJY</p>
            <svg className="flourish" viewBox="0 0 180 14" aria-hidden="true">
              <path d="M2 8 Q 48 1, 90 7 T 178 6" fill="none" stroke="url(#flourishGrad)" strokeWidth="1.2" strokeLinecap="round" />
              <defs>
                <linearGradient id="flourishGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent-b)" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="var(--accent-a)" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="var(--accent-c)" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
            <p className="blessing-copy">
              星落冬夜，极光倾洒。<br />
              愿XJY岁岁平安，天天开心，<br />
              所遇皆温柔，所求皆如愿。
            </p>
          </header>

          {/* Compact floating glass dock */}
          <nav className="dock" aria-label="场景控制">
            <button
              type="button"
              className={panel === 'palette' ? 'is-active' : ''}
              onClick={() => setPanel((p) => (p === 'palette' ? null : 'palette'))}
            >
              <Palette size={17} />
              <span>配色</span>
            </button>
            <button
              type="button"
              className={panel === 'music' ? 'is-active' : ''}
              data-sound-control
              onClick={() => setPanel((p) => (p === 'music' ? null : 'music'))}
            >
              <Music2 size={17} />
              <span>音乐</span>
            </button>
            <button
              type="button"
              className={tracking ? 'is-active' : ''}
              aria-pressed={tracking}
              data-camera={cameraStatus}
              onClick={() => {
                setCameraStatus(tracking ? 'off' : 'loading')
                setTracking((v) => !v)
              }}
            >
              <Hand size={17} />
              <span>手势</span>
            </button>
            <button
              type="button"
              className={panel === 'guide' ? 'is-active' : ''}
              onClick={() => setPanel((p) => (p === 'guide' ? null : 'guide'))}
            >
              <CircleHelp size={17} />
              <span>指南</span>
            </button>
          </nav>

          {/* Gentle bottom-left micro hint */}
          <div className="micro-hint" aria-hidden="true">
            <span>拖动旋转</span>
            <i>·</i>
            <span>滚轮缩放</span>
            <i>·</i>
            <span>单击绽放</span>
            <i>·</i>
            <span>双击星焰</span>
          </div>

          {panel === 'palette' && (
            <PaletteSheet
              settings={settings}
              setSettings={setSettings}
              mode={mode}
              setMode={setMode}
              onReplay={() => worldRef.current?.replayIntro()}
              onClose={() => setPanel(null)}
            />
          )}

          {panel === 'music' && (
            <div data-sound-control>
              <MusicSheet sound={sound} onClose={() => setPanel(null)} />
            </div>
          )}

          {panel === 'guide' && <GuideDialog onClose={() => setPanel(null)} />}

          {tracking && <HandController handRef={handRef} onStatus={setCameraStatus} />}

          {webglError && (
            <div className="webgl-error" role="alert">
              当前浏览器暂不支持 3D WebGL 渲染，请尝试使用新版 Chrome / Edge，或访问 <code>?lite</code> 轻量模式。
            </div>
          )}
        </>
      )}

      {intro && (
        <Intro
          onUnlock={sound.unlock}
          onReveal={() => setRevealing(true)}
          onFinish={() => setIntro(false)}
        />
      )}
    </div>
  )
}

createRoot(document.getElementById('root')).render(<App />)
