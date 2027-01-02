// Addresses inside the staff area: #/staff/<tab>/<item>?<filters>. Everything here is a code, an id
// or a date, never a text a participant wrote. The part after # does not reach the server's log.

export interface StaffAddress {
  tab: string
  /** What is open in the tab, if anything. */
  item: string | null
  filters: URLSearchParams
}

/** Tabs that became part of another one: their old addresses still lead there. */
const MOVED: Record<string, (item: string | null) => [tab: string, item: string | null]> = {
  export: () => ['overview', null],
  trash: () => ['documents', 'trash'],
  groups: (group) => ['participants', group ?? 'groups'],
  services: (item) => ['costs', item === 'days' ? item : null],
  log: () => ['team', null],
}

export function parseStaffPath(path: string): StaffAddress {
  const [place, query = ''] = path.split('?', 2)
  const [tab = '', item = ''] = place.split('/').filter(Boolean)
  const filters = new URLSearchParams(query)
  if (Object.hasOwn(MOVED, tab)) {
    const [to, inside] = MOVED[tab](item || null)
    return { tab: to, item: inside, filters }
  }
  return { tab, item: item || null, filters }
}

export function staffHref(
  tab: string,
  item: string | null = null,
  filters: URLSearchParams | Record<string, string> = {},
): string {
  const query = new URLSearchParams(filters).toString()
  return `#/staff/${tab}${item ? `/${encodeURIComponent(item)}` : ''}${query ? `?${query}` : ''}`
}
