/**
 * The marks you can draw on a screenshot, and how they are drawn. Marks live in the picture's own pixels, so what the editor shows
 * on a small panel and what is baked into the file are the same. `render` is the one drawing routine (the live canvas and the
 * final file both use it); the geometry and the undo stack are plain functions, tested in Node.
 */

export type Tool = 'rect' | 'highlight' | 'arrow' | 'pen' | 'text' | 'blur'
export const TOOLS: Tool[] = ['rect', 'highlight', 'arrow', 'pen', 'text', 'blur']

export interface Point { x: number; y: number }
export interface Rect { x: number; y: number; w: number; h: number }

export type Shape =
  | { kind: 'rect'; color: string; size: number } & Rect
  | { kind: 'highlight'; color: string } & Rect
  | { kind: 'blur' } & Rect
  | { kind: 'arrow'; color: string; size: number; from: Point; to: Point }
  | { kind: 'pen'; color: string; size: number; points: Point[] }
  | { kind: 'text'; color: string; size: number; at: Point; text: string }

export const COLORS = ['#e5322d', '#ffd60a', '#16a34a', '#2563eb', '#111111', '#ffffff'] as const
/** The colour a tool starts with: a red frame, a yellow highlighter */
export const DEFAULT_COLOR: Record<Tool, string> = { rect: COLORS[0], highlight: COLORS[1], arrow: COLORS[0], pen: COLORS[0], text: COLORS[0], blur: COLORS[0] }

export type Level = 1 | 2 | 3
export const LEVELS: Level[] = [1, 2, 3]
/** Line widths and text heights as seen on screen (px); `scale` turns them into the picture's pixels */
const LINE: Record<Level, number> = { 1: 2, 2: 4, 3: 7 }
const FONT: Record<Level, number> = { 1: 14, 2: 20, 3: 30 }
export const lineWidth = (level: Level, scale: number): number => LINE[level] * scale
export const fontSize = (level: Level, scale: number): number => FONT[level] * scale

/** The picture's pixels per pixel on screen (the canvas is shown smaller or larger than it is) */
export const displayScale = (imageWidth: number, shownWidth: number): number => (shownWidth > 0 ? imageWidth / shownWidth : 1)

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** The rectangle between two corners, whichever way it was dragged, kept inside the picture */
export function rectBetween(a: Point, b: Point, bounds: { width: number; height: number }): Rect {
  const x0 = clamp(Math.min(a.x, b.x), 0, bounds.width)
  const y0 = clamp(Math.min(a.y, b.y), 0, bounds.height)
  const x1 = clamp(Math.max(a.x, b.x), 0, bounds.width)
  const y1 = clamp(Math.max(a.y, b.y), 0, bounds.height)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** A drag too small to mean anything (a click, a twitch) draws nothing */
export function isTiny(shape: Shape, minimum: number): boolean {
  switch (shape.kind) {
    case 'rect': case 'highlight': case 'blur': return shape.w < minimum || shape.h < minimum
    case 'arrow': return Math.hypot(shape.to.x - shape.from.x, shape.to.y - shape.from.y) < minimum
    case 'pen': return shape.points.length < 2
    case 'text': return !shape.text.trim()
  }
}

/** The two barbs of an arrow's head, at `to`, as points */
export function arrowHead(from: Point, to: Point, width: number): [Point, Point] {
  const length = Math.max(width * 4.5, 12)
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const spread = Math.PI / 7
  return [-1, 1].map((side) => ({ x: to.x - length * Math.cos(angle + side * spread), y: to.y - length * Math.sin(angle + side * spread) })) as [Point, Point]
}

/** Black or white, whichever reads on `color` (text gets a halo of it, so it is legible on any screenshot) */
export function contrastOf(color: string): '#000000' | '#ffffff' {
  const n = parseInt(color.replace('#', ''), 16)
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
  return lum > 0.6 ? '#000000' : '#ffffff'
}

/** The size of the pixel blocks a blurred area is made of: coarse enough that text cannot be read back */
export const blockSize = (imageWidth: number): number => Math.max(10, Math.round(imageWidth / 100))

/** Marks in the order they were drawn, with undo and redo. Plain data in, plain data out. */
export class Marks {
  shapes: Shape[]
  private undone: Shape[] = []
  constructor(shapes: Shape[] = []) { this.shapes = shapes }
  add(shape: Shape): void { this.shapes = [...this.shapes, shape]; this.undone = [] }
  get canUndo(): boolean { return this.shapes.length > 0 }
  get canRedo(): boolean { return this.undone.length > 0 }
  undo(): void { const last = this.shapes[this.shapes.length - 1]; if (last) { this.shapes = this.shapes.slice(0, -1); this.undone.push(last) } }
  redo(): void { const next = this.undone.pop(); if (next) this.shapes = [...this.shapes, next] }
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export type Source = CanvasImageSource & { width: number; height: number }

function scratch(w: number, h: number): OffscreenCanvas { return new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))) }

function drawShape(ctx: Ctx, shape: Shape, base: Source): void {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (shape.kind) {
    case 'rect':
      ctx.strokeStyle = shape.color
      ctx.lineWidth = shape.size
      ctx.strokeRect(shape.x, shape.y, shape.w, shape.h)
      break
    case 'highlight':
      ctx.globalCompositeOperation = 'multiply' // text under it stays dark, whatever the colour
      ctx.globalAlpha = 0.75
      ctx.fillStyle = shape.color
      ctx.fillRect(shape.x, shape.y, shape.w, shape.h)
      break
    case 'blur': {
      // Pixelate: the area, shrunk to a few blocks and drawn back up without smoothing
      const block = blockSize(base.width)
      const small = scratch(shape.w / block, shape.h / block)
      const sctx = small.getContext('2d')!
      sctx.imageSmoothingEnabled = true
      sctx.drawImage(base, shape.x, shape.y, shape.w, shape.h, 0, 0, small.width, small.height)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(small, 0, 0, small.width, small.height, shape.x, shape.y, shape.w, shape.h)
      break
    }
    case 'arrow': {
      const [a, b] = arrowHead(shape.from, shape.to, shape.size)
      ctx.strokeStyle = shape.color
      ctx.fillStyle = shape.color
      ctx.lineWidth = shape.size
      ctx.beginPath()
      ctx.moveTo(shape.from.x, shape.from.y)
      ctx.lineTo(shape.to.x, shape.to.y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(shape.to.x, shape.to.y)
      ctx.lineTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'pen': {
      ctx.strokeStyle = shape.color
      ctx.lineWidth = shape.size
      ctx.beginPath()
      shape.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      if (shape.points.length === 1) ctx.lineTo(shape.points[0]!.x + 0.01, shape.points[0]!.y)
      ctx.stroke()
      break
    }
    case 'text': {
      ctx.font = `600 ${shape.size}px "Inter Variable", system-ui, sans-serif`
      ctx.textBaseline = 'top'
      ctx.lineWidth = Math.max(2, shape.size / 5)
      ctx.strokeStyle = contrastOf(shape.color)
      ctx.strokeText(shape.text, shape.at.x, shape.at.y)
      ctx.fillStyle = shape.color
      ctx.fillText(shape.text, shape.at.x, shape.at.y)
      break
    }
  }
  ctx.restore()
}

/** The picture with every mark on it, drawn at the picture's own size */
export function render(ctx: Ctx, base: Source, shapes: readonly Shape[]): void {
  ctx.drawImage(base, 0, 0)
  for (const shape of shapes) drawShape(ctx, shape, base)
}
