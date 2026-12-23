import { describe, expect, it } from 'vitest'
import { parseStaffPath } from '../address'
import { filterQuery, readFilters, sharedFilters, withParams } from './filters'

const read = (query: string) => readFilters(new URLSearchParams(query))

describe('the study filters', () => {
  it('ignores what does not make sense in an address', () => {
    expect(read('participant=p-7k%25;3&from=2026-13-99x&to=yesterday&level=4')).toEqual({
      participant: 'P-7K3',
      from: '',
      to: '',
      level: '',
    })
  })

  it('asks for whole days in this time zone, the last one included', () => {
    const query = filterQuery(read('from=2026-11-01&to=2026-11-01&level=2'))
    expect(query.get('since')).toBe(new Date(2026, 10, 1).toISOString())
    // The day after, at midnight, also when the clocks change in between.
    expect(query.get('until')).toBe(new Date(2026, 10, 2).toISOString())
    expect(query.get('level')).toBe('2')
    expect(query.has('participant')).toBe(false)
  })

  it('carries the shared filters between tabs, and leaves the page and order behind', () => {
    const address = parseStaffPath('/documents?participant=P-7K3QX9MD&sort=speech&page=3')
    expect(sharedFilters(address.filters).toString()).toBe('participant=P-7K3QX9MD')
    expect(withParams(address, { page: '', level: '1' }).toString()).toBe(
      'participant=P-7K3QX9MD&sort=speech&level=1',
    )
  })
})
