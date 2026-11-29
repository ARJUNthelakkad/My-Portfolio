/* Arjun T — portfolio behaviour. Plain JavaScript, no build step. */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- Header: scroll state + progress bar ---------- */

const headerBar = document.querySelector('[data-header-bar]')
const progressBar = document.querySelector('[data-progress]')

function onScroll() {
  const scrolled = window.scrollY > 20
  headerBar?.classList.toggle('scrolled', scrolled)

  if (progressBar) {
    const max = document.documentElement.scrollHeight - window.innerHeight
    const ratio = max > 0 ? Math.min(window.scrollY / max, 1) : 0
    progressBar.style.transform = `scaleX(${ratio})`
  }
}

window.addEventListener('scroll', onScroll, { passive: true })
window.addEventListener('resize', onScroll)
onScroll()

/* ---------- Mobile menu ---------- */

const menuToggle = document.querySelector('[data-menu-toggle]')
const mobileMenu = document.querySelector('[data-mobile-menu]')
const openIcon = document.querySelector('[data-icon-menu]')
const closeIcon = document.querySelector('[data-icon-close]')

function setMenu(open) {
  if (!menuToggle || !mobileMenu) return

  mobileMenu.hidden = !open
  menuToggle.setAttribute('aria-expanded', String(open))
  menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
  openIcon?.toggleAttribute('hidden', open)
  closeIcon?.toggleAttribute('hidden', !open)
}

menuToggle?.addEventListener('click', () => {
  setMenu(mobileMenu?.hidden ?? true)
})

mobileMenu?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => setMenu(false))
})

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMenu(false)
})

/* ---------- Scroll reveals ---------- */

const revealItems = document.querySelectorAll('.reveal')

if (reduceMotion || !('IntersectionObserver' in window)) {
  revealItems.forEach((item) => item.classList.add('visible'))
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('visible')
        observer.unobserve(entry.target)
      })
    },
    { rootMargin: '0px 0px -70px 0px', threshold: 0.05 },
  )

  revealItems.forEach((item, index) => {
    item.style.transitionDelay = `${Math.min(index % 6, 5) * 40}ms`
    observer.observe(item)
  })
}

/* ---------- Project tilt + glare ---------- */

document.querySelectorAll('[data-tilt]').forEach((card) => {
  const glare = document.createElement('div')
  glare.className = 'glare'
  glare.setAttribute('aria-hidden', 'true')
  card.appendChild(glare)

  if (reduceMotion) return

  const reset = () => {
    card.style.transform = ''
  }

  card.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return

    const rect = card.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height

    card.style.transform = `perspective(1200px) rotateX(${((0.5 - py) * 7).toFixed(2)}deg) rotateY(${((px - 0.5) * 7).toFixed(2)}deg)`
    glare.style.setProperty('--gx', `${(px * 100).toFixed(2)}%`)
    glare.style.setProperty('--gy', `${(py * 100).toFixed(2)}%`)
  })

  card.addEventListener('pointerleave', reset)
  card.addEventListener('pointercancel', reset)
})

/* ---------- Copy email ---------- */

const copyButton = document.querySelector('[data-copy-email]')
const copyLabel = document.querySelector('[data-copy-label]')
const copyIcon = document.querySelector('[data-icon-copy]')
const checkIcon = document.querySelector('[data-icon-check]')
const EMAIL = 'thelakkadarjun86@gmail.com'

copyButton?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(EMAIL)
    copyLabel && (copyLabel.textContent = 'Copied')
    copyIcon?.setAttribute('hidden', '')
    checkIcon?.removeAttribute('hidden')

    window.setTimeout(() => {
      copyLabel && (copyLabel.textContent = 'Copy email')
      copyIcon?.removeAttribute('hidden')
      checkIcon?.setAttribute('hidden', '')
    }, 2000)
  } catch {
    window.location.href = `mailto:${EMAIL}`
  }
})

/* ---------- Footer year ---------- */

const year = document.querySelector('[data-year]')
if (year) year.textContent = String(new Date().getFullYear())

/* ---------- Hero 3D scene ---------- */

const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec2 uPointer;

  attribute float aRandom;

  varying float vRandom;
  varying float vDepth;

  void main() {
    vRandom = aRandom;

    vec3 p = position;
    float wave =
      sin(p.x * 1.7 + uTime * 0.55) *
      cos(p.y * 2.1 - uTime * 0.45) *
      sin(p.z * 1.9 + uTime * 0.35);

    p *= 1.0 + wave * 0.15;
    p.xy += uPointer * 0.2 * (0.35 + aRandom);

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mvPosition.z;

    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = uSize * uPixelRatio * (0.45 + aRandom) * (7.0 / -mvPosition.z);
  }
`

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying float vRandom;
  varying float vDepth;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float dist = length(uv);
    if (dist > 0.5) discard;

    float alpha = smoothstep(0.5, 0.0, dist);
    float depthFade = 1.0 - smoothstep(5.0, 11.0, vDepth);
    vec3 color = mix(uColorA, uColorB, smoothstep(0.15, 0.9, vRandom));

    gl_FragColor = vec4(color, alpha * (0.22 + depthFade * 0.65));
  }
`

async function initScene() {
  const mount = document.querySelector('[data-scene]')
  if (!mount) return

  let THREE
  try {
    THREE = await import('https://unpkg.com/three@0.187.0/build/three.module.js')
  } catch (error) {
    console.warn('3D scene unavailable:', error)
    return
  }

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  } catch {
    return
  }

  renderer.setClearColor(0x000000, 0)
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  mount.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100)
  camera.position.set(0, 0, 7)

  const group = new THREE.Group()
  scene.add(group)

  const COUNT = 9000
  const positions = new Float32Array(COUNT * 3)
  const randoms = new Float32Array(COUNT)
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))

  for (let i = 0; i < COUNT; i += 1) {
    const t = (i + 0.5) / COUNT
    const phi = Math.acos(1 - 2 * t)
    const theta = goldenAngle * i
    const radius = 2.25 + Math.random() * 0.14

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta)
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta)
    positions[i * 3 + 2] = radius * Math.cos(phi)
    randoms[i] = Math.random()
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1))

  const uniforms = {
    uTime: { value: 0 },
    uSize: { value: 2.6 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uColorA: { value: new THREE.Color('#ff7a45') },
    uColorB: { value: new THREE.Color('#7f9dff') },
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })

  group.add(new THREE.Points(geometry, material))

  const rings = new THREE.Group()
  const ringGeometry = new THREE.TorusGeometry(2.72, 0.0055, 6, 220)
  const ringColors = ['#ff9a6b', '#7f9dff', '#f5f1ea']
  const ringMaterials = ringColors.map(
    (color, index) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: [0.35, 0.3, 0.12][index] }),
  )

  ringMaterials.forEach((ringMaterial, index) => {
    const ring = new THREE.Mesh(ringGeometry, ringMaterial)
    ring.rotation.x = Math.PI / 2 + index * 0.55
    ring.rotation.y = index * 0.7
    ring.scale.setScalar(1 + index * 0.13)
    rings.add(ring)
  })
  group.add(rings)

  const coreGeometry = new THREE.IcosahedronGeometry(0.62, 1)
  const coreMaterial = new THREE.MeshBasicMaterial({
    color: '#ffb38d',
    wireframe: true,
    transparent: true,
    opacity: 0.38,
  })
  const core = new THREE.Mesh(coreGeometry, coreMaterial)
  group.add(core)

  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = 256
  glowCanvas.height = 256
  const glowContext = glowCanvas.getContext('2d')
  let glowTexture = null

  if (glowContext) {
    const gradient = glowContext.createRadialGradient(128, 128, 0, 128, 128, 128)
    gradient.addColorStop(0, 'rgba(255, 181, 138, 0.9)')
    gradient.addColorStop(0.3, 'rgba(255, 122, 69, 0.35)')
    gradient.addColorStop(1, 'rgba(255, 122, 69, 0)')
    glowContext.fillStyle = gradient
    glowContext.fillRect(0, 0, 256, 256)

    glowTexture = new THREE.CanvasTexture(glowCanvas)
    glowTexture.colorSpace = THREE.SRGBColorSpace

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    glow.scale.setScalar(3.4)
    group.add(glow)
  }

  const pointer = new THREE.Vector2(0, 0)
  const pointerTarget = new THREE.Vector2(0, 0)

  const handlePointerMove = (event) => {
    pointerTarget.set((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
  }

  const resize = () => {
    const width = mount.clientWidth || 1
    const height = mount.clientHeight || 1
    const dpr = Math.min(window.devicePixelRatio, 2)

    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)

    camera.aspect = width / height
    camera.updateProjectionMatrix()

    uniforms.uPixelRatio.value = dpr

    const wide = width >= 960
    group.position.set(wide ? 2.25 : 0, wide ? 0.1 : 0.85, 0)
    group.scale.setScalar(wide ? 1 : 0.85)
  }

  resize()

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(resize).observe(mount)
  } else {
    window.addEventListener('resize', resize)
  }

  window.addEventListener('pointermove', handlePointerMove, { passive: true })

  const start = performance.now()
  let frame = 0
  let spin = 0

  const render = () => {
    pointer.lerp(pointerTarget, 0.045)
    uniforms.uPointer.value.copy(pointer)
    uniforms.uTime.value = (performance.now() - start) / 1000

    spin += reduceMotion ? 0 : 0.0014
    group.rotation.y = spin + pointer.x * 0.35
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, -pointer.y * 0.22, 0.05)

    rings.rotation.z = spin * 0.6
    rings.rotation.x = pointer.y * 0.12
    core.rotation.y -= reduceMotion ? 0 : 0.004
    core.rotation.x += reduceMotion ? 0 : 0.002

    renderer.render(scene, camera)
    if (!reduceMotion) frame = requestAnimationFrame(render)
  }

  render()

  if (!reduceMotion) {
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(frame)
      if (!document.hidden) frame = requestAnimationFrame(render)
    })
  }
}

initScene()

/* ---------- GitHub activity widget ---------- */

function isSafeGithubHref(rawUrl) {
  if (typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com'
  } catch {
    return false
  }
}

function formatShortDate(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function formatCalendarDate(yyyyMmDd) {
  if (!yyyyMmDd) return ''
  const date = new Date(`${yyyyMmDd}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return yyyyMmDd
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function createArrowIcon() {
  const svgNs = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(svgNs, 'svg')
  svg.setAttribute('class', 'icon github-item-arrow')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(svgNs, 'path')
  path.setAttribute('d', 'M7 17 17 7M7 7h10v10')
  svg.appendChild(path)
  return svg
}

function initGithubWidget() {
  const root = document.querySelector('[data-github-widget]')
  if (!root) return

  const profileLink = root.querySelector('[data-gh-profile-link]')
  const handleEl = root.querySelector('[data-gh-handle]')
  const summaryEl = root.querySelector('[data-gh-summary]')
  const yearsWrap = root.querySelector('[data-gh-years]')
  const refreshBtn = root.querySelector('[data-gh-refresh]')

  const statContributions = root.querySelector('[data-gh-stat-contributions]')
  const statContributionsLabel = root.querySelector('[data-gh-stat-contributions-label]')
  const statRepos = root.querySelector('[data-gh-stat-repos]')
  const statActive = root.querySelector('[data-gh-stat-active]')
  const statActiveLabel = root.querySelector('[data-gh-stat-active-label]')
  const statStreak = root.querySelector('[data-gh-stat-streak]')

  const dayReadout = root.querySelector('[data-gh-day-readout]')
  const calendarWrap = root.querySelector('[data-gh-calendar-wrap]')
  const noticeEl = root.querySelector('[data-gh-notice]')

  const reposList = root.querySelector('[data-gh-repos]')
  const repoCountEl = root.querySelector('[data-gh-repo-count]')
  const commitsList = root.querySelector('[data-gh-commits]')
  const commitCountEl = root.querySelector('[data-gh-commit-count]')
  const langChartEl = root.querySelector('[data-gh-lang-chart]')
  const langMetaEl = root.querySelector('[data-gh-lang-meta]')

  let langChartModulePromise = null
  function getLangChartModule() {
    if (!langChartModulePromise) {
      langChartModulePromise = import('/dist/github-lang-chart.js').catch((err) => {
        console.warn('Language chart unavailable:', err)
        return null
      })
    }
    return langChartModulePromise
  }

  function formatLanguageBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return ''
    if (bytes < 1024) return `${bytes} B`
    const kb = bytes / 1024
    if (kb < 1024) return `${kb.toFixed(1)} KB`
    return `${(kb / 1024).toFixed(2)} MB`
  }

  async function renderLanguages(languages) {
    const items = Array.isArray(languages) ? languages : []
    if (langMetaEl) {
      const totalBytes = items.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0)
      const countText = `${items.length} ${items.length === 1 ? 'language' : 'languages'}`
      const sizeText = totalBytes > 10 ? formatLanguageBytes(totalBytes) : ''
      langMetaEl.textContent = sizeText ? `${countText} · ${sizeText}` : countText
    }
    if (!langChartEl) return
    const mod = await getLangChartModule()
    if (mod && typeof mod.renderLanguageChart === 'function') {
      mod.renderLanguageChart(langChartEl, items)
    } else {
      langChartEl.textContent = ''
      const fallback = document.createElement('p')
      fallback.className = 'github-empty'
      fallback.textContent = 'Language chart unavailable.'
      langChartEl.appendChild(fallback)
    }
  }

  const INTENSITY_TIERS = ['none', 'low', 'medium', 'high', 'peak']
  const INTENSITY_LABELS = ['No activity', 'Low activity', 'Medium activity', 'High activity', 'Peak activity']
  const legendWrap = root.querySelector('[data-gh-legend]')
  const legendButtons = Array.from(legendWrap?.querySelectorAll('.gh-legend-btn') || [])
  const matchToggleBtn = root.querySelector('[data-gh-match-toggle]')
  const matchToggleLabel = root.querySelector('[data-gh-match-label]')
  const matchPauseIcon = root.querySelector('[data-gh-match-pause-icon]')
  const matchPlayIcon = root.querySelector('[data-gh-match-play-icon]')
  const matchScoreEl = root.querySelector('[data-gh-match-score]')

  let activeYear = 'auto'
  let isLoading = false
  let pinnedLegendLevel = null
  let currentGridEl = null
  let currentPeriodText = 'the last 12 months'
  let currentDefaultReadout = ''
  let currentLevelCounts = [0, 0, 0, 0, 0]
  let matchEnabled = !reduceMotion
  let calendarInView = true
  let activeMatch = null

  function syncMatchToggleUi() {
    if (!matchToggleBtn) return
    matchToggleBtn.setAttribute('aria-pressed', String(matchEnabled))
    if (matchToggleLabel) {
      matchToggleLabel.textContent = matchEnabled ? 'Pause match' : 'Play match'
    }
    matchPauseIcon?.toggleAttribute('hidden', !matchEnabled)
    matchPlayIcon?.toggleAttribute('hidden', matchEnabled)
    if (matchScoreEl) matchScoreEl.hidden = !matchEnabled
  }

  syncMatchToggleUi()

  if ('IntersectionObserver' in window) {
    const visObserver = new IntersectionObserver(
      (entries) => {
        calendarInView = entries.some((entry) => entry.isIntersecting)
        activeMatch?.syncRunState()
      },
      { threshold: 0.05 },
    )
    visObserver.observe(root)
  }

  document.addEventListener('visibilitychange', () => {
    activeMatch?.syncRunState()
  })

  matchToggleBtn?.addEventListener('click', () => {
    matchEnabled = !matchEnabled
    syncMatchToggleUi()
    if (!matchEnabled) {
      activeMatch?.pauseAndClear()
    } else {
      activeMatch?.syncRunState()
    }
  })

  function resolveIntensityLevel(day, maxCount) {
    const count = Math.max(0, Number(day?.count) || 0)
    const reported = Number(day?.level)
    if (count === 0) return 0
    if (Number.isInteger(reported) && reported >= 1 && reported <= 4) {
      return reported
    }
    if (maxCount <= 1) return 4
    const ratio = count / maxCount
    if (ratio <= 0.25) return 1
    if (ratio <= 0.5) return 2
    if (ratio <= 0.75) return 3
    return 4
  }

  function applyLegendHighlight(level) {
    if (!currentGridEl) return
    if (level === null || level === undefined) {
      delete currentGridEl.dataset.highlightLevel
      if (dayReadout && currentDefaultReadout) dayReadout.textContent = currentDefaultReadout
      return
    }
    currentGridEl.dataset.highlightLevel = String(level)
    const matchCount = currentLevelCounts[level] || 0
    const tierLabel = INTENSITY_LABELS[level] || 'Activity'
    if (dayReadout) {
      dayReadout.textContent = `${tierLabel} · ${matchCount} ${matchCount === 1 ? 'day' : 'days'} in ${currentPeriodText}`
    }
  }

  function syncLegendPressedState() {
    legendButtons.forEach((btn) => {
      const btnLevel = Number(btn.dataset.level)
      btn.setAttribute('aria-pressed', String(pinnedLegendLevel === btnLevel))
    })
  }

  legendButtons.forEach((btn) => {
    const level = Number(btn.dataset.level)
    btn.addEventListener('mouseenter', () => {
      if (pinnedLegendLevel === null) applyLegendHighlight(level)
    })
    btn.addEventListener('focus', () => {
      if (pinnedLegendLevel === null) applyLegendHighlight(level)
    })
    btn.addEventListener('mouseleave', () => {
      if (pinnedLegendLevel === null) applyLegendHighlight(null)
    })
    btn.addEventListener('blur', () => {
      if (pinnedLegendLevel === null) applyLegendHighlight(null)
    })
    btn.addEventListener('click', () => {
      pinnedLegendLevel = pinnedLegendLevel === level ? null : level
      syncLegendPressedState()
      applyLegendHighlight(pinnedLegendLevel)
    })
  })

  const tooltip = document.createElement('div')
  tooltip.className = 'gh-tooltip'
  tooltip.id = 'gh-calendar-tooltip'
  tooltip.setAttribute('role', 'tooltip')
  tooltip.dataset.placement = 'top'
  tooltip.dataset.visible = 'false'
  tooltip.hidden = true

  const tooltipSwatch = document.createElement('span')
  tooltipSwatch.className = 'gh-cell gh-tooltip-swatch'
  tooltipSwatch.setAttribute('aria-hidden', 'true')
  const tooltipCount = document.createElement('strong')
  tooltipCount.className = 'gh-tooltip-count'
  const tooltipDate = document.createElement('span')
  tooltipDate.className = 'gh-tooltip-date'
  tooltip.appendChild(tooltipSwatch)
  tooltip.appendChild(tooltipCount)
  tooltip.appendChild(tooltipDate)
  document.body.appendChild(tooltip)

  let activeCell = null

  function hideTooltip() {
    if (activeCell) {
      activeCell.removeAttribute('aria-describedby')
      activeCell = null
    }
    tooltip.dataset.visible = 'false'
    tooltip.hidden = true
  }

  function showTooltip(cell, count, formattedDate, level, intensity) {
    if (activeCell && activeCell !== cell) {
      activeCell.removeAttribute('aria-describedby')
    }
    activeCell = cell
    cell.setAttribute('aria-describedby', tooltip.id)

    tooltipSwatch.dataset.level = String(level)
    tooltipSwatch.dataset.intensity = intensity
    tooltipCount.textContent =
      count === 0 ? 'No contributions' : `${count} ${count === 1 ? 'contribution' : 'contributions'}`
    tooltipDate.textContent = `on ${formattedDate}`
    tooltip.dataset.active = String(count > 0)
    tooltip.dataset.level = String(level)
    tooltip.dataset.intensity = intensity
    tooltip.hidden = false

    const cellRect = cell.getBoundingClientRect()
    const tipRect = tooltip.getBoundingClientRect()
    const viewportMargin = 12
    const gap = 9

    const cellCenterX = cellRect.left + cellRect.width / 2
    let left = cellCenterX - tipRect.width / 2
    left = Math.max(viewportMargin, Math.min(left, window.innerWidth - tipRect.width - viewportMargin))

    const placeBelow = cellRect.top < tipRect.height + 76
    const top = placeBelow ? cellRect.bottom + gap : cellRect.top - tipRect.height - gap

    const caretX = Math.max(12, Math.min(tipRect.width - 12, cellCenterX - left))

    tooltip.dataset.placement = placeBelow ? 'bottom' : 'top'
    tooltip.style.left = `${Math.round(left)}px`
    tooltip.style.top = `${Math.round(top)}px`
    tooltip.style.setProperty('--caret-x', `${Math.round(caretX)}px`)
    tooltip.dataset.visible = 'true'
  }

  window.addEventListener('scroll', hideTooltip, { passive: true })
  window.addEventListener('resize', hideTooltip)
  calendarWrap?.addEventListener('scroll', hideTooltip, { passive: true })
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hideTooltip()
      if (pinnedLegendLevel !== null) {
        pinnedLegendLevel = null
        syncLegendPressedState()
        applyLegendHighlight(null)
      }
    }
  })
  document.addEventListener('pointerdown', (event) => {
    if (activeCell && !event.target?.closest?.('.gh-cell')) hideTooltip()
  })

  function setLoading(loading) {
    isLoading = loading
    refreshBtn?.setAttribute('data-loading', String(loading))
    if (refreshBtn) refreshBtn.disabled = loading
  }

  function showNotice(text, buttonLabel, onAction) {
    if (!noticeEl) return
    noticeEl.textContent = ''
    const msg = document.createElement('span')
    msg.textContent = text
    noticeEl.appendChild(msg)

    if (buttonLabel && typeof onAction === 'function') {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'github-notice-btn'
      btn.textContent = buttonLabel
      btn.addEventListener('click', onAction)
      noticeEl.appendChild(btn)
    }

    noticeEl.hidden = false
  }

  function hideNotice() {
    if (!noticeEl) return
    noticeEl.hidden = true
    noticeEl.textContent = ''
  }

  function renderYearTabs(availableYears, selectedYear) {
    if (!yearsWrap) return
    yearsWrap.textContent = ''

    availableYears.forEach((year) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'github-year-btn'
      btn.textContent = year === 'last' ? 'Last year' : year
      btn.setAttribute('aria-pressed', String(year === selectedYear))
      btn.addEventListener('click', () => {
        if (isLoading || year === activeYear) return
        loadActivity(year, false)
      })
      yearsWrap.appendChild(btn)
    })
  }

  function renderCalendar(days, selectedYear, totalContributions) {
    if (!calendarWrap) return
    activeMatch?.destroy()
    activeMatch = null
    hideTooltip()
    pinnedLegendLevel = null
    syncLegendPressedState()
    currentGridEl = null
    calendarWrap.textContent = ''

    const periodText = selectedYear === 'last' ? 'the last 12 months' : selectedYear
    const defaultReadout =
      totalContributions === 1
        ? `1 contribution in ${periodText} · hover a day to inspect`
        : `${totalContributions.toLocaleString('en-US')} contributions in ${periodText} · hover a day to inspect`

    currentPeriodText = periodText
    currentDefaultReadout = defaultReadout
    currentLevelCounts = [0, 0, 0, 0, 0]

    if (dayReadout) dayReadout.textContent = defaultReadout

    if (!Array.isArray(days) || days.length === 0) {
      const empty = document.createElement('p')
      empty.className = 'github-empty'
      empty.textContent = 'Contribution calendar unavailable for this period.'
      calendarWrap.appendChild(empty)
      return
    }

    const firstDate = new Date(`${days[0].date}T00:00:00Z`)
    const leadingBlank = Number.isNaN(firstDate.getTime()) ? 0 : firstDate.getUTCDay()
    const totalSlots = leadingBlank + days.length
    const weekCount = Math.ceil(totalSlots / 7)

    const container = document.createElement('div')
    container.className = 'gh-calendar'

    const monthsRow = document.createElement('div')
    monthsRow.className = 'gh-months'
    monthsRow.style.gridTemplateColumns = `repeat(${weekCount}, minmax(10px, 1fr))`

    const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
    let lastMonth = -1
    for (let week = 0; week < weekCount; week += 1) {
      const span = document.createElement('span')
      span.className = 'gh-month-label'
      const sampleIndex = week * 7 - leadingBlank
      const sampleDay = days[Math.max(0, Math.min(days.length - 1, sampleIndex))]
      if (sampleDay && sampleIndex >= 0) {
        const d = new Date(`${sampleDay.date}T00:00:00Z`)
        const m = d.getUTCMonth()
        if (m !== lastMonth) {
          span.textContent = monthFormatter.format(d)
          lastMonth = m
        }
      }
      monthsRow.appendChild(span)
    }

    const weekdays = document.createElement('div')
    weekdays.className = 'gh-weekdays'
    weekdays.setAttribute('aria-hidden', 'true')
    ;['', 'Mon', '', 'Wed', '', 'Fri', ''].forEach((label) => {
      const s = document.createElement('span')
      s.textContent = label
      weekdays.appendChild(s)
    })

    const grid = document.createElement('div')
    grid.className = 'gh-grid'
    grid.setAttribute('role', 'grid')
    grid.setAttribute('aria-label', `GitHub contributions for ${periodText}`)
    currentGridEl = grid

    for (let i = 0; i < leadingBlank; i += 1) {
      const spacer = document.createElement('span')
      spacer.className = 'gh-cell gh-cell-empty'
      spacer.setAttribute('aria-hidden', 'true')
      grid.appendChild(spacer)
    }

    const maxCount = days.reduce((max, item) => Math.max(max, Number(item.count) || 0), 0)

    days.forEach((day) => {
      const cell = document.createElement('button')
      cell.type = 'button'
      cell.className = 'gh-cell'

      const count = Math.max(0, Number(day.count) || 0)
      const level = resolveIntensityLevel(day, maxCount)
      const intensity = INTENSITY_TIERS[level] || 'none'
      currentLevelCounts[level] += 1

      cell.dataset.level = String(level)
      cell.dataset.intensity = intensity
      cell.dataset.count = String(count)
      if (typeof day.date === 'string') cell.dataset.date = day.date

      const formattedDate = formatCalendarDate(day.date)
      const label =
        count === 0
          ? `No contributions on ${formattedDate}`
          : `${count} ${count === 1 ? 'contribution' : 'contributions'} on ${formattedDate}`

      cell.setAttribute('aria-label', label)

      const inspectDay = () => {
        if (dayReadout) dayReadout.textContent = label
        showTooltip(cell, count, formattedDate, level, intensity)
      }
      cell.addEventListener('mouseenter', inspectDay)
      cell.addEventListener('focus', inspectDay)
      cell.addEventListener('click', inspectDay)
      cell.addEventListener('mouseleave', () => {
        if (activeCell === cell) hideTooltip()
      })
      cell.addEventListener('blur', () => {
        if (activeCell === cell) {
          hideTooltip()
          if (pinnedLegendLevel !== null) {
            applyLegendHighlight(pinnedLegendLevel)
          } else if (dayReadout) {
            dayReadout.textContent = defaultReadout
          }
        }
      })
      grid.appendChild(cell)
    })

    grid.addEventListener('mouseleave', () => {
      hideTooltip()
      if (pinnedLegendLevel !== null) {
        applyLegendHighlight(pinnedLegendLevel)
      } else if (dayReadout) {
        dayReadout.textContent = defaultReadout
      }
    })

    const gridStage = document.createElement('div')
    gridStage.className = 'gh-grid-stage'

    const cricketCanvas = document.createElement('canvas')
    cricketCanvas.className = 'gh-cricket-canvas'
    cricketCanvas.setAttribute('aria-hidden', 'true')

    gridStage.appendChild(grid)
    gridStage.appendChild(cricketCanvas)

    container.appendChild(monthsRow)
    container.appendChild(weekdays)
    container.appendChild(gridStage)
    calendarWrap.appendChild(container)

    activeMatch = createCricketMatchCanvas({
      canvas: cricketCanvas,
      stageEl: gridStage,
      gridEl: grid,
      scoreEl: matchScoreEl,
    })
    activeMatch.syncRunState()
  }

  function createCricketMatchCanvas({ canvas, stageEl, gridEl, scoreEl }) {
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return { syncRunState() {}, pauseAndClear() {}, destroy() {} }
    }

    const PLAYBOOK = [
      { type: 'four', runs: 4, label: '4!', targetX: 0.94, targetY: 0.24, fielder: 0 },
      { type: 'single', runs: 1, label: '+1', targetX: 0.63, targetY: 0.26, fielder: 0 },
      { type: 'six', runs: 6, label: '6!', targetX: 0.97, targetY: 0.14, fielder: 2 },
      { type: 'two', runs: 2, label: '+2', targetX: 0.78, targetY: 0.79, fielder: 1 },
      { type: 'wicket', runs: 0, label: 'OUT!', targetX: 0.44, targetY: 0.56, fielder: -1 },
      { type: 'four', runs: 4, label: '4!', targetX: 0.95, targetY: 0.78, fielder: 1 },
      { type: 'single', runs: 1, label: '+1', targetX: 0.58, targetY: 0.78, fielder: 3 },
      { type: 'six', runs: 6, label: '6!', targetX: 0.96, targetY: 0.54, fielder: 2 },
    ]

    let width = 680
    let height = 95
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    let rafId = 0
    let lastTime = 0
    let destroyed = false

    let runs = 0
    let wickets = 0
    let balls = 0
    let playIndex = 0
    let currentPlay = PLAYBOOK[0]

    // Phases: 'runup' -> 'bowl' -> 'flight' -> 'fieldReturn' -> 'celebrate'
    let phase = 'runup'
    let phaseTime = 0
    let scoredThisBall = false
    let wicketsBroken = false

    const ballTrail = []
    const particles = []
    let callout = null
    let flyingBails = []

    const fielders = [
      { homeX: 0.62, homeY: 0.23, x: 0.62, y: 0.23, runPhase: 0 },
      { homeX: 0.77, homeY: 0.79, x: 0.77, y: 0.79, runPhase: 0 },
      { homeX: 0.89, homeY: 0.34, x: 0.89, y: 0.34, runPhase: 0 },
      { homeX: 0.54, homeY: 0.82, x: 0.54, y: 0.82, runPhase: 0 },
    ]

    function updateScoreText() {
      if (!scoreEl) return
      const overs = `${Math.floor(balls / 6)}.${balls % 6}`
      scoreEl.textContent = `${runs}/${wickets} · ${overs} ov`
    }

    function resize() {
      const rect = stageEl.getBoundingClientRect()
      width = Math.max(320, Math.round(rect.width || 680))
      height = Math.max(88, Math.round(rect.height || 95))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    let resizeObserver = null
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(stageEl)
    }
    resize()
    updateScoreText()

    function spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.45
        const speed = 28 + Math.random() * 52
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          color,
          size: 1.6 + Math.random() * 1.6,
        })
      }
    }

    function spawnBails(stumpX, stumpY) {
      flyingBails = [
        { x: stumpX - 2, y: stumpY - 12, vx: 42, vy: -52, rot: 0, vrot: 11 },
        { x: stumpX + 2, y: stumpY - 12, vx: 65, vy: -38, rot: 0, vrot: -13 },
      ]
    }

    function startNextDelivery() {
      if (balls >= 12 || wickets >= 3) {
        runs = 0
        wickets = 0
        balls = 0
      }
      currentPlay = PLAYBOOK[playIndex % PLAYBOOK.length]
      playIndex += 1
      phase = 'runup'
      phaseTime = 0
      scoredThisBall = false
      wicketsBroken = false
      flyingBails = []
      ballTrail.length = 0
      updateScoreText()
    }

    function drawStumps(x, y, broken) {
      ctx.save()
      ctx.lineWidth = 1.4
      ctx.strokeStyle = '#d9b584'
      const offsets = [-3.5, 0, 3.5]
      offsets.forEach((dx, idx) => {
        ctx.beginPath()
        ctx.moveTo(x + dx, y)
        if (broken && idx === 2) {
          ctx.lineTo(x + dx + 7, y - 9)
        } else {
          ctx.lineTo(x + dx, y - 12)
        }
        ctx.stroke()
      })
      if (!broken) {
        ctx.strokeStyle = '#ff9a6b'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(x - 4, y - 12.2)
        ctx.lineTo(x + 4, y - 12.2)
        ctx.stroke()
      }
      ctx.restore()
    }

    function drawPlayer({
      x,
      y,
      z = 0,
      jersey = '#7f9dff',
      trousers = '#e9e4db',
      helmet = null,
      facing = 1,
      runPhase = 0,
      batAngle = null,
      armAngle = null,
      crouch = false,
      umpireSignal = null,
    }) {
      ctx.save()
      // Soft ground shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)'
      ctx.beginPath()
      ctx.ellipse(x, y + 1, 5.2, 2.1, 0, 0, Math.PI * 2)
      ctx.fill()

      const py = y - z
      const stride = Math.sin(runPhase) * 4.2
      const hipY = crouch ? py - 5.5 : py - 7
      const shoulderY = crouch ? py - 11.5 : py - 14
      const headY = crouch ? py - 15 : py - 17.5

      // Legs
      ctx.strokeStyle = trousers
      ctx.lineWidth = 2.1
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x - 1, hipY)
      ctx.lineTo(x - 1.5 - stride, py - 0.5)
      ctx.moveTo(x + 1, hipY)
      ctx.lineTo(x + 1.5 + stride, py - 0.5)
      ctx.stroke()

      // Torso / jersey
      ctx.strokeStyle = jersey
      ctx.lineWidth = 4.2
      ctx.beginPath()
      ctx.moveTo(x, hipY - 0.5)
      ctx.lineTo(x, shoulderY)
      ctx.stroke()

      // Arms / signals
      ctx.strokeStyle = jersey
      ctx.lineWidth = 1.8
      if (umpireSignal === 'six') {
        ctx.beginPath()
        ctx.moveTo(x - 2, shoulderY + 1)
        ctx.lineTo(x - 5.5, shoulderY - 6.5)
        ctx.moveTo(x + 2, shoulderY + 1)
        ctx.lineTo(x + 5.5, shoulderY - 6.5)
        ctx.stroke()
      } else if (umpireSignal === 'out') {
        ctx.beginPath()
        ctx.moveTo(x + 1.5, shoulderY + 1)
        ctx.lineTo(x + 3.5, shoulderY - 7)
        ctx.stroke()
      } else if (umpireSignal === 'four') {
        const wave = Math.sin(phaseTime * 14) * 3.5
        ctx.beginPath()
        ctx.moveTo(x + 1.5, shoulderY + 1)
        ctx.lineTo(x + 6 + wave, shoulderY + 1)
        ctx.stroke()
      } else if (armAngle !== null) {
        ctx.beginPath()
        ctx.moveTo(x, shoulderY + 1)
        ctx.lineTo(x + Math.cos(armAngle) * 6.5, shoulderY + 1 + Math.sin(armAngle) * 6.5)
        ctx.stroke()
      } else {
        const armSwing = Math.sin(runPhase + Math.PI) * 3.2
        ctx.beginPath()
        ctx.moveTo(x, shoulderY + 1)
        ctx.lineTo(x + facing * 3.5 + armSwing, shoulderY + 4.5)
        ctx.stroke()
      }

      // Cricket bat
      if (batAngle !== null) {
        const handX = x + facing * 2.5
        const handY = shoulderY + 3.5
        const tipX = handX + Math.cos(batAngle) * 10.5
        const tipY = handY + Math.sin(batAngle) * 10.5
        ctx.strokeStyle = '#e7bf87'
        ctx.lineWidth = 2.6
        ctx.beginPath()
        ctx.moveTo(handX, handY)
        ctx.lineTo(tipX, tipY)
        ctx.stroke()
      }

      // Head & helmet/hat
      ctx.fillStyle = '#f2c9a8'
      ctx.beginPath()
      ctx.arc(x, headY, 2.7, 0, Math.PI * 2)
      ctx.fill()

      if (helmet) {
        ctx.fillStyle = helmet
        ctx.beginPath()
        ctx.arc(x, headY - 0.5, 2.9, Math.PI, Math.PI * 2)
        ctx.fill()
        ctx.fillRect(x + (facing > 0 ? 0 : -3.5), headY - 1.2, 3.6, 1.1)
      }

      ctx.restore()
    }

    function drawBall(x, y, z) {
      // Ground shadow
      const shadowScale = Math.max(0.45, 1 - z / 90)
      ctx.fillStyle = `rgba(0, 0, 0, ${0.42 * shadowScale})`
      ctx.beginPath()
      ctx.ellipse(x, y + 1, 3.1 * shadowScale, 1.3 * shadowScale, 0, 0, Math.PI * 2)
      ctx.fill()

      // Ember trail
      for (let i = 0; i < ballTrail.length; i += 1) {
        const pt = ballTrail[i]
        const alpha = ((i + 1) / ballTrail.length) * 0.45
        const r = 1.2 + ((i + 1) / ballTrail.length) * 1.4
        ctx.fillStyle = `rgba(255, 122, 69, ${alpha})`
        ctx.beginPath()
        ctx.arc(pt.x, pt.y - pt.z, r, 0, Math.PI * 2)
        ctx.fill()
      }

      // Ball body
      const by = y - z
      ctx.save()
      ctx.shadowColor = 'rgba(255, 122, 69, 0.9)'
      ctx.shadowBlur = 7
      ctx.fillStyle = '#ff6438'
      ctx.beginPath()
      ctx.arc(x, by, 2.7, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fff3eb'
      ctx.beginPath()
      ctx.arc(x - 0.7, by - 0.7, 0.9, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    function updateAndDraw(dt) {
      ctx.clearRect(0, 0, width, height)

      const pitchY = height * 0.58
      const bowlerCreaseX = width * 0.22
      const batterCreaseX = width * 0.43
      const bowlerStumpX = bowlerCreaseX - 6
      const batterStumpX = batterCreaseX + 8
      const keeperX = batterStumpX + 20
      const umpireX = bowlerStumpX - 16

      // Subtle translucent pitch strip & creases
      ctx.save()
      ctx.fillStyle = 'rgba(229, 193, 142, 0.08)'
      ctx.beginPath()
      ctx.roundRect(bowlerStumpX - 8, pitchY - 12, batterStumpX - bowlerStumpX + 16, 22, 4)
      ctx.fill()

      ctx.strokeStyle = 'rgba(245, 241, 234, 0.22)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(bowlerCreaseX, pitchY - 11)
      ctx.lineTo(bowlerCreaseX, pitchY + 9)
      ctx.moveTo(batterCreaseX, pitchY - 11)
      ctx.lineTo(batterCreaseX, pitchY + 9)
      ctx.stroke()

      // Subtle right boundary rope arc
      ctx.strokeStyle = 'rgba(255, 122, 69, 0.2)'
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(width - 8, 6)
      ctx.lineTo(width - 8, height - 6)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()

      // Phase timings
      phaseTime += dt

      let bowlerX = bowlerCreaseX - 54
      let bowlerZ = 0
      let bowlerRunPhase = 0
      let bowlerArm = null

      let batterX = batterCreaseX
      let batterY = pitchY + 1
      let batterRunPhase = 0
      let batterBatAngle = Math.PI * 0.72
      let nonStrikerX = bowlerCreaseX + 6
      let nonStrikerY = pitchY - 8
      let nonStrikerRunPhase = 0
      let nonStrikerBatAngle = Math.PI * 0.45

      let umpireSignal = null
      let ball = null

      const targetFielder = currentPlay.fielder >= 0 ? fielders[currentPlay.fielder] : null
      const hitTargetX = width * currentPlay.targetX
      const hitTargetY = height * currentPlay.targetY

      if (phase === 'runup') {
        const dur = 0.85
        const t = Math.min(1, phaseTime / dur)
        bowlerX = bowlerCreaseX - 56 + t * 56
        bowlerRunPhase = t * 18
        if (t > 0.78) {
          const jumpT = (t - 0.78) / 0.22
          bowlerZ = Math.sin(jumpT * Math.PI) * 5
          bowlerArm = -Math.PI * 0.9 + jumpT * Math.PI * 1.15
        }
        if (t >= 1) {
          phase = 'bowl'
          phaseTime = 0
          ballTrail.length = 0
        }
      } else if (phase === 'bowl') {
        const dur = 0.56
        const t = Math.min(1, phaseTime / dur)
        bowlerX = bowlerCreaseX + Math.min(14, t * 22)
        bowlerRunPhase = 18 + t * 5
        bowlerArm = Math.PI * 0.25 + t * 0.7

        const bx = bowlerCreaseX + 4 + (batterCreaseX - bowlerCreaseX - 4) * t
        const by = pitchY
        // Bounce at t = 0.66
        let bz = 0
        if (t < 0.66) {
          const u = t / 0.66
          bz = 11 * (1 - u * u)
        } else {
          const u = (t - 0.66) / 0.34
          bz = Math.sin(u * Math.PI) * 7.5
        }
        ball = { x: bx, y: by, z: bz }
        ballTrail.push({ ...ball })
        if (ballTrail.length > 10) ballTrail.shift()

        // Batter backlift & swing right before impact
        if (t > 0.65) {
          const swingT = (t - 0.65) / 0.35
          batterBatAngle = Math.PI * 0.95 - swingT * Math.PI * 1.25
        }

        if (t >= 1) {
          if (currentPlay.type === 'wicket') {
            wicketsBroken = true
            spawnBails(batterStumpX, pitchY)
            spawnBurst(batterStumpX, pitchY - 8, '#7f9dff', 10)
            if (!scoredThisBall) {
              scoredThisBall = true
              wickets += 1
              balls += 1
              updateScoreText()
            }
            callout = {
              text: 'OUT!',
              x: batterStumpX,
              y: pitchY - 24,
              color: '#7f9dff',
              life: 1.35,
              maxLife: 1.35,
            }
            phase = 'celebrate'
            phaseTime = 0
          } else {
            spawnBurst(batterCreaseX + 2, pitchY - 6, '#ffb38d', 6)
            phase = 'flight'
            phaseTime = 0
            ballTrail.length = 0
          }
        }
      } else if (phase === 'flight') {
        const isBoundary = currentPlay.type === 'six' || currentPlay.type === 'four'
        const dur = currentPlay.type === 'six' ? 1.15 : isBoundary ? 0.95 : 0.85
        const t = Math.min(1, phaseTime / dur)
        bowlerX = bowlerCreaseX + 14

        // Follow-through bat swing
        batterBatAngle = -Math.PI * 0.35

        // Batters running between wickets on singles / twos
        if (currentPlay.type === 'single' || currentPlay.type === 'two') {
          const runT = Math.min(1, t * 1.1)
          batterX = batterCreaseX - (batterCreaseX - bowlerCreaseX) * runT
          nonStrikerX = bowlerCreaseX + 6 + (batterCreaseX - bowlerCreaseX - 6) * runT
          batterRunPhase = phaseTime * 22
          nonStrikerRunPhase = phaseTime * 22
        }

        const bx = batterCreaseX + (hitTargetX - batterCreaseX) * t
        const by = pitchY + (hitTargetY - pitchY) * t
        let bz = 0
        if (currentPlay.type === 'six') {
          bz = Math.sin(t * Math.PI) * 46
        } else if (currentPlay.type === 'four') {
          bz = Math.abs(Math.sin(t * Math.PI * 2.5)) * (14 * (1 - t * 0.55))
        } else {
          bz = Math.abs(Math.sin(t * Math.PI * 1.8)) * (11 * (1 - t * 0.65))
        }

        ball = { x: bx, y: by, z: bz }
        ballTrail.push({ ...ball })
        if (ballTrail.length > 14) ballTrail.shift()

        // Nearest fielder sprints toward ball
        if (targetFielder) {
          const chaseSpeed = isBoundary ? 0.48 : 0.96
          targetFielder.x += (currentPlay.targetX - targetFielder.x) * Math.min(1, dt * 4.5 * chaseSpeed)
          targetFielder.y += (currentPlay.targetY - targetFielder.y) * Math.min(1, dt * 4.5 * chaseSpeed)
          targetFielder.runPhase += dt * 22
        }

        if (t >= 1) {
          if (!scoredThisBall) {
            scoredThisBall = true
            runs += currentPlay.runs
            balls += 1
            updateScoreText()
          }

          if (isBoundary) {
            spawnBurst(hitTargetX, hitTargetY, currentPlay.type === 'six' ? '#ff7a45' : '#ffb38d', currentPlay.type === 'six' ? 16 : 10)
            callout = {
              text: currentPlay.label,
              x: Math.min(width - 28, hitTargetX - 10),
              y: Math.max(20, hitTargetY - 12),
              color: currentPlay.type === 'six' ? '#ff7a45' : '#ffb38d',
              life: 1.3,
              maxLife: 1.3,
            }
            phase = 'celebrate'
            phaseTime = 0
          } else {
            callout = {
              text: currentPlay.label,
              x: (bowlerCreaseX + batterCreaseX) / 2,
              y: pitchY - 24,
              color: '#f5f1ea',
              life: 1.0,
              maxLife: 1.0,
            }
            phase = 'fieldReturn'
            phaseTime = 0
            ballTrail.length = 0
          }
        }
      } else if (phase === 'fieldReturn') {
        const dur = 0.65
        const t = Math.min(1, phaseTime / dur)
        bowlerX = bowlerCreaseX + 10

        const fromX = targetFielder ? targetFielder.x * width : hitTargetX
        const fromY = targetFielder ? targetFielder.y * height : hitTargetY
        const bx = fromX + (keeperX - fromX) * t
        const by = fromY + (pitchY - fromY) * t
        const bz = Math.sin(t * Math.PI) * 16
        ball = { x: bx, y: by, z: bz }
        ballTrail.push({ ...ball })
        if (ballTrail.length > 8) ballTrail.shift()

        if (currentPlay.type === 'two') {
          batterX = bowlerCreaseX + (batterCreaseX - bowlerCreaseX) * t
          nonStrikerX = batterCreaseX - (batterCreaseX - bowlerCreaseX - 6) * t
          batterRunPhase = phaseTime * 22
          nonStrikerRunPhase = phaseTime * 22
        } else {
          batterX = bowlerCreaseX
          nonStrikerX = batterCreaseX
        }

        if (t >= 1) {
          phase = 'celebrate'
          phaseTime = 0
        }
      } else if (phase === 'celebrate') {
        const dur = 1.05
        const t = Math.min(1, phaseTime / dur)
        bowlerX = bowlerCreaseX + 10 - t * 64
        bowlerRunPhase = t * 10

        if (currentPlay.type === 'six') {
          umpireSignal = 'six'
          batterBatAngle = -Math.PI * 0.45
          nonStrikerBatAngle = -Math.PI * 0.55
        } else if (currentPlay.type === 'four') {
          umpireSignal = 'four'
          batterBatAngle = -Math.PI * 0.3
        } else if (currentPlay.type === 'wicket') {
          umpireSignal = 'out'
        }

        if (t >= 1) {
          startNextDelivery()
        }
      }

      // Gently return fielders to home spots when not actively chasing
      fielders.forEach((f) => {
        if (phase !== 'flight' || f !== targetFielder) {
          const dx = f.homeX - f.x
          const dy = f.homeY - f.y
          if (Math.hypot(dx, dy) > 0.005) {
            f.x += dx * Math.min(1, dt * 3.5)
            f.y += dy * Math.min(1, dt * 3.5)
            f.runPhase += dt * 12
          } else {
            f.runPhase = 0
          }
        }
      })

      // Draw stumps
      drawStumps(bowlerStumpX, pitchY, false)
      drawStumps(batterStumpX, pitchY, wicketsBroken)

      // Update & draw flying bails
      if (flyingBails.length > 0) {
        ctx.strokeStyle = '#ff9a6b'
        ctx.lineWidth = 1.8
        flyingBails.forEach((b) => {
          b.x += b.vx * dt
          b.y += b.vy * dt
          b.vy += 170 * dt
          b.rot += b.vrot * dt
          if (b.y > pitchY + 2) {
            b.y = pitchY + 2
            b.vy *= -0.3
            b.vx *= 0.6
          }
          ctx.save()
          ctx.translate(b.x, b.y)
          ctx.rotate(b.rot)
          ctx.beginPath()
          ctx.moveTo(-3, 0)
          ctx.lineTo(3, 0)
          ctx.stroke()
          ctx.restore()
        })
      }

      // Draw umpire
      drawPlayer({
        x: umpireX,
        y: pitchY - 4,
        jersey: '#a29d95',
        trousers: '#35353f',
        helmet: '#f5f1ea',
        facing: 1,
        umpireSignal,
      })

      // Draw bowler
      drawPlayer({
        x: bowlerX,
        y: pitchY + 2,
        z: bowlerZ,
        jersey: '#7f9dff',
        trousers: '#d8d4cc',
        facing: 1,
        runPhase: bowlerRunPhase,
        armAngle: bowlerArm,
      })

      // Draw non-striker
      drawPlayer({
        x: nonStrikerX,
        y: nonStrikerY,
        jersey: '#f5f1ea',
        trousers: '#d8d4cc',
        helmet: '#ff7a45',
        facing: 1,
        runPhase: nonStrikerRunPhase,
        batAngle: nonStrikerBatAngle,
      })

      // Draw striker batter
      drawPlayer({
        x: batterX,
        y: batterY,
        jersey: '#f5f1ea',
        trousers: '#e5e0d7',
        helmet: '#ff7a45',
        facing: -1,
        runPhase: batterRunPhase,
        batAngle: batterBatAngle,
      })

      // Draw wicketkeeper
      drawPlayer({
        x: keeperX,
        y: pitchY + 1,
        jersey: '#6080eb',
        trousers: '#d8d4cc',
        helmet: '#7f9dff',
        facing: -1,
        crouch: phase === 'runup' || phase === 'bowl',
      })

      // Draw outfielders
      fielders.forEach((f) => {
        drawPlayer({
          x: f.x * width,
          y: f.y * height,
          jersey: '#7f9dff',
          trousers: '#d8d4cc',
          facing: -1,
          runPhase: f.runPhase,
        })
      })

      // Draw ball
      if (ball) {
        drawBall(ball.x, ball.y, ball.z)
      }

      // Update & draw particles
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]
        p.life -= dt
        if (p.life <= 0) {
          particles.splice(i, 1)
          continue
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vy += 90 * dt
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife)
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1

      // Floating callout ('4!', '6!', 'OUT!')
      if (callout) {
        callout.life -= dt
        if (callout.life <= 0) {
          callout = null
        } else {
          const progress = 1 - callout.life / callout.maxLife
          ctx.save()
          ctx.globalAlpha = Math.min(1, callout.life * 2)
          ctx.font = "600 12px ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace"
          ctx.textAlign = 'center'
          ctx.fillStyle = 'rgba(8, 8, 11, 0.85)'
          ctx.fillText(callout.text, callout.x + 1, callout.y - progress * 14 + 1)
          ctx.fillStyle = callout.color
          ctx.fillText(callout.text, callout.x, callout.y - progress * 14)
          ctx.restore()
        }
      }
    }

    function frame(timestamp) {
      if (destroyed) return
      if (!lastTime) lastTime = timestamp
      const dt = Math.min(0.05, Math.max(0.001, (timestamp - lastTime) / 1000))
      lastTime = timestamp

      if (!gridEl.dataset.highlightLevel) {
        updateAndDraw(dt)
      } else {
        ctx.clearRect(0, 0, width, height)
      }

      rafId = requestAnimationFrame(frame)
    }

    function stopLoop() {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      lastTime = 0
    }

    function syncRunState() {
      if (destroyed) return
      const shouldRun = matchEnabled && calendarInView && !document.hidden
      if (shouldRun && !rafId) {
        rafId = requestAnimationFrame(frame)
      } else if (!shouldRun && rafId) {
        stopLoop()
      }
    }

    function pauseAndClear() {
      stopLoop()
      ctx.clearRect(0, 0, width, height)
    }

    function destroy() {
      destroyed = true
      pauseAndClear()
      resizeObserver?.disconnect()
    }

    return { syncRunState, pauseAndClear, destroy }
  }

  function renderRepositories(repositories) {
    if (!reposList) return
    reposList.textContent = ''

    const items = Array.isArray(repositories) ? repositories.slice(0, 4) : []
    if (repoCountEl) repoCountEl.textContent = String(items.length).padStart(2, '0')

    if (items.length === 0) {
      const li = document.createElement('li')
      li.className = 'github-empty'
      li.textContent = 'No public repositories found.'
      reposList.appendChild(li)
      return
    }

    items.forEach((repo) => {
      const li = document.createElement('li')
      const link = document.createElement('a')
      link.className = 'github-item-link'
      link.href = isSafeGithubHref(repo.url) ? repo.url : 'https://github.com/ARJUNthelakkad'
      link.target = '_blank'
      link.rel = 'noreferrer noopener'

      const top = document.createElement('div')
      top.className = 'github-item-top'

      const title = document.createElement('span')
      title.className = 'github-item-title'
      title.textContent = repo.name || 'repository'

      top.appendChild(title)
      top.appendChild(createArrowIcon())
      link.appendChild(top)

      const desc = document.createElement('p')
      desc.className = 'github-item-desc'
      desc.textContent =
        repo.description ||
        (repo.latestCommit?.message ? `Latest commit: ${repo.latestCommit.message}` : 'Public repository on GitHub')
      link.appendChild(desc)

      const meta = document.createElement('div')
      meta.className = 'github-item-meta'

      const parts = []
      if (repo.language) parts.push(repo.language)
      parts.push(`${repo.stars || 0} ${repo.stars === 1 ? 'star' : 'stars'}`)
      parts.push(`${repo.forks || 0} ${repo.forks === 1 ? 'fork' : 'forks'}`)
      if (repo.pushedAt) parts.push(`Updated ${formatShortDate(repo.pushedAt)}`)

      parts.forEach((part, idx) => {
        if (idx > 0) {
          const sep = document.createElement('span')
          sep.setAttribute('aria-hidden', 'true')
          sep.textContent = '·'
          meta.appendChild(sep)
        }
        const span = document.createElement('span')
        span.textContent = part
        meta.appendChild(span)
      })

      link.appendChild(meta)
      li.appendChild(link)
      reposList.appendChild(li)
    })
  }

  function renderCommits(commits) {
    if (!commitsList) return
    commitsList.textContent = ''

    const items = Array.isArray(commits) ? commits.slice(0, 5) : []
    if (commitCountEl) commitCountEl.textContent = String(items.length).padStart(2, '0')

    if (items.length === 0) {
      const li = document.createElement('li')
      li.className = 'github-empty'
      li.textContent = 'No recent public commit activity available.'
      commitsList.appendChild(li)
      return
    }

    items.forEach((commit) => {
      const li = document.createElement('li')
      const link = document.createElement('a')
      link.className = 'github-item-link'
      link.href = isSafeGithubHref(commit.url) ? commit.url : 'https://github.com/ARJUNthelakkad'
      link.target = '_blank'
      link.rel = 'noreferrer noopener'

      const top = document.createElement('div')
      top.className = 'github-item-top'

      const title = document.createElement('span')
      title.className = 'github-item-title'
      title.textContent = commit.message || 'Commit pushed'

      top.appendChild(title)
      top.appendChild(createArrowIcon())
      link.appendChild(top)

      const meta = document.createElement('div')
      meta.className = 'github-item-meta'

      const repoSpan = document.createElement('span')
      repoSpan.textContent = commit.repo || 'repository'
      meta.appendChild(repoSpan)

      if (commit.sha) {
        const sep1 = document.createElement('span')
        sep1.setAttribute('aria-hidden', 'true')
        sep1.textContent = '·'
        meta.appendChild(sep1)

        const shaSpan = document.createElement('span')
        shaSpan.className = 'github-mono'
        shaSpan.textContent = commit.sha
        meta.appendChild(shaSpan)
      }

      if (commit.date) {
        const sep2 = document.createElement('span')
        sep2.setAttribute('aria-hidden', 'true')
        sep2.textContent = '·'
        meta.appendChild(sep2)

        const dateSpan = document.createElement('span')
        dateSpan.textContent = formatShortDate(commit.date)
        meta.appendChild(dateSpan)
      }

      link.appendChild(meta)
      li.appendChild(link)
      commitsList.appendChild(li)
    })
  }

  async function loadActivity(year, forceRefresh) {
    setLoading(true)
    hideNotice()

    try {
      const params = new URLSearchParams({ year })
      if (forceRefresh) params.set('refresh', '1')

      const response = await fetch(`/api/github?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      })

      const data = await response.json().catch(() => null)
      if (!response.ok || !data) {
        throw new Error(data?.error || 'Unable to load GitHub activity.')
      }

      activeYear = data.selectedYear || year

      if (handleEl && data.profile?.login) {
        handleEl.textContent = `@${data.profile.login}`
      }
      if (profileLink && isSafeGithubHref(data.profile?.url)) {
        profileLink.href = data.profile.url
      }

      const periodLabel = activeYear === 'last' ? 'last 12 months' : activeYear
      if (summaryEl) {
        const sinceYear = data.profile?.createdAt ? new Date(data.profile.createdAt).getUTCFullYear() : null
        summaryEl.textContent = sinceYear
          ? `Public GitHub profile since ${sinceYear} · showing ${periodLabel}`
          : `Live public GitHub activity · showing ${periodLabel}`
      }

      if (Array.isArray(data.availableYears)) {
        renderYearTabs(data.availableYears, activeYear)
      }

      const stats = data.stats || {}
      if (statContributions) {
        statContributions.textContent = Number(stats.contributions || 0).toLocaleString('en-US')
      }
      if (statContributionsLabel) {
        statContributionsLabel.textContent = activeYear === 'last' ? 'Contributions · 12 mo' : `Contributions · ${activeYear}`
      }
      if (statRepos) {
        statRepos.textContent = String(stats.publicRepos ?? 0).padStart(2, '0')
      }
      if (statActive) {
        statActive.textContent = String(stats.activeDays ?? 0)
      }
      if (statActiveLabel) {
        const peak = stats.maxDay?.count || 0
        statActiveLabel.textContent = peak > 0 ? `Active days · peak ${peak}/day` : 'Active days'
      }
      if (statStreak) {
        const streak = Number(stats.longestStreak || 0)
        statStreak.textContent = `${streak} ${streak === 1 ? 'day' : 'days'}`
      }

      renderCalendar(data.calendar, activeYear, Number(stats.contributions || 0))
      renderLanguages(data.languages)
      renderRepositories(data.repositories)
      renderCommits(data.recentCommits)

      if (Number(stats.contributions || 0) === 0 && Array.isArray(data.availableYears)) {
        const fallbackYear = data.availableYears.find((y) => y !== 'last' && y !== activeYear && y < String(new Date().getUTCFullYear()))
        if (fallbackYear) {
          showNotice(
            `No public contributions recorded in ${periodLabel}.`,
            `View ${fallbackYear}`,
            () => loadActivity(fallbackYear, false),
          )
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load GitHub activity.'
      if (summaryEl) summaryEl.textContent = 'GitHub data temporarily unavailable'
      if (calendarWrap && calendarWrap.querySelector('[data-gh-skeleton]')) {
        calendarWrap.textContent = ''
      }
      if (langChartEl && langChartEl.querySelector('.github-chart-skeleton')) {
        langChartEl.textContent = ''
      }
      showNotice(message, 'Try again', () => loadActivity(activeYear === 'auto' ? 'auto' : activeYear, true))
    } finally {
      setLoading(false)
    }
  }

  refreshBtn?.addEventListener('click', () => {
    if (isLoading) return
    loadActivity(activeYear === 'auto' ? 'auto' : activeYear, true)
  })

  loadActivity('auto', false)
}

initGithubWidget()

