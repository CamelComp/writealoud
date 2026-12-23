import { describe, expect, it } from 'vitest'
import { COSTS } from './costs'
import { GROUP } from '../../groups/messages'
import { en } from './en'
import { EXPORTS } from './exports'
import { fr } from './fr'
import { GATE } from './gate'
import { GROUPS } from './groups'
import { INVITE } from './invite'
import { OVERVIEW } from './overview'
import { pt } from './pt'
import { STUDY } from './study'

/** Every leaf of a messages object, as "path: kind". */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'function') return [`${path}: function`]
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, child]) => shape(child, `${path}.${key}`))
  return [`${path}: ${typeof value}${typeof value === 'string' && !value.trim() ? ', empty' : ''}`]
}

describe('staff translations', () => {
  it.each([
    ['fr', fr, en],
    ['pt', pt, en],
    ['fr gate', GATE.fr, GATE.en],
    ['pt gate', GATE.pt, GATE.en],
    ['fr invite', INVITE.fr, INVITE.en],
    ['pt invite', INVITE.pt, INVITE.en],
    ['fr study', STUDY.fr, STUDY.en],
    ['pt study', STUDY.pt, STUDY.en],
    ['fr overview', OVERVIEW.fr, OVERVIEW.en],
    ['pt overview', OVERVIEW.pt, OVERVIEW.en],
    ['fr exports', EXPORTS.fr, EXPORTS.en],
    ['pt exports', EXPORTS.pt, EXPORTS.en],
    ['fr costs', COSTS.fr, COSTS.en],
    ['pt costs', COSTS.pt, COSTS.en],
    ['fr groups', GROUPS.fr, GROUPS.en],
    ['pt groups', GROUPS.pt, GROUPS.en],
    ['fr own group', GROUP.fr, GROUP.en],
    ['pt own group', GROUP.pt, GROUP.en],
  ])('%s has the same texts as English, none empty', (_, messages, english) => {
    expect(shape(messages).sort()).toEqual(shape(english).sort())
    expect(shape(messages).filter((leaf) => leaf.endsWith('empty'))).toEqual([])
  })
})
