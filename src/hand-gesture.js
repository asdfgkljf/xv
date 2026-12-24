export const idleHand = {
  x: 0.5,
  y: 0.5,
  palmY: 0.5,
  vx: 0,
  direction: 'center',
  present: false,
  gesture: 'idle',
  pullEvent: null,
}

const fingers = [
  [5, 6, 8],
  [9, 10, 12],
  [13, 14, 16],
  [17, 18, 20],
]
const trackingGraceMs = 700
const confirmation = { fist: 120, pinch: 60, open: 60, pointUp: 90, hover: 80 }
const releaseDelay = { pinch: 60, fist: 60, open: 0, pointUp: 180, hover: 0 }
const pinchEnter = 0.36
const pinchExit = 0.58
const minPalm = 0.045

// Vertical pull thresholds (fraction of video height)
const PULL_DISTANCE = 0.145
const PULL_COOLDOWN_MS = 1100
const WINDOW_MS = 1400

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
  let smoothPalmY = null
  let history = []
  let lastPullAt = -Infinity

  return (marks, aspect, now, worldMarks) => {
    if (!marks) {
      candidate = current.gesture
      candidateSince = now
      candidateFrames = 0
      separatedSince = null
      gap = null
      palmSize = null
      smoothPalmY = null
      history = []
      missingFrames++
      if (missingFrames >= 4 && now - lastSeen > trackingGraceMs) current = idleHand
      else current = { ...current, vx: 0, pullEvent: null }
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

    // Detect index finger pointing UP while middle/ring/pinky fingers are curled!
    const screenPalm = Math.max(0.04, Math.hypot((marks[9].x - marks[0].x) * aspect, marks[9].y - marks[0].y))
    const idxDxRaw = (marks[5].x - marks[8].x) * aspect // mirrored: < 0 left, > 0 right
    const idxDyScreenUp = marks[5].y - marks[8].y // > 0 means pointing UP on screen
    const idxLen = Math.hypot(idxDxRaw, idxDyScreenUp)
    const indexStraight = dist(8, 0) > dist(6, 0) * 1.12 && idxLen > Math.max(0.03, screenPalm * 0.42)
    const otherThreeCurled = [
      [9, 10, 12],
      [13, 14, 16],
      [17, 18, 20],
    ].every(([base, joint, tip]) => {
      return dist(tip, 0) < dist(joint, 0) * 1.09 && dist(tip, base) < palmSize * 0.78
    })
    const pointUp =
      nearEnough &&
      !fist &&
      !pinch &&
      !fullyOpen &&
      indexStraight &&
      otherThreeCurled &&
      idxDyScreenUp > screenPalm * 0.42 &&
      idxDyScreenUp / Math.max(0.001, idxLen) > 0.70

    let next = 'hover'
    if (fist) next = 'fist'
    else if (pinch) next = 'pinch'
    else if (fullyOpen) next = 'open'
    else if (pointUp) next = 'pointUp'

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

    const rawX = Math.min(1, Math.max(0, 1 - (marks[0].x * 0.35 + marks[9].x * 0.35 + marks[8].x * 0.3)))
    const rawY = Math.min(1, Math.max(0, marks[8].y))
    const rawPalmY = Math.min(1, Math.max(0, (marks[0].y + marks[9].y) * 0.5))

    const smoothing = current.present && current.gesture !== 'fist' ? 0.38 : 1
    const nextX = current.x + (rawX - current.x) * smoothing
    const nextY = current.y + (rawY - current.y) * smoothing
    smoothPalmY = smoothPalmY === null ? rawPalmY : smoothPalmY + (rawPalmY - smoothPalmY) * 0.42

    const vx = current.present ? Math.max(-0.25, Math.min(0.25, nextX - current.x)) : 0

    // Sideways pointing direction ONLY activates when not pointing straight up / open / fist / pinch
    const prevDir = current.direction
    const enterRatio = 0.44
    const exitRatio = 0.30
    const horizontalRatio = Math.abs(idxDxRaw) / Math.max(0.001, idxLen)
    let direction = 'center'
    if (gesture === 'hover' && indexStraight) {
      const thresh = prevDir === 'left' || prevDir === 'right' ? exitRatio : enterRatio
      if (horizontalRatio > thresh) {
        direction = idxDxRaw < 0 ? 'left' : 'right'
      }
    }

    // Track recent vertical history for effortless pull-down / lift-up detection
    // Reset history while holding pointUp or fist so releasing them never triggers a false heart morph!
    if (!nearEnough || gesture === 'fist' || gesture === 'pointUp') {
      history = [{ t: now, y: smoothPalmY }]
    } else {
      history.push({ t: now, y: smoothPalmY })
      history = history.filter((item) => now - item.t <= WINDOW_MS)
    }

    let pullEvent = null
    if (
      nearEnough &&
      gesture !== 'fist' &&
      gesture !== 'pointUp' &&
      now - lastPullAt > PULL_COOLDOWN_MS &&
      history.length >= 4
    ) {
      let minY = smoothPalmY
      let maxY = smoothPalmY
      for (const item of history) {
        if (item.y < minY) minY = item.y
        if (item.y > maxY) maxY = item.y
      }
      const downDelta = smoothPalmY - minY
      const upDelta = maxY - smoothPalmY
      if (downDelta >= PULL_DISTANCE && smoothPalmY > 0.48) {
        pullEvent = 'down'
        lastPullAt = now
        history = [{ t: now, y: smoothPalmY }]
      } else if (upDelta >= PULL_DISTANCE && smoothPalmY < 0.52) {
        pullEvent = 'up'
        lastPullAt = now
        history = [{ t: now, y: smoothPalmY }]
      }
    }

    current = {
      x: nextX,
      y: nextY,
      palmY: smoothPalmY,
      vx,
      direction,
      present: true,
      gesture,
      pullEvent,
    }
    return current
  }
}
