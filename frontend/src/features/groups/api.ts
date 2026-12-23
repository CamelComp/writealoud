import type { Auth } from '../auth/useAuth'
import { request } from '../documents/api'

// The person's own study group (backend/app/api/groups.py).

type Token = Auth['accessToken']

export interface Joining {
  group: string
  /** The group they are in now, if any. */
  leaves: string | null
}

export const myGroup = (token: Token) =>
  request<{ group: string | null }>(token, 'GET', '/groups/mine')

/** What the code would do. */
export const checkCode = (token: Token, code: string) =>
  request<Joining>(token, 'POST', '/groups/check', { code })

export const joinGroup = (token: Token, code: string) =>
  request<Joining>(token, 'POST', '/groups/join', { code })
