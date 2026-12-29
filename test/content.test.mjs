import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const back = new URL('../../design-back/src/lib/', import.meta.url)
/** The literal inside a data file, without its types. */
const data = (file, name) => {
  const source = readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8')
  return JSON.parse(source.slice(source.indexOf('= [', source.indexOf(`export const ${name}`)) + 2))
}
const faq = data('faq.ts', 'FAQ_SECTIONS')
const terms = data('legal.ts', 'TERMS_SECTIONS')

test('FAQ: the approved 21 questions in four categories, with no developer notes', () => {
  assert.deepEqual(faq.map((s) => s.items.length), [8, 6, 2, 5])
  assert.doesNotMatch(JSON.stringify(faq), /הערת פיתוח/)
  assert.match(JSON.stringify(faq), /שנתיים ממועד הרכישה/)
})

test('one source: the FAQ and the terms on the site are the ones Ella and Petite Assistant answer from', { skip: !existsSync(back) }, async () => {
  assert.deepEqual((await import(new URL('helpFaq.js', back))).FAQ, faq)
  assert.deepEqual((await import(new URL('legal.js', back))).TERMS, terms)
})
