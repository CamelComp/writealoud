import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { en } from './en'
import { fr } from './fr'
import { pt } from './pt'
import { readLocale, useLocaleState } from './index'

function setSearch(search: string) {
  window.history.replaceState(null, '', `/${search}`)
}

describe('locale', () => {
  afterEach(() => {
    localStorage.clear()
    setSearch('')
    document.documentElement.lang = ''
  })

  it('defaults to English', () => {
    expect(readLocale()).toBe('en')
  })

  it('reads the saved choice, and ?lang= wins over it', () => {
    localStorage.setItem('writealoud.locale', 'fr')
    expect(readLocale()).toBe('fr')
    setSearch('?lang=pt')
    expect(readLocale()).toBe('pt')
  })

  it('ignores unknown values', () => {
    localStorage.setItem('writealoud.locale', 'de')
    expect(readLocale()).toBe('en')
    setSearch('?lang=xx')
    expect(readLocale()).toBe('en')
  })

  it('saves the choice and sets <html lang>', () => {
    const { result } = renderHook(() => useLocaleState())
    expect(document.documentElement.lang).toBe('en')
    act(() => result.current[1]('pt'))
    expect(result.current[0]).toBe('pt')
    expect(localStorage.getItem('writealoud.locale')).toBe('pt')
    expect(document.documentElement.lang).toBe('pt-BR')
  })
})

/** Every leaf of a messages object, as "path: kind", so the three languages can be compared. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'function') return [`${path}: function`]
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, child]) => shape(child, `${path}.${key}`))
  return [`${path}: ${typeof value}`]
}

/** String leaves that are empty. */
function emptyTexts(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return value.trim() ? [] : [path]
  if (value && typeof value === 'object' && typeof value !== 'function')
    return Object.entries(value).flatMap(([key, child]) => emptyTexts(child, `${path}.${key}`))
  return []
}

describe('translations', () => {
  it.each([
    ['fr', fr],
    ['pt', pt],
  ])('%s has the same texts as English, none empty', (_, messages) => {
    expect(shape(messages).sort()).toEqual(shape(en).sort())
    expect(emptyTexts(messages)).toEqual([])
  })
})
