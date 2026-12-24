export const idleHand = { x: 0.5, y: 0.5, present: false, gesture: 'idle' }

const fingers = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
]
const trackingGraceMs = 700
const confirmation = { fist: 120, pinch: 60, open: 60, hover: 80 }
const releaseDelay = { pinch: 60, fist: 60, open: 0, hover: 0 }
const pinchEnter = 0.36
const pinchExit = 0.58
const minPalm = 0.045

export function createHandTracker() {
  let current = idleHand
  let lastSeen = -Infinity
  let candidate = 'idle'
  let candidateSince = 0
  let candidateFrames = 0
  let separatedSince = null
  let missingFrames = 0
  let gap = null
  let palmSize = null

  return (marks, aspect, now, worldMarks) => {
    if (!marks) {
      candidate = current.gesture
      candidateSince = now
      candidateFrames = 0
      separatedSince = null
      gap = null
      palmSize = null
      missingFrames++
      if (missingFrames >= 4 && now - lastSeen > trackingGraceMs) current = idleHand
      return current
    }
    lastSeen = now
    missingFrames = 0

    const hasDepth = worldMarks?.length === 21
    const pts = hasDepth ? worldMarks : marks
    const xScale = hasDepth ? 1 : aspect
    const vec = (a, b) => [
      (pts[b].x - pts[a].x) * xScale,
      pts[b].y - pts[a].y,
      hasDepth ? pts[b].z - pts[a].z : 0,
    ]
    const dist = (a, b) => Math.hypot(...vec(a, b))
    const palm = Math.max(0.018, dist(0, 9), dist(5, 17) * 0.96)
    palmSize = palmSize === null ? palm : palmSize + (palm - palmSize) * 0.5
    const rawGap = dist(4, 8) / Math.max(palmSize, 0.001)
    gap = gap === null ? rawGap : rawGap < gap ? gap + (rawGap - gap) * 0.8 : gap + (rawGap - gap) * 0.65

    const fullyCurled = fingers.every(([base, joint, tip]) => {
      const inward = vec(base, joint)
      const outward = vec(joint, tip)
      const align = inward.reduce((s, c, i) => s + c * outward[i], 0)
      return (
        align < 0.42 * Math.hypot(...inward) * Math.hypot(...outward) &&
        dist(tip, base) < palmSize * 0.58 &&
        dist(tip, 0) < dist(joint, 0) * 1.02
      )
    })
    const fullyOpen = fingers.every(([, joint, tip]) => dist(tip, 0) > dist(joint, 0) * 1.16)
    const thumbToPalm = dist(4, 9)
    const thumbTucked = thumbToPalm < palmSize * 0.74 && thumbToPalm < dist(3, 9) + palmSize * 0.06
    const nearEnough = palmSize > minPalm
    const fist = nearEnough && fullyCurled && thumbTucked
    const pinch = nearEnough && !fist && gap < (current.gesture === 'pinch' ? pinchExit : pinchEnter)

    let next = 'hover'
    if (fist) next = 'fist'
    else if (pinch) next = 'pinch'
    else if (fullyOpen) next = 'open'

    if (next !== candidate) {
      candidate = next
      candidateSince = now
      candidateFrames = 0
    }
    candidateFrames++

    let gesture = current.present ? current.gesture : 'hover'
    if (next !== gesture && releaseDelay[gesture] > 0) {
      separatedSince ??= now
      const enough = next !== 'fist' || candidateFrames >= 3
      if (enough && now - separatedSince >= releaseDelay[gesture] && now - candidateSince >= confirmation[next]) {
        gesture = next
      }
    } else {
      separatedSince = null
      const enough = next !== 'fist' || candidateFrames >= 3
      if (enough && now - candidateSince >= confirmation[next]) {
        gesture = next
      }
    }

    const x = Math.min(1, Math.max(0, 1 - marks[8].x))
    const y = Math.min(1, Math.max(0, marks[8].y))
    const smoothing = current.present && current.gesture !== 'fist' ? 0.36 : 1
    current = {
      x: current.x + (x - current.x) * smoothing,
      y: current.y + (y - current.y) * smoothing,
      present: true,
      gesture,
    }
    return current
  }
}
