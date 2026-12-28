import { test } from 'node:test'
import assert from 'node:assert/strict'
import { israeliToIso, isoToIsraeli, typeIsraeliDate } from '../src/utils/israeliDate.ts'

const type = (keys) => [...keys].reduce((text, key) => typeIsraeliDate(text + key, text), '')

test('dates are day/month/year in, YYYY-MM-DD out', () => {
  assert.equal(israeliToIso('03/04/2021'), '2021-04-03')
  assert.equal(isoToIsraeli('2021-04-03T10:00:00Z'), '03/04/2021')
  for (const bad of ['31/02/2021', '04/13/2021', '3/4/21', '', '18/10/0022']) assert.equal(israeliToIso(bad), '')
})
test('the slashes come by themselves, however the date is typed', () => {
  assert.equal(type('18102022'), '18/10/2022')
  assert.equal(type('18/10/2022'), '18/10/2022')
  assert.equal(type('3/4/2021'), '03/04/2021')
  assert.equal(type('3.4.2021'), '03/04/2021')
  assert.equal(typeIsraeliDate('2022-10-18', ''), '18/10/2022')
  assert.equal(typeIsraeliDate('18/1', '18/10'), '18/1')
  assert.equal(typeIsraeliDate('18', '18/'), '18')
})
