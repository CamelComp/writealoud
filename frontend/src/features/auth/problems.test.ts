import { describe, expect, it } from 'vitest'
import { toProblem } from './problems'

describe('toProblem', () => {
  it.each([
    [{ name: 'AuthApiError', code: 'invalid_credentials', status: 400 }, 'invalid_credentials'],
    [{ name: 'AuthApiError', code: 'user_already_exists', status: 422 }, 'email_taken'],
    [{ name: 'AuthApiError', code: 'email_address_not_authorized' }, 'email_not_allowed'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'network'],
    [{ name: 'AuthSessionMissingError', status: 400 }, 'session_missing'],
    [{ name: 'AuthApiError', status: 429 }, 'too_many_attempts'],
    [{ name: 'AuthApiError', code: 'something_new', status: 500 }, 'unknown'],
  ])('%o is %s', (error, problem) => {
    expect(toProblem(error)).toBe(problem)
  })
})
