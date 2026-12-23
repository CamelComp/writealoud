// Addresses inside the staff area: #/staff/<tab>/<item>?<filters>. Everything here is a code, an id
// or a date, never a text a participant wrote. The part after # does not reach the server's log.

export interface StaffAddress {
  tab: string
  /** What is open in the tab, if anything. */
  item: string | null
  filters: URLSearchParams
}

export function parseStaffPath(path: string): StaffAddress {
  const [place, query = ''] = path.split('?', 2)
  const [tab = '', item = ''] = place.split('/').filter(Boolean)
  return { tab, item: item || null, filters: new URLSearchParams(query) }
}

export function staffHref(
  tab: string,
  item: string | null = null,
  filters: URLSearchParams | Record<string, string> = {},
): string {
  const query = new URLSearchParams(filters).toString()
  return `#/staff/${tab}${item ? `/${encodeURIComponent(item)}` : ''}${query ? `?${query}` : ''}`
}
