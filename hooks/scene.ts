import type { Biome, Limits, Window } from '../types'

// The world is 320 by 180 pixels; every shape snaps to whole pixels.
const W = 320
const H = 180

type Pal = Record<string, string>

// Collects pixels by color and writes one path per color, which keeps the
// scene small enough to carry far more detail.
class Px {
  private readonly m = new Map<string, string>()

  r(x: number, y: number, w: number, h: number, c: string): this {
    if (w <= 0 || h <= 0) return this
    this.m.set(c, (this.m.get(c) ?? '') + `M${x} ${y}h${w}v${h}h${-w}z`)
    return this
  }

  spr(rows: readonly string[], pal: Pal, ox: number, oy: number, flip = false): this {
    rows.forEach((row0, y) => {
      const row = flip ? [...row0].reverse().join('') : row0
      let x = 0
      while (x < row.length) {
        const ch = row[x] ?? '.'
        const c = pal[ch]
        if (c === undefined) {
          x++
          continue
        }
        let w = 1
        while (row[x + w] === ch) w++
        this.r(ox + x, oy + y, w, 1, c)
        x += w
      }
    })
    return this
  }

  toString(): string {
    let out = ''
    for (const [c, d] of this.m) {
      const [color, op] = c.split('/')
      out += `<path fill="${color}"${op !== undefined ? ` fill-opacity="${op}"` : ''} d="${d}"/>`
    }
    return out
  }
}

const px = () => new Px()

// Deterministic randomness so the scene is the same on every redraw.
function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const g = (cls: string, inner: string, style = '') =>
  `<g class="${cls}"${style ? ` style="${style}"` : ''}>${inner}</g>`
const at = (x: number, y: number, inner: string, scale = 1) =>
  `<g transform="translate(${x} ${y})${scale !== 1 ? ` scale(${scale})` : ''}">${inner}</g>`
const delay = (r: () => number, span: number, dur?: [number, number]) =>
  `animation-delay:-${(r() * span).toFixed(2)}s` +
  (dur ? `;animation-duration:${(dur[0] + r() * (dur[1] - dur[0])).toFixed(2)}s` : '')

// A sky of soft bands, each seam dithered so the steps read as pixel art.
function sky(colors: readonly string[], bottom: number): string {
  const p = px()
  const h = Math.ceil(bottom / colors.length)
  colors.forEach((c, i) => p.r(0, i * h, W, h + 1, c))
  colors.forEach((c, i) => {
    if (i === 0) return
    const y = i * h
    for (let x = 0; x < W; x += 2) {
      p.r(x + ((x / 2) % 2), y - 1, 1, 1, c)
      p.r(x + 1 - ((x / 2) % 2), y + 1, 1, 1, colors[i - 1] ?? c)
    }
  })
  return p.toString()
}

function stars(seed: number, count: number, maxY: number, colors: readonly string[]): string {
  const r = rng(seed)
  const still = px()
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * W)
    const y = Math.floor(r() * maxY)
    const c = colors[Math.floor(r() * colors.length)] ?? '#ffffff'
    const kind = r()
    if (kind > 0.93) {
      const s = px().r(x, y - 1, 1, 3, c).r(x - 1, y, 3, 1, c).r(x, y, 1, 1, '#ffffff')
      out += g('tw', s.toString(), delay(r, 6, [3, 7]))
    } else if (kind > 0.6) {
      out += g('tw', px().r(x, y, 1, 1, c).toString(), delay(r, 6, [3, 7]))
    } else {
      still.r(x, y, 1, 1, c + '/0.55')
    }
  }
  return still.toString() + out
}

function shootingStar(x: number, y: number, d: number): string {
  const p = px()
  for (let i = 0; i < 10; i++) p.r(x + i, y - Math.floor(i / 2), 1, 1, `#e8f0ff/${(1 - i / 10).toFixed(2)}`)
  return g('shoot', p.toString(), `animation-delay:-${d}s`)
}

// A ridge of mountains: stepped slopes, a lit face and optional snow caps.
function mountains(seed: number, base: number, peaks: number, height: number, c: string, lit: string, snow?: string): string {
  const r = rng(seed)
  const p = px()
  const span = W / peaks
  for (let i = -1; i <= peaks; i++) {
    const cx = Math.floor(i * span + span / 2 + (r() - 0.5) * span * 0.5)
    const hh = Math.floor(height * (0.6 + r() * 0.4))
    const top = base - hh
    for (let y = top; y < base + 1; y++) {
      const half = Math.floor(((y - top) / hh) * span * 0.75) + 1
      p.r(cx - half, y, half * 2, 1, c)
      p.r(cx - half, y, Math.max(1, Math.floor(half * 0.55)), 1, lit)
      if (snow !== undefined && y - top < hh * 0.2) {
        p.r(cx - half, y, half * 2, 1, snow)
      } else if (snow !== undefined && y - top < hh * 0.28) {
        for (let sx = cx - half; sx < cx + half; sx += 3) p.r(sx, y, 1, 1, snow)
      }
    }
  }
  p.r(0, base, W, H - base, c)
  return p.toString()
}

const PINE = [
  '....o....',
  '...oLo...',
  '...oLd...',
  '..oLLdo..',
  '..oLddo..',
  '...oLd...',
  '..oLLddo.',
  '.oLLdddo.',
  '..oLLdd..',
  '.oLLLddo.',
  'oLLLddddo',
  '.oootooo.',
  '....t....',
  '....t....',
]

function forest(seed: number, base: number, count: number, pal: Pal): string {
  const r = rng(seed)
  const p = px()
  const items: [number, number, boolean][] = []
  for (let i = 0; i < count; i++) items.push([Math.floor(r() * W), Math.floor(r() * 4), r() > 0.5])
  items.sort((a, b) => a[1] - b[1])
  for (const [x, dy, flip] of items) p.spr(PINE, pal, x, base - 14 + dy, flip)
  return p.toString()
}

const CLOUD = ['....oooo.......', '..ooccccoo.ooo.', '.occcccccoocccoo', 'occcccccccccccco', 'oddddddddddddddo', '.oooooooooooooo.']

function clouds(seed: number, count: number, maxY: number, c: string, d: string): string {
  const r = rng(seed)
  let out = ''
  for (let i = 0; i < count; i++) {
    const p = px().spr(CLOUD, { o: d, c, d }, Math.floor(r() * W) - 20, Math.floor(10 + r() * maxY))
    out += g('cloud', p.toString(), delay(r, 80, [70, 110]))
  }
  return out
}

const halo = (cx: number, cy: number, r: number, id: string, cls = 'glow') =>
  `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`

function moon(x: number, y: number, blood: boolean, glow = 'g-moon'): string {
  const m = blood ? '#d0505e' : '#efe9cf'
  const s = blood ? '#9a3442' : '#c9c2a3'
  const h = blood ? '#f08a92' : '#fffbea'
  const p = px().spr(
    [
      '....mmmmm....',
      '..mmmhhmmmm..',
      '.mmhhmmmssmm.',
      '.mhhmmmmssmm.',
      'mmhmmmmmmmmsm',
      'mmmmsmmmmmmsm',
      'mmmssmmmmmmmm',
      'mmmmmmmmsmmmm',
      'mmmmmmmmssmmm',
      '.mmmmmmmmmmm.',
      '.mmmsmmmmmmm.',
      '..mmmmmmmmm..',
      '....mmmmm....',
    ],
    { m, s, h },
    x,
    y,
  )
  return halo(x + 6, y + 6, 34, blood ? 'g-red' : glow) + p.toString()
}

// The wanderer: a hooded traveler with a scarf, a cape and a lantern.
const HERO = [
  '......oooo......',
  '....ooHHHHoo....',
  '...oHHHhhhhhoo..',
  '..oHHhhhhhhhhdo.',
  '..oHhhhhhhhhhdo.',
  '..ohhooooooohdo.',
  '..ohofffffffodo.',
  '..ohofefffefodo.',
  '..odoffffffFodo.',
  '...odoFFFFFoodo.',
  '..oMoSSssssSSo..',
  '.oMMSsssssssSSo.',
  '.oMMocccCcccoSSo',
  'oMMMcccccCcccooo',
  'oMMMcbbbBbbbcffo',
  'oMMMocccCccccffo',
  'oMMMoccccCcccoo.',
  '.oMMoCccooCcCo..',
  '.oMMollloolllo..',
  '..ooolllo.ollo..',
  '....okkko.okkko.',
  '....ooooo.ooooo.',
]
const HERO_PAL: Pal = {
  o: '#0a0b13', H: '#7d93d0', h: '#4d62a0', d: '#33426f',
  f: '#f2cda6', F: '#c99a74', e: '#141522',
  S: '#a83a48', s: '#d85a66',
  c: '#3f5390', C: '#2b3966', b: '#7a5530', B: '#f3d58a',
  M: '#6b2a3a', l: '#272d4a', k: '#6a4530',
}
const LANTERN = ['..o..', '.ooo.', 'oYyYo', 'oyWyo', 'oYyYo', '.ooo.']
const LANTERN_PAL: Pal = { o: '#0a0b13', Y: '#b07a30', y: '#f5d26b', W: '#fff6cf' }

// The companion: a small fox-like spirit with a flame for a tail.
const SPIRIT = [
  '.o.....o.....',
  'oto...oto....',
  'oTtoooTto..q.',
  'oTTtttttto.qQ',
  'oTkTttkTto.qQ',
  'otwttttwto.oq',
  '.otttttto.otq',
  '..oTttTo.otto',
  '...otoot.oo..',
  '....o..o.....',
]
const SPIRIT_PAL: Pal = {
  o: '#0a0b13', t: '#6fd1c1', T: '#a6f0e4', k: '#0a0b13', w: '#ef9fb0', q: '#7fe6ff', Q: '#e3fbff',
}

// Feet land on y; the sprites draw at twice their pixel size.
function hero(x: number, y: number, walking: boolean, lantern = true): string {
  const body = px().spr(HERO, HERO_PAL, 0, 0).toString()
  const lamp = lantern
    ? halo(16, 19, 16, 'g-lamp', 'lamp') + px().spr(LANTERN, LANTERN_PAL, 14, 16).toString()
    : ''
  const spirit = px().spr(SPIRIT, SPIRIT_PAL, 0, 0).toString()
  return (
    `<ellipse cx="${x + 16}" cy="${y}" rx="18" ry="2.5" fill="#000" opacity="0.45"/>` +
    at(
      x,
      y - 44,
      g(walking ? 'walk' : 'bob', body + lamp) + at(19, 4, g('float', halo(12, 4, 8, 'g-spirit') + spirit)),
      2,
    )
  )
}

function fireflies(seed: number, count: number, color: string, top: number, bottom: number): string {
  const r = rng(seed)
  let out = ''
  for (let i = 0; i < count; i++) {
    const x = Math.floor(r() * W)
    const y = Math.floor(top + r() * (bottom - top))
    const p = px().r(x, y, 1, 1, color).r(x - 1, y, 1, 1, color + '/0.3').r(x + 1, y, 1, 1, color + '/0.3')
    out += g('ff', p.toString(), delay(r, 8, [6, 11]))
  }
  return out
}

const TUFT = ['.g...g.', '.gG.gG.', 'gGg.gGg', 'gGgGgGg']
const FLOWER = ['.p.', 'pyp', '.p.', '.s.', 'ss.']

function meadow(seed: number, top: number, pal: { base: string; dark: string; g: string; G: string }): string {
  const r = rng(seed)
  const p = px().r(0, top, W, H - top, pal.base)
  for (let y = top + 2; y < H; y += 3) {
    for (let x = (y * 7) % 5; x < W; x += 5 + Math.floor(r() * 6)) p.r(x, y, 2, 1, pal.dark)
  }
  const buckets = [px(), px(), px()]
  let i = 0
  for (let x = 0; x < W; x += 5 + Math.floor(r() * 9)) {
    const yy = top + 2 + Math.floor(r() * (H - top - 6))
    buckets[i++ % 3]?.spr(TUFT, { g: pal.g, G: pal.G }, x, yy)
  }
  const sway = buckets.map((b, k) => g('sway', b.toString(), `animation-delay:-${k * 1.1}s`)).join('')
  const fl = px()
  const colors = ['#e86a8a', '#e0c35e', '#a98bf0', '#dfe6f5']
  for (let i = 0; i < 22; i++) {
    fl.spr(FLOWER, { p: colors[i % colors.length] ?? '#ffffff', y: '#f5d26b', s: pal.G }, Math.floor(r() * W), top + 4 + Math.floor(r() * (H - top - 8)))
  }
  return p.toString() + fl.toString() + sway
}

function lake(top: number, h: number, moonX: number, water: string, light: string): string {
  const p = px().r(0, top, W, h, water)
  for (let y = top + 1; y < top + h; y += 2) p.r(0, y, W, 1, light + '/0.12')
  let shimmer = ''
  const r = rng(5)
  for (let i = 0; i < Math.floor(h / 2); i++) {
    const w = 10 - i
    shimmer += g('shim', px().r(moonX + 6 - Math.floor(w / 2) + Math.floor((r() - 0.5) * 3), top + 1 + i * 2, w, 1, '#efe9cf/0.5').toString(), delay(r, 3))
  }
  return p.toString() + shimmer
}

const CASTLE = [
  '.......t.............',
  '......ttt............',
  '.t.t.ttttt.t.t...t.t.',
  '.ttt.ttwtt.ttt...ttt.',
  '.ttt.ttttt.ttt.t.ttt.',
  '.twt.ttttt.twttttttt.',
  '.ttttttwtttttttttwtt.',
  'ttttttttttttttttttttt',
  'tttttttwwwttttttttttt',
  'tttttttwwwttttttttttt',
]

const FIRE_PAL: Pal = { y: '#f5d26b', o: '#e8832e', r: '#c2401f', W: '#fff6cf' }

// Props near the hero draw at the hero's scale, twice their pixel size.
const big = (rows: readonly string[], pal: Pal, x: number, y: number) =>
  at(x, y, px().spr(rows, pal, 0, 0).toString(), 2)

function campfire(cx: number, cy: number): string {
  const r = rng(3)
  const x = 0
  const y = 0
  let smoke = ''
  for (let i = 0; i < 5; i++) smoke += g('smoke', px().r(x + 4, y - 2, 1, 1, '#8a8fa8/0.35').toString(), delay(r, 6))
  return `<g transform="translate(${cx} ${cy}) scale(2)">` + (
    halo(x + 5, y, 26, 'g-fire') +
    smoke +
    g('flameA', px().spr(['....y....', '...yyo...', '..yWyoy..', '.oyWWyoo.', '.oyyyyro.', 'oorrrrroo'], FIRE_PAL, x + 1, y - 2).toString()) +
    g('flameB', px().spr(['...y.....', '..oyy..y.', '..yWyyo..', '.oyWWyoo.', '.oryyyro.', 'oorrrrroo'], FIRE_PAL, x + 1, y - 2).toString()) +
    px().spr(['.lLLlLLl..', 'lLlllLLLl.', '.sss.sss..'], { l: '#5a3a28', L: '#7a5236', s: '#4a4a56' }, x, y + 4).toString()
  ) + '</g>'
}

const TENT = [
  '.......o.......',
  '......oTo......',
  '.....oTTto.....',
  '....oTTTtto....',
  '...oTTToottto..',
  '..oTTTo..otto..',
  '.oTTTTo..ottto.',
  'oTTTTTo..otttto',
  'ooooooooooooooo',
]

function camp(blood: boolean, walking: boolean): string {
  let s = sky(['#070912', '#0a0e1c', '#0d1326', '#111a31', '#16213c', '#1c2947', '#223150'], 112)
  s += stars(7, 120, 90, ['#c9d2f0', '#e8e3c8', '#a6c8ff'])
  s += shootingStar(180, 26, 0) + shootingStar(90, 40, 9)
  s += moon(238, 20, blood)
  s += clouds(31, 4, 50, '#1b2440', '#141b31')
  s += mountains(11, 100, 5, 38, '#141c32', '#1b2642', '#4a5878')
  s += px().spr(CASTLE, { t: '#10172a', w: '#e0b04e' }, 196, 86).toString()
  s += mountains(19, 112, 8, 16, '#111b26', '#16232f')
  s += forest(23, 120, 22, { o: '#0a1118', L: '#1b3a33', d: '#122a26', t: '#2a1d18' })
  s += lake(120, 12, 238, '#0f1a2c', '#5c79a8')
  s += meadow(5, 132, { base: '#14281f', dark: '#10211a', g: '#24493a', G: '#3a6e55' })
  s += fireflies(3, 22, '#d9f27a', 96, 170)
  if (!walking) {
    s += big(TENT, { o: '#0a0b13', T: '#8a5a3c', t: '#5e3b27' }, 150, 146)
    s += campfire(116, 156)
  } else {
    s += big(['oooooooo.', 'oSSSSSSSo', 'oSssSSsSo', 'oooooooo.', '...os....', '...os....', '...os....', '..ooso...'], { o: '#0a0b13', S: '#9a7448', s: '#5e3b27' }, 140, 142)
  }
  s += hero(70, 164, walking)
  return s
}

const BRICK_PAL = ['#191723', '#1c1a27', '#17151f', '#1e1b2a']

function torch(x: number, y: number, r: () => number): string {
  return (
    halo(x + 2, y - 2, 30, 'g-fire') +
    g('flameA', px().spr(['..y..', '.yoy.', '.yWo.', 'oyWyo', '.ror.'], FIRE_PAL, x, y - 6).toString(), delay(r, 1)) +
    g('flameB', px().spr(['.y...', '.oy..', '.yWo.', 'oyWyo', '.ror.'], FIRE_PAL, x, y - 6).toString(), delay(r, 1)) +
    px().spr(['ooooo', '.omo.', '.omo.', '..o..'], { o: '#3a3a46', m: '#5a3a28' }, x, y).toString()
  )
}

function dungeon(blood: boolean): string {
  const r = rng(41)
  const p = px().r(0, 0, W, H, '#0e0d14')
  for (let row = 0; row < 15; row++) {
    const off = row % 2 === 0 ? 0 : 8
    for (let x = -off; x < W; x += 16) {
      const c = BRICK_PAL[Math.floor(r() * BRICK_PAL.length)] ?? '#191723'
      p.r(x + 1, row * 9 + 1, 15, 8, c)
      p.r(x + 1, row * 9 + 1, 15, 1, '#25222f')
      if (r() > 0.82) p.r(x + 2 + Math.floor(r() * 10), row * 9 + 8, 4, 1, '#1f3a2c')
    }
  }
  for (const x of [32, 112, 208, 288]) {
    p.r(x, 0, 14, 136, '#15131c').r(x, 0, 3, 136, '#221f2d').r(x + 11, 0, 3, 136, '#0d0c12')
    p.r(x - 2, 128, 18, 8, '#1d1a26').r(x - 2, 0, 18, 6, '#1d1a26')
  }
  p.r(0, 136, W, 44, '#0b0a10')
  for (let y = 136; y < H; y += 6) {
    for (let x = (y / 6) % 2 === 0 ? 0 : 10; x < W; x += 20) p.r(x + 1, y + 1, 19, 5, '#121019').r(x + 1, y + 1, 19, 1, '#1a1724')
  }
  for (const x of [66, 246]) {
    p.spr(
      ['oooooooooo', 'obbbbbbbbo', 'obbbGGbbbo', 'obbGGGGbbo', 'obbbGGbbbo', 'obbbbbbbbo', 'obbbbbbbbo', 'obbbbbbbbo', '.obbbbbbo.', '..obbbbo..', '...obbo...', '....oo....'],
      { o: '#0a0b13', b: '#5a2233', G: '#c9a25a' },
      x,
      30,
    )
  }
  p.spr(['....oooooo....', '..oo......oo..', '.o..........o.', 'o............o'], { o: '#2b2838' }, 153, 82)
  p.r(154, 86, 12, 50, '#06060a')
  p.spr(['wwwwww', 'w.w.w.', 'ww.w..', 'w.w...', 'ww....', 'w.....'], { w: '#4a4858/0.7' }, 0, 0)
  p.spr(['wwwwww', '.w.w.w', '..w.ww', '...w.w', '....ww', '.....w'], { w: '#4a4858/0.7' }, 314, 0)

  let s = p.toString()
  s += halo(160, 110, 30, 'g-spirit')
  s += halo(208, 150, 22, 'g-lamp')
  s += big(
    ['.oooooooooo.', 'oBbbbGGbbbBo', 'oBbbbGGbbbBo', 'oooooGGooooo', 'oBbbbbbbbbBo', 'oBbbbbbbbbBo', 'oooooooooooo'],
    { o: '#0a0b13', B: '#c9a25a', b: '#7a4a2a', G: '#f3d58a' },
    196,
    146,
  )
  s += big(['.ooo.', 'owoww', 'wwwww', '.w.w.'], { o: '#0a0b13', w: '#b9b4a6' }, 252, 152)
  s += big(['w...w', '.w.w.', '..w..', '.w.w.', 'w...w'], { w: '#8f8a7e' }, 266, 150)
  s += g('glint', px().r(203, 147, 1, 1, '#ffffff').r(202, 148, 3, 1, '#fff6cf').toString())
  for (const [x, y] of [[50, 70], [130, 62], [182, 62], [270, 70]] as const) s += torch(x, y, r)
  for (const [x, d] of [[98, 0], [222, 2.4], [302, 1.1], [150, 3.3]] as const) {
    s += g('drip', px().r(x, 0, 1, 2, '#6f8fb8').toString(), `animation-delay:-${d}s`)
  }
  s += fireflies(9, 12, '#8fb3d9', 20, 130)
  if (blood) s += `<rect width="${W}" height="${H}" fill="#3a0a10" opacity="0.18"/>`
  s += hero(70, 166, false)
  return s
}

function forge(): string {
  const r = rng(51)
  let s = sky(['#0b0707', '#100a09', '#150c0a', '#1b0f0b', '#22120c', '#2b160d', '#35190e'], 150)
  const p = px()
  for (let x = 0; x < W; x += 6 + Math.floor(r() * 10)) {
    const len = 6 + Math.floor(r() * 22)
    for (let i = 0; i < len; i++) {
      const w = Math.max(1, Math.floor((len - i) / 3))
      p.r(x - Math.floor(w / 2), i, w, 1, '#1d120e')
    }
  }
  p.r(0, 0, W, 6, '#1d120e')
  s += p.toString()
  s += mountains(57, 128, 7, 40, '#170e0b', '#22140e')
  s += halo(34, 126, 30, 'g-violet') + halo(284, 122, 30, 'g-spirit') + halo(250, 130, 24, 'g-violet')
  for (const [x, y, c, l] of [[24, 116, '#7a5cc9', '#b79bff'], [274, 112, '#3fa8b8', '#9ff0ff'], [240, 124, '#7a5cc9', '#b79bff']] as const) {
    s += big(['..l.....', '.lc.....', '.lcc....', 'lccc..l.', 'lcccllc.', '.lcclcc.', '.lcclcc.'], { l, c }, x, y)
  }
  const gr = px().r(0, 140, W, 40, '#1a0f0b')
  for (let x = 0; x < W; x += 7) gr.r(x, 140, 4, 1, '#2a1810')
  s += gr.toString()
  s += g('pulse', px().r(0, 160, W, 8, '#b8461a').r(0, 161, W, 2, '#f08a35').r(0, 165, W, 1, '#f5d26b/0.5').toString())
  s += halo(160, 164, 120, 'g-fire')
  for (let i = 0; i < 7; i++) s += g('bubble', px().r(Math.floor(r() * W), 160, 2, 1, '#f5d26b').toString(), delay(r, 4, [3, 5]))
  s += halo(196, 132, 34, 'g-fire')
  s += big(
    ['....oooo....', '....oSSo....', '..oooSSooo..', '.oSsSSSSsSo.', 'oSsSooooSsSo', 'oSso....osSo', 'oSso....osSo', 'oSsSooooSsSo', 'oSsSSSSSSsSo', 'oooooooooooo'],
    { o: '#0a0b13', S: '#3a3440', s: '#4d4655' },
    184,
    120,
  )
  s += g('pulse', px().r(194, 130, 8, 8, '#f08a35').r(196, 132, 4, 5, '#f5d26b').toString())
  s += halo(144, 146, 26, 'g-fire')
  s += big(['.ooooooooooo.', 'oAAAAAAAAAAAo', '.oaaaaaaaaao.', '....oaaao....', '...oaaaaao...', '..ooooooooo..'], { o: '#0a0b13', A: '#7a8296', a: '#3b3f4a' }, 130, 144)
  s += big(['.oo..', 'oHHo.', 'oHHoo', '.oo.w', '....w', '....w'], { o: '#0a0b13', H: '#6a7184', w: '#6a4530' }, 150, 132)
  for (let i = 0; i < 14; i++) {
    s += g('spark', px().r(142 + Math.floor(r() * 8), 143, 1, 1, r() > 0.5 ? '#f5d26b' : '#e8832e').toString(), delay(r, 3, [2, 4]))
  }
  s += fireflies(13, 26, '#e8832e', 40, 150)
  s += hero(70, 156, false, false)
  return s
}

function city(): string {
  const r = rng(91)
  let s = sky(['#08080e', '#0c0b16', '#100f1e', '#161327', '#1d1731', '#261a3b', '#311d43'], 150)
  s += stars(19, 30, 50, ['#8a86a8'])
  s += moon(240, 14, false, 'g-moonsoft')
  const far = px()
  for (let x = 0; x < W; ) {
    const w = 10 + Math.floor(r() * 16)
    const h = 40 + Math.floor(r() * 50)
    far.r(x, 150 - h, w, h, '#14111f')
    if (r() > 0.6) far.r(x + Math.floor(w / 2), 150 - h - 8, 1, 8, '#14111f')
    x += w + 1
  }
  s += far.toString()
  const near = px()
  let blinks = ''
  let x = 0
  while (x < W) {
    const w = 20 + Math.floor(r() * 26)
    const h = 30 + Math.floor(r() * 50)
    const top = 150 - h
    near.r(x, top, w, h, '#0e0c16').r(x, top, w, 1, '#221d33').r(x, top, 1, h, '#18142a')
    for (let wy = top + 4; wy < 146; wy += 5) {
      for (let wx = x + 3; wx < x + w - 3; wx += 4) {
        const v = r()
        if (v > 0.72) near.r(wx, wy, 2, 2, v > 0.94 ? '#7fd8e8/0.6' : '#e0b04e/0.55')
        else near.r(wx, wy, 2, 2, '#16132a')
      }
    }
    const roof = r()
    if (roof > 0.65) near.spr(['.ooo.', 'ottto', 'ottto', 'o.o.o', 'o.o.o'], { o: '#0e0c16', t: '#1a1628' }, x + 4, top - 5)
    else if (roof > 0.35) {
      near.r(x + Math.floor(w / 2), top - 10, 1, 10, '#1a1628')
      blinks += g('beacon', px().r(x + Math.floor(w / 2), top - 11, 1, 1, '#ff4a5a').toString(), delay(r, 3))
    }
    x += w + 2
  }
  s += near.toString() + blinks
  for (const px0 of [110, 276]) {
    s += px()
      .spr(
        ['..ll....ll..', '.lLLl..lLLl.', 'lL..lLLl..Ll', '.....tt.....', '....t.......', '....t.......', '....t.......', '.....t......', '.....t......', '.....t......', '.....t......', '.....t......', '.....t......', '.....t......'],
        { l: '#0f2a24', L: '#174038', t: '#1a1420' },
        px0,
        136,
      )
      .toString()
  }
  s += halo(222, 92, 34, 'g-neon') + g('neon', `<rect x="208" y="86" width="30" height="10" fill="#1a0f22"/><rect x="208" y="86" width="30" height="10" fill="none" stroke="#e86aa8" stroke-width="0.6"/><text x="211" y="94" font-family="monospace" font-size="6.5" fill="#ff8ac0">MOTEL</text>`)
  s += halo(62, 104, 26, 'g-cyan') + g('neon2', `<rect x="50" y="98" width="26" height="9" fill="#0d1a22"/><text x="52" y="105" font-family="monospace" font-size="6" fill="#7fe6ff">24/7</text>`)
  const st = px().r(0, 150, W, 30, '#0b0a11').r(0, 150, W, 2, '#221d30')
  for (let i = 0; i < W; i += 22) st.r(i, 166, 12, 1, '#3a3346')
  st.r(208, 153, 30, 1, '#e86aa8/0.25').r(212, 156, 22, 1, '#e86aa8/0.18').r(52, 154, 22, 1, '#7fe6ff/0.2')
  s += st.toString()
  for (const lx of [36, 180, 300]) {
    s += px().spr(['oooo.', '...o.', '...o.'], { o: '#2a2538' }, lx - 3, 116).r(lx, 119, 1, 31, '#2a2538').r(lx - 4, 117, 3, 1, '#f5d26b').toString()
    s += `<path d="M${lx - 5} 118 L${lx - 14} 150 L${lx + 6} 150 Z" fill="url(#g-cone)"/>`
    s += px().r(lx - 10, 152, 14, 1, '#f5d26b/0.18').toString()
  }
  s += g(
    'car',
    px()
      .spr(
        ['.....ooooooo......', '....oBwwBwwwBo.....', '..ooBBBBBBBBBBoooo.', '.oBBBBBBBBBBBBBBBRo', 'YoBBBBBBBBBBBBBBBRo', '.ooookkoooooookkoo.', '.....kk......kk....'],
        { o: '#0a0b13', B: '#2e3655', w: '#5c7fa8', R: '#ff4a5a', Y: '#fff6cf', k: '#08080c' },
        -30,
        151,
      )
      .toString() + `<path d="M-30 155 L-70 152 L-70 160 Z" fill="#fff6cf" opacity="0.08"/>`,
  )
  let rain = ''
  for (let i = 0; i < 40; i++) {
    rain += g('rain', px().r(Math.floor(r() * (W + 40)), -12, 1, 5, '#9fb4d8/0.22').toString(), delay(r, 1.6))
  }
  s += rain
  s += hero(70, 162, false)
  return s
}

function boss(): string {
  const r = rng(71)
  let s = sky(['#0b0406', '#110609', '#18080c', '#210a10', '#2c0d14', '#381019', '#45141d'], 132)
  s += stars(29, 40, 70, ['#a8707a'])
  s += moon(150, 14, true)
  s += clouds(37, 4, 40, '#2a0e14', '#1c090e')
  s += mountains(67, 116, 6, 30, '#18090d', '#220c11')
  const beast = px().spr(
    [
      '..h..................h..',
      '..hh................hh..',
      '...hh..............hh...',
      '...hhh....hhhh....hhh...',
      '....hhhhhhhhhhhhhhhh....',
      '...hhhhhhhhhhhhhhhhhh...',
      '..hhhhhhhhhhhhhhhhhhhh..',
      '..hhhh..hhhhhhhh..hhhh..',
      '.hhhhhhhhhhhhhhhhhhhhhh.',
      '.hhhhhhhhhmmmmhhhhhhhhh.',
      'hhhhhhhhhmmmmmmhhhhhhhhh',
      'hhhhhhhhhhhhhhhhhhhhhhhh',
    ],
    { h: '#12060a', m: '#2a0a10' },
    0,
    0,
  )
  s += halo(254, 104, 60, 'g-red')
  s += at(206, 72, g('breathe', beast.toString() + g('eyes', px().r(7, 7, 2, 1, '#ff5a5a').r(15, 7, 2, 1, '#ff5a5a').toString())), 4)
  const ru = px().r(0, 132, W, 48, '#130a0c').r(0, 132, W, 2, '#2a1014')
  ru.spr(['oo.oo', 'ooooo', 'ooooo', 'oo.oo', 'ooooo', 'ooooo', 'ooooo'], { o: '#1d0d11' }, 150, 120)
  ru.spr(['o.o', 'ooo', 'ooo', 'ooo'], { o: '#1d0d11' }, 170, 126)
  for (const tx of [24, 120, 300]) {
    ru.spr(['b...b..', '.b.b..b', '..bb.b.', '...bb..', '...b...', '...b...', '...b...', '...b...', '..bbb..'], { b: '#0f0608' }, tx, 123)
  }
  s += ru.toString()
  for (let i = 0; i < 26; i++) {
    s += g('ember', px().r(Math.floor(r() * W), 170 + Math.floor(r() * 10), 1, 1, r() > 0.5 ? '#e8832e' : '#c2414d').toString(), delay(r, 7, [6, 10]))
  }
  s += hero(70, 160, false)
  return s
}

const HEART = ['.oo.oo.', 'oRroRro', 'oRrrrro', 'orrrrro', '.orrro.', '..oro..', '...o...']

function heart(p: Px, x: number, y: number, fill: number): void {
  p.spr(HEART, { o: '#0a0b13', r: '#3a2833', R: '#4a3340' }, x, y)
  if (fill <= 0) return
  const cols = fill >= 1 ? 7 : 4
  p.spr(HEART.map(row => row.slice(0, cols)), { o: '#0a0b13', r: '#d8505e', R: '#ffb3ba' }, x, y)
}

function untilText(resetsAt: string | undefined, now: number): string {
  if (resetsAt === undefined) return ''
  const ms = Date.parse(resetsAt) - now
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h${String(m % 60).padStart(2, '0')}`
  const d = Math.floor(h / 24)
  return `${d}d ${h % 24}h`
}

// A small strip for the row above the prompt: hearts for the 5-hour window,
// a segmented stamina bar for the week, each with the time until it refills.
export const HUD_W = 124
export const HUD_H = 9

export function hudStrip(limits: Limits, now: number): string {
  const five = limits.five
  const left5 = five === null ? null : Math.max(0, 100 - five.pct)
  const hearts = px()
  for (let i = 0; i < 5; i++) {
    const part = left5 === null ? 0 : Math.max(0, Math.min(20, left5 - i * 20)) / 20
    heart(hearts, i * 8, 1, part >= 0.75 ? 1 : part >= 0.25 ? 0.5 : 0)
  }

  const week = limits.week
  const leftW = week === null ? null : Math.max(0, 100 - week.pct)
  const bx = 70
  const bar = px().r(bx, 1, 32, 7, '#0a0b13').r(bx + 1, 2, 30, 5, '#1e2335')
  if (leftW !== null) {
    const c = leftW > 50 ? '#6fd18c' : leftW > 20 ? '#e0b04e' : '#e05561'
    const hi = leftW > 50 ? '#b4f0c4' : leftW > 20 ? '#f5d892' : '#f59aa3'
    const w = Math.max(1, Math.round((leftW / 100) * 30))
    bar.r(bx + 1, 2, w, 5, c).r(bx + 1, 2, w, 1, hi).r(bx + 1, 6, w, 1, '#000000/0.25')
  }
  for (let i = 1; i < 5; i++) bar.r(bx + 1 + i * 6 - 1, 2, 1, 5, '#0a0b13/0.6')
  bar.spr(['..y', '.y.', 'yyy', '.y.', 'y..'], { y: '#e0c35e' }, bx - 5, 2)

  const txt = (x: number, t: string) =>
    `<text x="${x}" y="7" font-family="monospace" font-size="5.5" fill="#8f8da8">${t}</text>`
  const low = left5 !== null && left5 <= 20
  const style = '.beat{animation:beat 1.4s steps(2,end) infinite}@keyframes beat{0%,100%{opacity:1}50%{opacity:.55}}'
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HUD_W} ${HUD_H}" shape-rendering="crispEdges"><style>${style}</style>` +
    (low ? g('beat', hearts.toString()) : hearts.toString()) +
    txt(42, five === null ? '--' : untilText(five.resetsAt, now) || '--') +
    bar.toString() +
    txt(105, week === null ? '--' : untilText(week.resetsAt, now) || '--') +
    `</svg>`
  )
}

const STYLE = `
.tw{animation:tw 5s ease-in-out infinite;opacity:.6}
@keyframes tw{0%,100%{opacity:.25}50%{opacity:1}}
.shoot{animation:shoot 18s linear infinite;opacity:0}
@keyframes shoot{0%,92%{transform:translate(0,0);opacity:0}93%{opacity:1}97%{transform:translate(-40px,20px);opacity:0}100%{opacity:0}}
.cloud{animation:cloud 90s linear infinite alternate}
@keyframes cloud{0%{transform:translateX(-30px)}100%{transform:translateX(30px)}}
.bob{animation:bob 1.8s steps(2,end) infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-1px)}}
.walk{animation:walk 0.9s steps(2,end) infinite}
@keyframes walk{0%,100%{transform:translateY(0)}50%{transform:translateY(-1px)}}
.float{animation:float 3s ease-in-out infinite}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
.sway{animation:sway 3.2s steps(2,end) infinite}
@keyframes sway{0%,100%{transform:translateX(0)}50%{transform:translateX(1px)}}
.ff{animation:ff 8s ease-in-out infinite alternate;opacity:.5}
@keyframes ff{0%{transform:translate(0,0);opacity:.1}50%{opacity:.9}100%{transform:translate(8px,-6px);opacity:.2}}
.flameA{animation:fa 1.2s steps(1,end) infinite}
.flameB{animation:fb 1.2s steps(1,end) infinite;opacity:0}
@keyframes fa{0%{opacity:1}50%{opacity:0}}
@keyframes fb{0%{opacity:0}50%{opacity:1}}
.glow{animation:glow 4s ease-in-out infinite}
@keyframes glow{0%,100%{opacity:.75}50%{opacity:1}}
.lamp{animation:lamp 3s ease-in-out infinite}
@keyframes lamp{0%,100%{opacity:.7}50%{opacity:1}}
.smoke{animation:smoke 6s ease-out infinite;opacity:0}
@keyframes smoke{0%{transform:translate(0,0);opacity:0}15%{opacity:.6}100%{transform:translate(6px,-30px);opacity:0}}
.shim{animation:shim 3s ease-in-out infinite}
@keyframes shim{0%,100%{opacity:.3}50%{opacity:1}}
.drip{animation:drip 3.5s ease-in infinite;opacity:0}
@keyframes drip{0%{transform:translateY(0);opacity:0}10%{opacity:.7}90%{opacity:.7}100%{transform:translateY(134px);opacity:0}}
.glint{animation:glint 4s ease-in-out infinite}
@keyframes glint{0%,70%,100%{opacity:0}80%{opacity:1}}
.pulse{animation:pulse 5s ease-in-out infinite}
@keyframes pulse{0%,100%{opacity:.8}50%{opacity:1}}
.bubble{animation:bubble 4s ease-out infinite;opacity:0}
@keyframes bubble{0%{transform:translateY(0);opacity:0}20%{opacity:1}100%{transform:translateY(-6px);opacity:0}}
.spark{animation:spark 3s ease-out infinite;opacity:0}
@keyframes spark{0%{transform:translate(0,0);opacity:0}10%{opacity:1}100%{transform:translate(8px,-26px);opacity:0}}
.ember{animation:ember 8s linear infinite;opacity:0}
@keyframes ember{0%{transform:translate(0,0);opacity:0}15%{opacity:.8}100%{transform:translate(10px,-120px);opacity:0}}
.rain{animation:rain 1.6s linear infinite}
@keyframes rain{0%{transform:translate(0,0)}100%{transform:translate(-14px,200px)}}
.car{animation:car 16s linear infinite}
@keyframes car{0%{transform:translateX(0)}100%{transform:translateX(400px)}}
.beacon{animation:beacon 3s ease-in-out infinite}
@keyframes beacon{0%,100%{opacity:.2}50%{opacity:1}}
.neon{animation:neon 6s ease-in-out infinite}
@keyframes neon{0%,100%{opacity:1}50%{opacity:.7}}
.neon2{animation:neon 8s ease-in-out infinite}
.breathe{animation:breathe 7s ease-in-out infinite}
@keyframes breathe{0%,100%{transform:translateY(0)}50%{transform:translateY(-1px)}}
.eyes{animation:eyes 5s ease-in-out infinite}
@keyframes eyes{0%,100%{opacity:.5}50%{opacity:1}}
.beat{animation:beat 2s ease-in-out infinite}
@keyframes beat{0%,100%{opacity:1}50%{opacity:.45}}
`

export const BIOME_ALT: Record<Biome, string> = {
  camp: 'A pixel-art traveler resting by a campfire beside a lake under the moon',
  overworld: 'A pixel-art traveler walking through a moonlit meadow',
  dungeon: 'A pixel-art traveler exploring a torch-lit stone dungeon',
  forge: 'A pixel-art traveler at an anvil in a crystal cave above a lava river',
  city: 'A pixel-art traveler on a rainy neon city street at night',
  boss: 'A pixel-art traveler facing a horned shadow under a blood moon',
}

export function buildScene(biome: Biome, limits: Limits, now: number): string {
  const high = (w: Window | null) => w !== null && w.pct >= 85
  const blood = high(limits.five) || high(limits.week)
  let body: string
  switch (biome) {
    case 'overworld': body = camp(blood, true); break
    case 'dungeon': body = dungeon(blood); break
    case 'forge': body = forge(); break
    case 'city': body = city(); break
    case 'boss': body = boss(); break
    default: body = camp(blood, false)
  }
  const grad = (id: string, c: string, o: number) =>
    `<radialGradient id="${id}"><stop offset="0%" stop-color="${c}" stop-opacity="${o}"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient>`
  const defs =
    grad('g-fire', '#e8832e', 0.32) +
    grad('g-lamp', '#f5d26b', 0.4) +
    grad('g-moon', '#e8e3c8', 0.22) +
    grad('g-moonsoft', '#e8e3c8', 0.12) +
    grad('g-red', '#c2414d', 0.32) +
    grad('g-neon', '#e86aa8', 0.32) +
    grad('g-cyan', '#7fe6ff', 0.25) +
    grad('g-spirit', '#7fe6ff', 0.3) +
    grad('g-violet', '#b79bff', 0.3) +
    `<linearGradient id="g-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5d26b" stop-opacity="0.22"/><stop offset="100%" stop-color="#f5d26b" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="vg" cx="50%" cy="45%" r="75%"><stop offset="60%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="0.5"/></radialGradient>`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">` +
    `<defs>${defs}</defs><style>${STYLE}</style>` +
    body +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#vg)"/>` +
    `</svg>`
  )
}
