import assert from 'node:assert/strict'
import test from 'node:test'
import { formatReturn, matchesEntry, newSince, rankPeople } from './exploreReturns.js'

const people = [{ slug: 'a', name: 'Ann' }, { slug: 'b', name: 'Bob' }, { slug: 'c', name: 'Cat' }]
const entry = (id, filedOn) => ({ investor: { id, name: id }, filedOn, trades: [{ company: 'Nvidia', ticker: 'NVDA' }] })

test('people are ranked by return, and nobody without a figure gets one', () => {
  const ranked = rankPeople(people, { a: { returns: { '1Y': -0.1 } }, b: { returns: { '1Y': 0.2 } }, c: { returns: { '1Y': 42 } } }, '1Y')
  assert.deepEqual(ranked.map((p) => [p.slug, p.value]), [['b', 0.2], ['a', -0.1], ['c', null]])
  assert.equal(formatReturn(null), null)
  assert.equal(formatReturn(-0.1).text, '−10.0%')
})

test('the feed can be searched by person, company or symbol', () => {
  assert.ok(matchesEntry(entry('Ann', '2026-12-20'), 'nvda'))
  assert.ok(matchesEntry(entry('Ann', '2026-12-20'), ' ann '))
  assert.ok(!matchesEntry(entry('Ann', '2026-12-20'), 'tesla'))
})

test('only filings that arrived since the last visit are new', () => {
  const entries = [entry('a', '2026-12-20'), entry('b', '2026-12-18'), entry('c', '2026-06-01')]
  assert.equal(newSince(entries, null).size, 0)
  assert.deepEqual([...newSince(entries, { day: '2026-12-19', keys: ['b:2026-12-18'] })], ['a:2026-12-20'])
})
