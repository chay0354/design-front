export type PlacementItem = {
  name: string; x: number; y: number; w: number; h: number; quantity: number;
  widthCm?: number; heightCm?: number; leftCm?: number; floorCm?: number
}
export type PlacementPlan = { widthCm: number; heightCm: number; scaled: boolean; items: PlacementItem[] }
const number = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : undefined
const bounded = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
export function buildPlacementPlan(
  board: { roomWidth: number; roomHeight?: number; scaleMode?: boolean; pieces: { id: string; x: number; y: number; w: number; qty: number }[] },
  products: { id: string; title: string; width?: string; facts?: { height?: string } }[],
): PlacementPlan {
  const widthCm = number(board.roomWidth) || 350
  const heightCm = number(board.roomHeight) || 240
  const scaled = !!board.scaleMode && !!number(board.roomHeight) && !!number(board.roomWidth)
  const items = board.pieces.flatMap(p => {
    const product = products.find(x => x.id === p.id)
    if (!product) return []
    const width = number(product.width), height = number(product.facts?.height)
    const exact = scaled && !!width && !!height && width <= widthCm && height <= heightCm && p.qty === 1
    const w = bounded(exact ? width * 100 / widthCm : p.w, 1, 100)
    const h = bounded(exact ? height * 100 / heightCm : p.w * (scaled ? widthCm / heightCm : 1), 1, 100)
    const x = bounded(p.x, 0, 100 - w), y = bounded(p.y, 0, 100 - h)
    return [{ name: product.title, x, y, w, h, quantity: p.qty, widthCm: width, heightCm: height,
      // Relative to this schematic wall, not drilling or installation instructions.
      ...(exact ? { leftCm: Math.round(x * widthCm / 100), floorCm: Math.round((100 - y - h) * heightCm / 100) } : {}) }]
  })
  return { widthCm, heightCm, scaled, items }
}
