import test from 'node:test'
import assert from 'node:assert/strict'
import { chosenItems } from '../src/utils/roomChoices.ts'

const row = (name, choice = {}, selected = name) => ({ item: { name }, selected: { name: selected }, choice })
test('room story: only real choices are listed, and bought is only what the family marked', () => {
  const out = chosenItems([
    row('שטיח'), row('מנורה', { status: 'bought' }), row('שידה', { status: 'owned' }), row('כרית', { status: 'removed', added: true }),
    row('פוסטר', { alternative: 0 }, 'פוסטר ב'), row('סל', { added: true }), row('אהיל ראטן'),
  ], new Set(['אהיל ראטן']))
  assert.deepEqual(out.map((x) => [x.name, x.status]), [['מנורה', 'bought'], ['שידה', 'owned'], ['פוסטר ב', 'chosen'], ['סל', 'chosen'], ['אהיל ראטן', 'chosen']])
  assert.equal(out[4].how, 'חלופה מ־Mix & Match')
})
