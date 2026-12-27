import test from 'node:test'
import assert from 'node:assert/strict'
import { blank } from '../src/studio/model.ts'
import { boardPalette, dominantColour, mergePalette, moodboardApproved, moodboardKey, supplierRows, swapMain } from '../src/studio/moodboard.ts'
import { builderImage, builderOverrides, normalizeThemeMedia } from '../src/data/themeMedia.ts'

const px = (n, c) => Array.from({ length: n }, () => c).flat()

test('photo colour: white and transparent background never becomes the product colour', () => {
  assert.equal(dominantColour([...px(80, [255, 255, 255, 255]), ...px(20, [120, 80, 40, 255])]), '#785028')
  assert.equal(dominantColour([...px(90, [10, 10, 10, 0]), ...px(10, [200, 100, 100, 255])]), '#C86464')
  assert.equal(dominantColour(px(100, [255, 255, 255, 255])), null)
  assert.equal(dominantColour([...px(99, [255, 255, 255, 255]), ...px(1, [10, 10, 10, 255])]), null)
})

test('palette: the wall shade leads, near-duplicates are skipped, never more than six', () => {
  const b = { shades: [{ name: 'ורוד', hex: '#C99D91' }], palette: [{ hex: '#C99D91', name: 'x', from: 'manual' }, { hex: '#ACB2A1', name: 'מרווה', from: 'photo' }] }
  assert.deepEqual(boardPalette(b).map((c) => c.hex), ['#C99D91', '#ACB2A1'])
  const found = ['#C99E92', '#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF'].map((hex) => ({ hex, name: hex, from: 'photo' }))
  const merged = mergePalette(boardPalette(b), found)
  assert.equal(merged.length, 6)
  assert.ok(!merged.some((c) => c.hex === '#C99E92'))
})

test('moodboard approval lapses on a content change, not on moving an item', () => {
  const b = { ...blank(), pieces: [{ id: 'a', x: 1, y: 1, w: 20, locked: false, qty: 1 }] }
  b.moodboard = moodboardKey(b)
  assert.ok(moodboardApproved(b))
  assert.ok(moodboardApproved({ ...b, pieces: [{ ...b.pieces[0], x: 50 }] }))
  assert.ok(!moodboardApproved({ ...b, pieces: [{ ...b.pieces[0], id: 'b' }] }))
  assert.ok(!moodboardApproved({ ...b, shades: [{ name: '', hex: '#112233' }] }))
  assert.ok(!moodboardApproved(blank()))
})

test('choosing an alternative as main keeps its place and turns the old main into an unapproved alternative', () => {
  const b = { ...blank(), pieces: [{ id: 'a', x: 7, y: 8, w: 20, locked: false, qty: 2 }], options: [{ id: 'b', approved: true }, { id: 'c', approved: true }], plan: [{ id: '1', name: 'm', category: 'מנורה', productId: 'a' }, { id: '2', name: 'n', category: 'מנורה', alt: true, productId: 'b' }] }
  const next = swapMain(b, 'a', 'b')
  assert.deepEqual(next.pieces, [{ id: 'b', x: 7, y: 8, w: 20, locked: false, qty: 2 }])
  assert.deepEqual(next.options, [{ id: 'a', approved: false }, { id: 'c', approved: true }])
  assert.deepEqual(next.plan.map((x) => x.productId), ['b', 'a'])
})

test('suppliers: rejected products do not count, gaps and the oldest check are shown', () => {
  const p = (o) => ({ supplier: 'IKEA', status: 'approved', price: '10', url: 'https://x.y', facts: {}, ...o })
  const [row, none] = supplierRows([p({ facts: { checkedAt: '2026-12-20', source: 'קטלוג' } }), p({ status: 'pending', price: '', facts: { checkedAt: '2026-11-01' } }), p({ status: 'rejected' }), p({ supplier: ' ', url: '' })])
  assert.deepEqual([row.name, row.approved, row.waiting, row.noPrice, row.checked, row.sources], ['IKEA', 1, 1, 1, '2026-11-01', ['קטלוג']])
  assert.deepEqual([none.name, none.noLink], ['ספק לא רשום', 1])
})

test('builder values: a manual change is a visible override, and survives loading the media row', () => {
  const origin = { at: '', board: 'x', teasers: { s: 'T' }, renders: { 's:paint': { hero: 'H', gallery: [] } }, roomDetails: { 's:paint': { wallHex: '#112233', concept: 'c' } } }
  const media = normalizeThemeMedia({ ...structuredClone(origin), builder: origin })
  assert.equal(builderImage(media, 'teaser:s').state, 'same')
  assert.deepEqual(builderOverrides(media, 's:paint'), [])
  media.renders['s:paint'].hero = 'NEW'
  media.roomDetails['s:paint'].wallHex = '#445566'
  assert.deepEqual(builderImage(media, 'render:s:paint'), { state: 'overridden', url: 'H' })
  assert.deepEqual(builderOverrides(media, 's:paint'), ['wallHex'])
  assert.equal(builderImage(media, 'render:other:paint').state, '')
  assert.deepEqual(builderOverrides(normalizeThemeMedia({}), 's:paint'), [])
})
