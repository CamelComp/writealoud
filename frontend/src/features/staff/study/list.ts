import type { StaffAddress } from '../address'
import type { ListQuery } from './api'

/** The order and page of a list, from the address. */
export function readList<Sort extends string>(
  { filters }: StaffAddress,
  sorts: readonly Sort[],
  start: Sort,
): ListQuery<Sort> {
  const sort = filters.get('sort') as Sort
  const page = Number(filters.get('page') ?? 1)
  return {
    sort: sorts.includes(sort) ? sort : start,
    descending: filters.get('order') !== 'up',
    page: Number.isInteger(page) && page > 0 && page <= 100_000 ? page : 1,
  }
}
