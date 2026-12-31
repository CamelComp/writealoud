import { expect, it } from 'vitest'
import { matching, people, sorted, type Column } from './people'

const member = (
  name: string | null,
  role: 'admin' | 'researcher',
  last_sign_in: string | null,
) => ({
  ...{ id: name ?? 'none', name, role, you: false, last_sign_in },
})
const invite = (name: string, expired: boolean) => ({
  ...{ id: name, name, role: 'researcher' as const, created_by: null, expired },
  ...{ created_at: '2026-12-01T00:00:00Z', expires_at: '2026-12-08T00:00:00Z' },
})
const ALL = people(
  {
    members: [
      member('Zoé', 'admin', '2026-12-02T00:00:00Z'),
      member('André', 'researcher', '2026-12-03T00:00:00Z'),
      member(null, 'researcher', null),
    ],
    invites: [invite('Bia 10', true), invite('Bia 9', false)],
  },
  'No name',
)
const order = (by: Column, descending = false) =>
  sorted(ALL, { by, descending }, (role) => role, 'en').map(({ name }) => name)

it('sorts by each column, names breaking a tie', () => {
  expect(order('name')).toEqual(['André', 'Bia 9', 'Bia 10', 'No name', 'Zoé'])
  expect(order('name', true)[0]).toBe('Zoé')
  expect(order('role')).toEqual(['Zoé', 'André', 'Bia 9', 'Bia 10', 'No name'])
  expect(order('status')).toEqual(['André', 'No name', 'Zoé', 'Bia 9', 'Bia 10'])
  // Whoever never signed in is last both ways.
  expect(order('lastSignIn')).toEqual(['Zoé', 'André', 'Bia 9', 'Bia 10', 'No name'])
  expect(order('lastSignIn', true)).toEqual(['André', 'Zoé', 'Bia 9', 'Bia 10', 'No name'])
})

it('finds by name, role and status', () => {
  const find = (filters: object) =>
    matching(ALL, { text: '', role: '', status: '', ...filters }).map(({ name }) => name)
  expect(find({ text: ' ANDRE ' })).toEqual(['André'])
  expect(find({ role: 'admin' })).toEqual(['Zoé'])
  expect(find({ text: 'bia', status: 'expired' })).toEqual(['Bia 10'])
  expect(find({ text: 'nobody' })).toEqual([])
})
