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

  let activeYear = 'auto'
  let isLoading = false
  let pinnedLegendLevel = null
  let currentGridEl = null
  let currentPeriodText = 'the last 12 months'
  let currentDefaultReadout = ''
  let currentLevelCounts = [0, 0, 0, 0, 0]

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

    container.appendChild(monthsRow)
    container.appendChild(weekdays)
    container.appendChild(grid)
    calendarWrap.appendChild(container)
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
      link.href = isSafeGithubHref(repo.url) ? repo.url : 'https://github.com/ARJUNTHELAKKAD'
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
      link.href = isSafeGithubHref(commit.url) ? commit.url : 'https://github.com/ARJUNTHELAKKAD'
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

