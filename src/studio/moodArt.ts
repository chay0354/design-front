import { apiFetch } from '../utils/backend'
import { boardPalette, moodboardKey } from './moodboard'
import type { Board, Material, MoodImage, PaletteColour, Product } from './model'

/** The moodboard sheet in units of a 1000-wide page. The screen and the JPEG are drawn from this same layout, so they cannot differ. */
export const PAGE = 1000
type Box = { x: number; y: number; w: number; h: number }
export type ArtItem = Box & { id: string; src: string; label: string; rot: number; z: number; pin: boolean }
export type ArtSample = Box & ({ material: Material } | { colour: PaletteColour })
export type ArtLayout = { height: number; canvas: Box; items: ArtItem[]; story: Box; materials: ArtSample[]; colours: ArtSample[] }

// The approved template of the studio sketch: [kind, x%, y%, w%, rotation, z]. An item that fits no slot goes to the rows under it.
const SLOTS: [RegExp, number, number, number, number, number][] = [
  [/כיל|אפיריון|canopy/i, 2, 4, 28, -2, 3], [/מנורת תקרה|תליי|נברשת|pendant/i, 33, 1, 34, 0, 3], [/תמונ|פוסטר|הדפס|print/i, 69, 5, 28, 2, 4],
  [/כיתוב|שלט|אותיות|quote/i, 31, 18, 24, -3, 2], [/עציץ|צמח|plant/i, 57, 17, 16, 2, 5], [/מדבק|טפט|sticker|wallpaper/i, 3, 23, 25, -4, 3],
  [/מדף|מדפ|shelf/i, 73, 23, 25, 1, 4], [/שיד|קומוד|מיטה|מיטת|עריס|dresser|crib|bed/i, 34, 29, 34, 0, 4], [/כורס|כיסא|פוף|chair/i, 1, 38, 32, 0, 5],
  [/מנור|תאור|lamp|light/i, 73, 37, 20, 0, 6], [/שטיח|rug|carpet/i, 25, 45, 48, 0, 1], [/שולחן|שידת לילה|table/i, 71, 48, 27, 0, 4],
  [/מסגר|frame/i, 2, 58, 21, 3, 4], [/ארנב|בובה|bunny/i, 24, 70, 22, -2, 7], [/עופר|דוב|deer|teddy/i, 48, 70, 25, 0, 7], [/סל|אחסון|basket/i, 75, 63, 23, 1, 6],
  [/ינשוף|אקססור/i, 2, 74, 22, -5, 3], [/כרית|מצעים|שמיכ|pillow/i, 27, 83, 28, 2, 4], [/לילה|night/i, 58, 84, 19, -3, 3], [/קופס|box/i, 79, 76, 19, 3, 3],
  [/קשת|צעצוע|משחק|toy/i, 2, 88, 22, -3, 3], [/קובי|block/i, 27, 98, 20, 3, 3], [/.^/, 51, 96, 21, 1, 3], [/.^/, 75, 89, 22, -3, 3],
]
// The same composition for a smaller collection, so it has no empty areas. Here y is in % of the width.
const COMPACT: Record<number, [number, number, number]> = {
  0: [2, 3, 28], 1: [33, 0, 34], 2: [69, 3, 28], 7: [33, 35, 34], 8: [1, 37, 31], 6: [72, 33, 26], 9: [76, 60, 19], 10: [27, 69, 45], 11: [72, 80, 26],
  13: [4, 70, 20], 14: [38, 115, 25], 15: [73, 107, 24], 3: [2, 93, 23], 4: [5, 118, 22],
}
const TILT = [-2, 1.5, 0, 2, -1.5, 1]

export function moodArt(b: Board, products: Product[]): ArtLayout {
  const items: ArtItem[] = []
  const place = (p: Product, box: Box, rot: number, z: number) =>
    // A cleaned photo sits on the page like a cut-out; a supplier's photo stays a pinned picture, nothing is cut by guess.
    items.push({ ...box, id: p.id, src: p.image, label: p.title, rot, z, pin: p.facts?.processedImage !== p.image })
  const top = 150, pad = 30, width = PAGE - pad * 2
  let height: number
  if (products.length >= 10) {
    const small = products.length <= 14
    const spots = SLOTS.map(([match, x, y, w, rot, z], i) => ({ i, match, x, y: y * 2, w, rot, z }))
      .flatMap((s) => (!small ? [s] : COMPACT[s.i] ? [{ ...s, x: COMPACT[s.i][0], y: COMPACT[s.i][1], w: COMPACT[s.i][2] }] : []))
    const spotOf = new Map<string, (typeof spots)[number]>()
    const used = new Set<number>()
    const take = (p: Product, s?: (typeof spots)[number]) => { if (s) { used.add(s.i); spotOf.set(p.id, s) } }
    for (const s of spots) { const p = products.find((x) => !spotOf.has(x.id) && s.match.test(x.title + ' ' + x.category)); if (p) take(p, s) }
    for (const p of products) if (!spotOf.has(p.id)) take(p, spots.find((s) => !used.has(s.i)))
    let bottom = 0
    for (const p of products) {
      const s = spotOf.get(p.id)
      if (!s) continue
      const size = (s.w / 100) * width
      const y = top + 12 + (s.y / 100) * width
      place(p, { x: pad + (s.x / 100) * width, y, w: size, h: size }, s.rot, s.z)
      bottom = Math.max(bottom, y + size - top)
    }
    const rest = products.filter((p) => !spotOf.has(p.id))
    height = bottom + 20
    rest.forEach((p, i) => { const size = width / 6 - 10; place(p, { x: pad + 5 + (i % 6) * (width / 6), y: top + height + Math.floor(i / 6) * (width / 6), w: size, h: size }, TILT[i % 6], 3) })
    height += Math.ceil(rest.length / 6) * (width / 6)
  } else {
    // Compact editorial layout, not a uniform grid, when the collection is still growing.
    const spots = [[0.27,0.01,0.43,1],[0.02,0.19,0.33,3],[0.65,0.20,0.33,4],[0.29,0.40,0.45,2],[0.03,0.55,0.29,4],[0.69,0.54,0.28,5],[0.18,0.78,0.27,6],[0.48,0.78,0.28,7],[0.74,0.82,0.22,8]]
    const order=[...products].sort((a,b)=>Number(b.category==='מנורה')-Number(a.category==='מנורה')||Number(b.category==='שטיח')-Number(a.category==='שטיח'))
    height=0
    order.forEach((p,i)=>{const [x,y,w,z]=products.length===1?[.15,.02,.7,1]:spots[i];const size=w*width;place(p,{x:pad+x*width,y:top+12+y*width,w:size,h:size},TILT[i%6],z);height=Math.max(height,y*width+size+32)})
    height=Math.max(height,width*.52)
  }
  const canvas = { x: pad, y: top, w: width, h: height }
  // The same normalized transforms are consumed by the DOM and JPEG renderer.
  for(const item of items){
    const p=b.pieces.find(x=>x.id===item.id)
    const pose=p?.moodPose
    if(pose){
      const size=Math.min(canvas.w,canvas.h)*Math.max(.08,Math.min(.95,pose.w))
      item.w=item.h=size;item.x=canvas.x+Math.max(0,Math.min(canvas.w-size,pose.x*canvas.w));item.y=canvas.y+Math.max(0,Math.min(canvas.h-size,pose.y*canvas.h));item.rot=pose.rotation;item.z=pose.z
    }
  }
  const y0 = top + height + 24
  const cell = width / 4
  const samples = boardPalette(b)
  const materials = (b.materials || []).map((material, i) => ({ material, x: pad + 12 + (i % 4) * cell, y: y0 + 74 + Math.floor(i / 4) * (cell + 18), w: cell - 24, h: cell - 40 }))
  const y1 = y0 + 74 + Math.ceil(materials.length / 4) * (cell + 18)
  const third = width / 3
  const colours = samples.map((colour, i) => ({ colour, x: pad + 12 + (i % 3) * third, y: y1 + Math.floor(i / 3) * 118, w: third - 24, h: 66 }))
  const end = y1 + Math.ceil(colours.length / 3) * 118
  return { height: end + 24, canvas, items, story: { x: pad, y: y0, w: width, h: end - y0 }, materials, colours }
}
export const artTitle = (b: Board) => b.nameEn?.trim() || b.name
export const artSubtitle = (b: Board) => [b.topic, b.style, 'גיל ' + b.age].filter(Boolean).join(' · ')
export const SCRIPT = "Caveat, 'Amatic SC', Georgia, serif"
const BODY = 'Heebo, Arial, sans-serif'

async function bitmap(src: string): Promise<ImageBitmap> {
  const res = await fetch(src, { mode: 'cors', cache: 'no-cache', referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(String(res.status))
  return createImageBitmap(await res.blob())
}
/** Many shops do not let the browser read their photo. Then the server keeps a copy in our storage and that copy is used. */
async function picture(src: string, name: string) {
  try {
    return await bitmap(src)
  } catch {
    try {
      const { url } = await apiFetch<{ url: string }>('/api/admin/products/store-image', { body: { url: src } })
      return await bitmap(url)
    } catch {
      throw new Error('המודבורד לא יוצא: התמונה של ״' + name + '״ לא נטענה. יש להחליף את התמונה ולנסות שוב.')
    }
  }
}
function fit(img: ImageBitmap, box: Box, cover: boolean, zoom = 1) {
  const m = (cover ? Math.max(box.w / img.width, box.h / img.height) : Math.min(box.w / img.width, box.h / img.height)) * zoom
  const w = img.width * m, h = img.height * m
  return [box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h] as const
}

/** The clean, high-resolution moodboard: only what is chosen now, with no buttons, frames or removed samples. */
export async function moodJpeg(b: Board, products: Product[]): Promise<Blob> {
  if (!products.length) throw new Error('המודבורד ריק. יש לבחור פריטים לפני הייצוא.')
  const missing = products.find((p) => !p.image)
  if (missing) throw new Error('המודבורד לא יוצא: אין תמונה ל״' + missing.title + '״.')
  const art = moodArt(b, products)
  const pictures = new Map<string, ImageBitmap>()
  await Promise.all([...new Map([...art.items.map((i) => [i.src, i.label] as const), ...(b.materials || []).map((m) => [m.image, m.name] as const)])].map(async ([src, name]) => { pictures.set(src, await picture(src, name)) }))
  await Promise.all([document.fonts.load('60px Caveat', artTitle(b)), document.fonts.load('22px Heebo', 'א')]).catch(() => undefined)
  const scale = 2
  const cv = document.createElement('canvas')
  cv.width = PAGE * scale
  cv.height = Math.ceil(art.height * scale)
  const ctx = cv.getContext('2d')
  if (!ctx) throw new Error('הדפדפן לא הצליח להכין את התמונה.')
  ctx.scale(scale, scale)
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#f5eee3'
  ctx.fillRect(0, 0, PAGE, art.height)
  const text = (value: string, x: number, y: number, font: string, colour: string, max: number, dir: CanvasDirection = 'rtl') => {
    ctx.font = font; ctx.fillStyle = colour; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = dir
    let shown = value
    while (shown.length > 4 && ctx.measureText(shown).width > max) shown = shown.slice(0, -2).trimEnd() + '…'
    ctx.fillText(shown, x, y)
  }
  text(artTitle(b), PAGE / 2, 66, '66px ' + SCRIPT, '#66503b', 900, /[א-ת]/.test(artTitle(b)) ? 'rtl' : 'ltr')
  text(artSubtitle(b), PAGE / 2, 118, '20px ' + BODY, '#7a6552', 900)
  ctx.fillStyle = '#f7f1e7'; ctx.fillRect(art.canvas.x, art.canvas.y, art.canvas.w, art.canvas.h)
  ctx.strokeStyle = '#e1d5c5'; ctx.strokeRect(art.canvas.x, art.canvas.y, art.canvas.w, art.canvas.h)
  for (const item of [...art.items].sort((a, c) => a.z - c.z)) {
    const img = pictures.get(item.src)!
    ctx.save()
    ctx.translate(item.x + item.w / 2, item.y + item.h / 2)
    ctx.rotate((item.rot * Math.PI) / 180)
    const box = { x: -item.w / 2, y: -item.h / 2, w: item.w, h: item.h }
    if (item.pin) {
      ctx.save()
      ctx.shadowColor = 'rgba(87,69,52,.22)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8
      ctx.fillStyle = '#fffdf9'; ctx.fillRect(box.x, box.y, box.w, box.h)
      ctx.restore()
      ctx.drawImage(img, ...fit(img, { x: box.x + 9, y: box.y + 9, w: box.w - 18, h: box.h - 18 }, false))
      ctx.fillStyle = '#a5835b'; ctx.beginPath(); ctx.arc(0, box.y, 7, 0, 7); ctx.fill()
    } else {
      ctx.globalCompositeOperation = 'multiply'
      ctx.drawImage(img, ...fit(img, box, false))
    }
    ctx.restore()
  }
  ctx.fillStyle = '#f9f5ed'; ctx.fillRect(art.story.x, art.story.y, art.story.w, art.story.h)
  text('Material & Color Story', PAGE / 2, art.story.y + 36, '30px Georgia, serif', '#5c4836', 900, 'ltr')
  for (const s of art.materials) if ('material' in s) {
    ctx.save(); ctx.beginPath(); ctx.rect(s.x, s.y, s.w, s.h); ctx.clip()
    ctx.drawImage(pictures.get(s.material.image)!, ...fit(pictures.get(s.material.image)!, s, true, s.material.productId ? 2.4 : 1))
    ctx.restore()
    text(s.material.name, s.x + s.w / 2, s.y + s.h + 20, '19px ' + BODY, '#5d5245', s.w)
  }
  for (const s of art.colours) if ('colour' in s) {
    ctx.fillStyle = s.colour.hex; ctx.fillRect(s.x, s.y, s.w, s.h)
    text(s.colour.name, s.x + s.w / 2, s.y + s.h + 20, '19px ' + BODY, '#5d5245', s.w)
  }
  const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, 'image/jpeg', 0.92))
  pictures.forEach((p) => p.close())
  if (!blob || blob.type !== 'image/jpeg' || !blob.size) throw new Error('ייצוא המודבורד נכשל. יש לנסות שוב.')
  return blob
}
export const moodFileName = (b: Board) => (artTitle(b).replace(/[^\p{L}\p{N}_ -]/gu, '').trim() || 'Petite-Dreams') + '-' + b.scale + '-moodboard.jpg'

/** Draws the moodboard now and keeps the file. The key ties it to this exact state, so an old picture is never used for a changed board. */
export async function snapshotMoodboard(b: Board, products: Product[], upload: (f: File) => Promise<string>): Promise<{ image: MoodImage; blob: Blob }> {
  const blob = await moodJpeg(b, products)
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const url = await upload(new File([blob], 'moodboard-' + b.id + '.jpg', { type: 'image/jpeg' }))
  if (!url) throw new Error('קובץ המודבורד לא נשמר. יש לנסות שוב.')
  return { blob, image: { url, key: moodboardKey(b), sha256: [...new Uint8Array(hash)].map((v) => v.toString(16).padStart(2, '0')).join(''), at: new Date().toISOString() } }
}
