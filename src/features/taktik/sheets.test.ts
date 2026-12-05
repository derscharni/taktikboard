import { describe, expect, it } from 'vitest'
import { LIBRARY } from './library'
import { filterLibrary } from './sheets'

describe('Bibliothek-Filter', () => {
  it('ohne Filter: alles', () => {
    expect(filterLibrary('', null)).toHaveLength(LIBRARY.length)
  })
  it('Kategorie und Suche greifen zusammen, Groß/Klein egal', () => {
    const e = LIBRARY[0]
    const hits = filterLibrary(`  ${e.title.toUpperCase()} `, e.kategorie)
    expect(hits.map((h) => h.id)).toContain(e.id)
    expect(hits.every((h) => h.kategorie === e.kategorie)).toBe(true)
  })
  it('kein Treffer → leer', () => {
    expect(filterLibrary('xyz-gibt-es-nicht', null)).toEqual([])
  })
})
