import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionRateLimit, ThemeSetArgs, ThemeStyleColor } from 'claude-code'

import type { Biome, Limits } from '../types'
import { makeColors } from './make-colors.js'
import { BIOME_ALT, HUD_H, HUD_W, buildScene, hudStrip } from './scene'

const SCENE = 'pixel-quest'

const biome = atom({ plugin: 'pixel-quest', key: 'biome' } as const, 'camp' as Biome)
const limits = atom({ plugin: 'pixel-quest', key: 'limits' } as const, { five: null, week: null } as Limits)

// Deep night blues, tinted grays, game-like roles.
const { theme, problems } = makeColors({
  label: 'Pixel Quest',
  only: 'dark',
  roles: { accent: '#5fd3a6', danger: '#e05561', success: '#7bc96f', warning: '#e0a84e', pro: '#a98bf0' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0d0f17',
        'surface-1': '#131622',
        'surface-2': '#181c2b',
        'surface-3': '#1d2233',
        'text-primary': '#e9e7f2',
        'text-secondary': '#bdbbcf',
        'text-muted': '#9593ab',
      },
    },
  },
})

// An RPG dialog box drawn at twice its pixel size: a dark outline, a colored
// rim, the panel, a lit top edge, and one mark in a corner (the corners never
// stretch, so the mark stays crisp).
const OUTLINE = 'M3 0H21V1H22V2H23V3H24V21H23V22H22V23H21V24H3V23H2V22H1V21H0V3H1V2H2V1H3Z'
const RIM = 'M3 1H21V2H22V3H23V21H22V22H21V23H3V22H2V21H1V3H2V2H3Z'
const PANEL = 'M4 2H20V3H21V4H22V20H21V21H20V22H4V21H3V20H2V4H3V3H4Z'
const LIT = 'M4 3H20V4H21V5H3V4H4Z'
const GEM = 'M5 5H6V6H7V7H6V8H5V7H4V6H5Z'
const ARROW = 'M16 16H21V17H20V18H19V19H18V18H17V17H16Z'

const dialog = (rim: ThemeStyleColor, panel: ThemeStyleColor, lit: ThemeStyleColor, mark: { d: string; color: ThemeStyleColor }) => ({
  viewBox: 24,
  size: [48, 48] as const,
  slice: 8,
  paths: [
    { d: OUTLINE, color: '#05060b' as ThemeStyleColor },
    { d: RIM, color: rim },
    { d: PANEL, color: panel },
    { d: LIT, color: lit },
    mark,
  ],
})

const BASE: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: SCENE, glass: { blur: 10, tint: '#0d0f17', opacity: 0.5 } },
}

const LOOK: ThemeSetArgs = {
  ...BASE,
  style: {
    Heading: { fontFamily: ['mono'], fontWeight: 'bold', color: '#9fe3c4', letterSpacing: 0.5 },
    // You are the hero: a teal rim and a gem.
    UserMessage: {
      backgroundColor: '#122029',
      color: '#eef6f2',
      paddingX: 22,
      paddingY: 16,
      shadow: { x: 4, y: 4, blur: 0, color: '#05060b' },
      fill: { vector: dialog('#3fae8c', '#122029', '#1b3039', { d: GEM, color: '#9fe3c4' }) },
    },
    // Claude speaks in the classic text box, with the blinking-arrow mark.
    AssistantMessage: {
      backgroundColor: '#10131e',
      paddingX: 22,
      paddingY: 16,
      shadow: { x: 4, y: 4, blur: 0, color: '#05060b' },
      fill: { vector: dialog('#4a5784', '#10131e', '#191e2e', { d: ARROW, color: '#e0c35e' }) },
    },
    ToolUse: { fontFamily: ['code'], color: '#bdbbcf', backgroundColor: '#131622', radius: 0, paddingX: 8 },
  },
  sound: {
    cues: {
      done: { layers: [{ wave: 'square', notes: ['E5', 'B5'], step: 0.09, gain: 0.08 }] },
      error: { layers: [{ wave: 'square', notes: ['C4', 'G3'], step: 0.12, gain: 0.07 }] },
      ask: { layers: [{ wave: 'triangle', notes: ['A5'], gain: 0.08 }] },
    },
  },
}

function toLimits(rl: readonly SessionRateLimit[]): Limits {
  const pick = (kind: string) => {
    const w = rl.find(r => r.kind === kind)
    return w === undefined ? null : { pct: w.percentUsed, ...(w.resetsAt !== undefined ? { resetsAt: w.resetsAt } : {}) }
  }
  return { five: pick('five_hour'), week: pick('seven_day') }
}

function biomeFor(tool: string): Biome | undefined {
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob' || tool === 'LS') return 'dungeon'
  if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit' || tool === 'NotebookEdit' || tool === 'Bash') return 'forge'
  if (tool === 'WebSearch' || tool === 'WebFetch' || /browser|chrome|fetch/i.test(tool)) return 'city'
  if (tool === 'Agent' || tool === 'Task') return 'overworld'
  return undefined
}

// Waiting lines, by scene. Tool steps keep the app's own words.
const LINES: Record<Biome, readonly string[]> = {
  camp: ['Consultando el mapa', 'Leyendo las estrellas', 'Trazando la ruta', 'Afilando la espada'],
  overworld: ['Consultando el mapa', 'Trazando la ruta', 'Hablando con el espíritu', 'Cruzando el valle'],
  dungeon: ['Explorando la mazmorra', 'Buscando cofres', 'Descifrando runas', 'Siguiendo la antorcha'],
  forge: ['Forjando', 'Templando el acero', 'Avivando la fragua', 'Puliendo la hoja'],
  city: ['Recorriendo la ciudad', 'Preguntando en el motel', 'Siguiendo una pista'],
  boss: ['Recuperando el aliento', 'Preparando el contraataque', 'Buscando el punto débil'],
}

const pick = <T,>(list: readonly T[], seed: number): T => list[Math.abs(seed) % list.length] as T

const WINS = ['¡Misión cumplida!', '¡Objetivo logrado!', '¡Nivel superado!', '¡Tesoro encontrado!']

async function go($: EngineInterface, next: Biome): Promise<void> {
  if ((await read($, biome)) !== next) await update($, biome, () => next)
}

export const register: Register = on => {
  let actions = 0
  let warned = false

  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) $.ui.log(unpainted)

    try {
      await $.theme.set(LOOK)
    } catch (error) {
      $.ui.log(String(error))
      await $.theme.set(BASE)
    }

    const usage = await $.session.usage()
    if (usage.rateLimits.length > 0) await update($, limits, () => toLimits(usage.rateLimits))

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits') && e.rateLimits.length > 0) {
      await update($, limits, () => toLimits(e.rateLimits))
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    actions = 0
    await go($, 'overworld')
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    actions += 1
    const b = biomeFor(e.tool)
    if (b !== undefined) await go($, b)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    await go($, e.reason === 'error' ? 'boss' : 'camp')
    if (e.agentId === undefined && !e.isAborted) {
      const secs = Math.round(e.durationMs / 1000)
      if (e.reason === 'error') {
        $.ui.toast('☠ Game over… pero puedes continuar ▶', { timeoutMs: 5000 })
      } else if (secs >= 20) {
        $.ui.toast(`★ ${pick(WINS, secs)}  ·  ${actions} acciones  ·  ${secs}s`)
      }
    }
    const l = await read($, limits)
    const low = (l.five !== null && l.five.pct >= 80) || (l.week !== null && l.week.pct >= 80)
    if (low && !warned) {
      warned = true
      $.ui.toast('♥ Te quedan pocos corazones: el límite de uso está por encima del 80 %', { timeoutMs: 6000 })
    } else if (!low) {
      warned = false
    }
    return next(e)
  })

  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.props.message !== null || e.props.mode === 'tool-use' || e.props.mode === 'tool-input') return next(e)
    const b = await read($, biome)
    const now = await $.clock.now()
    return next({ ...e, props: { ...e.props, word: pick(LINES[b], Math.floor(now / 6000)) } })
  })

  // The hearts and stamina live in a small row above the prompt, so side
  // panels and the sessions sidebar never cover them.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.hasSurvey) return next(e)
    const l = await read($, limits)
    if (l.five === null && l.week === null) return next(e)
    const now = await $.clock.now()
    const { Svg } = $.ui.resolve(e)
    const pct = (w: { pct: number } | null) => (w === null ? '--' : `${Math.round(w.pct)}% used`)
    return (
      <Svg
        source={hudStrip(l, now)}
        alt={`5-hour window ${pct(l.five)}, week ${pct(l.week)}`}
        width={HUD_W * 2}
        height={HUD_H * 2}
        isInteractive
      />
    )
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE) return next(e)

    const b = await read($, biome)
    const l = await read($, limits)
    const now = await $.clock.now()
    const { Svg } = $.ui.resolve(e)

    return <Svg source={buildScene(b, l, now)} alt={BIOME_ALT[b]} isInteractive />
  })
}
