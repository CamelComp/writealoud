import { Check, Minus } from 'lucide-react'
import { useAccess, type Permission } from './access'
import { useStaffT } from './messages'
import { useGateT } from './messages/gate'

/** What the person's role lets them do, in words. */
export function AccessTab() {
  const t = useStaffT().access
  const { roles } = useGateT()
  const { role, can } = useAccess()
  const permissions = (Object.keys(t.permissions) as Permission[]).filter(
    // Not a matter of being an administrator: only said to who has it.
    (permission) => permission !== 'see_examples' || can(permission),
  )

  return (
    <section aria-labelledby="access-title" className="max-w-3xl">
      <h2 id="access-title" className="text-lg font-semibold">
        {t.role}: {role && roles[role]}
      </h2>
      <p className="mt-1 text-ink-2">{t.intro}</p>
      <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
        {permissions.map((permission) => {
          const allowed = can(permission)
          const Icon = allowed ? Check : Minus
          return (
            <li key={permission} className="flex items-center gap-3 px-4 py-2.5">
              <Icon
                aria-hidden
                className={`size-4 shrink-0 ${allowed ? 'text-accent' : 'text-ink-3'}`}
              />
              <span className={`flex-1 ${allowed ? '' : 'text-ink-3'}`}>
                {t.permissions[permission]}
              </span>
              <span className="text-sm text-ink-3">{allowed ? t.allowed : t.notAllowed}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
