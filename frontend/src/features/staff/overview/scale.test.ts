import { expect, it } from 'vitest'
import { ticks } from './scale'

it('gives round values that reach the largest', () => {
  expect(ticks(127, true)).toEqual([0, 50, 100, 150])
  expect(ticks(3, true)).toEqual([0, 1, 2, 3])
  expect(ticks(1, true)).toEqual([0, 1])
  expect(ticks(2.3)).toEqual([0, 1, 2, 3])
  expect(ticks(0.75)).toEqual([0, 0.2, 0.4, 0.6, 0.8])
  expect(ticks(0)).toEqual([0, 1])
})
