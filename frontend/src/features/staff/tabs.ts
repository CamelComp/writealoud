import type { Permission } from './access'
import { parseStaffPath, type StaffAddress } from './address'

// The tabs of the staff area, shown in the header, and the parts some of them have. Each part is
// only for who may use it, and a tab for who may use any of its parts. The screens are in
// StaffArea.tsx, loaded apart.

export type TabId = 'overview' | 'participants' | 'documents' | 'costs' | 'team'
export type PartId =
  'overview' | 'people' | 'groups' | 'active' | 'deleted' | 'costs' | 'days' | 'members'

export interface Part {
  id: PartId
  /** Its place in the address; null = the tab's own address. */
  item: string | null
  permission: Permission
  /** Any other item in the tab's address is something this part opens. */
  opens?: true
  /** There is an invented version of it, for who may see it: the study, only to look at, or the
      team, to change at will. */
  examples?: 'study' | 'team'
}

export interface Tab {
  id: TabId
  /** Has the study's filters: changing between these tabs keeps them. */
  study?: true
  parts: Part[]
}

const TABS: Tab[] = [
  {
    id: 'overview',
    study: true,
    parts: [
      {
        id: 'overview',
        item: null,
        permission: 'view_participants',
        opens: true,
        examples: 'study',
      },
    ],
  },
  {
    id: 'participants',
    study: true,
    parts: [
      { id: 'people', item: null, permission: 'view_participants', examples: 'study' },
      { id: 'groups', item: 'groups', permission: 'manage_groups', opens: true, examples: 'study' },
    ],
  },
  {
    id: 'documents',
    study: true,
    parts: [
      { id: 'active', item: null, permission: 'view_participants', opens: true, examples: 'study' },
      { id: 'deleted', item: 'trash', permission: 'recover_documents', examples: 'study' },
    ],
  },
  {
    id: 'costs',
    parts: [
      { id: 'costs', item: null, permission: 'view_costs', examples: 'study' },
      { id: 'days', item: 'days', permission: 'view_costs', examples: 'study' },
    ],
  },
  {
    id: 'team',
    parts: [{ id: 'members', item: null, permission: 'manage_team', examples: 'team' }],
  },
]

export interface OpenTab {
  tab: Tab
  part: Part
  /** What the part shows is one thing it opened, not itself. */
  opened: boolean
  address: StaffAddress
}

/** The tabs of someone who may do this. */
export function tabsFor(can: (permission: Permission) => boolean): Tab[] {
  return TABS.map((tab) => ({
    ...tab,
    parts: tab.parts.filter(({ permission }) => can(permission)),
  })).filter(({ parts }) => parts.length > 0)
}

/** What an address leads to. For someone else's tab or part, or none: the first one. */
export function openTab(tabs: Tab[], path: string): OpenTab | null {
  const asked = parseStaffPath(path)
  const tab = tabs.find(({ id }) => id === asked.tab) ?? tabs[0]
  if (!tab) return null
  const address = tab.id === asked.tab ? asked : parseStaffPath(tab.id)
  const isPart = TABS.some(
    ({ id, parts }) => id === tab.id && parts.some(({ item }) => item === address.item),
  )
  const opener = isPart || !address.item ? undefined : tab.parts.find(({ opens }) => opens)
  const part = opener ?? tab.parts.find(({ item }) => item === address.item) ?? tab.parts[0]
  return {
    tab,
    part,
    opened: Boolean(opener),
    address: opener ? address : { ...address, item: part.item },
  }
}
