import { Check, Minus } from 'lucide-react'
import { useAccess } from './access'
import { useStaffT } from './messages'

/** What the person's own role lets them do, in words, whatever the view. */
export default function OwnAccess() {
  const t = useStaffT().access
  const { can } = useAccess().own
  const permissions = (Object.keys(t.permissions) as (keyof typeof t.permissions)[]).filter(
    // Not a matter of being an administrator: only said to who has it.
    (permission) => permission !== 'see_examples' || can(permission),
  )

  return (
    <>
      <p className="mt-2 text-sm text-ink-2">{t.intro}</p>
      <ul className="mt-2 divide-y divide-line text-sm">
        {permissions.map((permission) => {
          const allowed = can(permission)
          const Icon = allowed ? Check : Minus
          return (
            <li key={permission} className="flex items-start gap-3 py-2">
              <Icon
                aria-hidden
                className={`mt-0.5 size-4 shrink-0 ${allowed ? 'text-accent' : 'text-ink-3'}`}
              />
              <span className={allowed ? '' : 'text-ink-3'}>
                {t.permissions[permission]}
                <span className={allowed ? 'sr-only' : 'block'}>
                  {' '}
                  {allowed ? t.allowed : t.notAllowed}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
    </>
  )
}
