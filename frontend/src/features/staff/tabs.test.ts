import { describe, expect, it } from 'vitest'
import type { Permission } from './access'
import { openTab, tabsFor } from './tabs'

const RESEARCHER: Permission[] = [
  'choose_providers',
  'view_participants',
  'export_data',
  'manage_groups',
]
const ADMIN: Permission[] = [...RESEARCHER, 'view_costs', 'manage_team', 'recover_documents']
const tabs = (may: Permission[]) => tabsFor((permission) => may.includes(permission))
const at = (may: Permission[], path: string) => {
  const open = openTab(tabs(may), path)!
  return [open.tab.id, open.part.id, open.address.item, open.opened]
}

describe('the tabs of the staff area', () => {
  it('are those the person may use', () => {
    expect(tabs(ADMIN).map(({ id }) => id)).toEqual([
      'overview',
      'participants',
      'documents',
      'costs',
      'team',
    ])
    expect(tabs(RESEARCHER).map(({ id }) => id)).toEqual(['overview', 'participants', 'documents'])
    expect(openTab(tabs([]), 'overview')).toBeNull()
  })

  it.each([
    ['', ['overview', 'overview', null, false]],
    ['/overview/dictations?outcome=failed', ['overview', 'overview', 'dictations', true]],
    ['/participants/groups', ['participants', 'groups', 'groups', false]],
    ['/participants/some-id', ['participants', 'groups', 'some-id', true]],
    ['/documents/some-id', ['documents', 'active', 'some-id', true]],
    ['/costs?from=2026-11-02', ['costs', 'costs', null, false]],
    ['/costs/days', ['costs', 'days', 'days', false]],
  ])('%s opens its part', (path, open) => expect(at(ADMIN, path)).toEqual(open))

  it.each([
    ['/export', ['overview', 'overview', null, false]],
    ['/trash', ['documents', 'deleted', 'trash', false]],
    ['/groups', ['participants', 'groups', 'groups', false]],
    ['/groups/some-id', ['participants', 'groups', 'some-id', true]],
    ['/services', ['costs', 'costs', null, false]],
    ['/services/costs?from=2026-11-02', ['costs', 'costs', null, false]],
    ['/services/days', ['costs', 'days', 'days', false]],
    ['/services/test', ['costs', 'costs', null, false]],
    ['/log', ['team', 'members', null, false]],
    ['/team/log', ['team', 'members', null, false]],
    ['/access', ['overview', 'overview', null, false]],
  ])('%s, an address from before, still leads to it', (path, open) =>
    expect(at(ADMIN, path)).toEqual(open),
  )

  it('never opens a part for someone who may not use it', () => {
    expect(at(RESEARCHER, '/documents/trash')).toEqual(['documents', 'active', null, false])
    expect(at(RESEARCHER, '/costs/days')).toEqual(['overview', 'overview', null, false])
    expect(at(RESEARCHER, '/team/log')).toEqual(['overview', 'overview', null, false])
  })
})
