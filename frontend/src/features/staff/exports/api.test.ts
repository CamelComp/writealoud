import { expect, it } from 'vitest'
import { isWhole } from './api'

it('knows a file the server could not finish', async () => {
  const last = (line: string) => isWhole(new Blob([`\ufeffid\r\n1\r\n${line}\r\n`]))
  expect(await last('THIS FILE IS INCOMPLETE')).toBe(false)
  expect(await last('2')).toBe(true)
  // Someone's own words are not the server's line.
  expect(await last('2,THIS FILE IS INCOMPLETE')).toBe(true)
})
