import { useState, type ComponentType } from 'react'
import { TestServices } from '../settings/TestServices'
import { useAccess, type Permission } from './access'
import { parseStaffPath, staffHref, type StaffAddress } from './address'
import { AccessTab } from './AccessTab'
import { ExamplesContext, saveExamples, savedExamples } from './examples'
import { ExamplesNote } from './ExamplesNote'
import { useStaffT, type StaffMessages } from './messages'
import { CostsTab } from './costs/CostsTab'
import { ExportTab } from './exports/ExportTab'
import { GroupsTab } from './groups/GroupsTab'
import { OverviewTab } from './overview/OverviewTab'
import { DocumentsTab } from './study/DocumentsTab'
import { sharedFilters } from './study/filters'
import { ParticipantsTab } from './study/ParticipantsTab'
import { TrashTab } from './study/TrashTab'
import { AccessLogTab } from './team/AccessLogTab'
import { TeamTab } from './team/TeamTab'

// The research team's area: one tab per kind of work, each shown only to who may use it. The tab,
// the open item and the filters are in the address, so Back, reload and links work.

type TabId = keyof StaffMessages['tabs']

const TABS: {
  id: TabId
  /** Null = everyone on the team. */
  permission: Permission | null
  Screen: ComponentType<{ address: StaffAddress }>
  /** Shares the study's filters: changing between these tabs keeps them. */
  study?: true
  /** There is an invented version of it, for who may see it. */
  examples?: true
}[] = [
  {
    id: 'overview',
    permission: 'view_participants',
    Screen: OverviewTab,
    study: true,
    examples: true,
  },
  {
    id: 'participants',
    permission: 'view_participants',
    Screen: ParticipantsTab,
    study: true,
    examples: true,
  },
  {
    id: 'documents',
    permission: 'view_participants',
    Screen: DocumentsTab,
    study: true,
    examples: true,
  },
  { id: 'groups', permission: 'manage_groups', Screen: GroupsTab, examples: true },
  { id: 'export', permission: 'export_data', Screen: ExportTab, study: true, examples: true },
  { id: 'trash', permission: 'recover_documents', Screen: TrashTab, examples: true },
  { id: 'costs', permission: 'view_costs', Screen: CostsTab, examples: true },
  { id: 'team', permission: 'manage_team', Screen: TeamTab },
  { id: 'log', permission: 'view_access_log', Screen: AccessLogTab },
  { id: 'services', permission: 'choose_providers', Screen: TestServices },
  { id: 'access', permission: null, Screen: AccessTab },
]

export default function StaffArea({ path }: { path: string }) {
  const t = useStaffT()
  const { can } = useAccess()
  const address = parseStaffPath(path)
  const tabs = TABS.filter((tab) => tab.permission === null || can(tab.permission))
  // An address for someone else's tab, or none: the first one.
  const open = tabs.find((tab) => tab.id === address.tab) ?? tabs[0]

  const [chosen, setChosen] = useState(savedExamples)
  const choice = can('see_examples') && Boolean(open.examples)
  const examples = choice && chosen
  const show = (next: boolean) => {
    saveExamples(next)
    setChosen(next)
    // The open item and the filters may be about something only the other study has.
    window.location.assign(staffHref(open.id))
  }

  return (
    <main id="main" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
      <nav aria-label={t.tabsLabel} className="mt-4 overflow-x-auto border-b border-line">
        <ul className="flex gap-1">
          {tabs.map(({ id, study }) => (
            <li key={id}>
              <a
                href={staffHref(id, null, study ? sharedFilters(address.filters) : {})}
                aria-current={id === open.id ? 'page' : undefined}
                className={`block border-b-2 px-3 py-2 text-sm font-semibold whitespace-nowrap no-underline -outline-offset-2 transition-colors duration-150 ${
                  id === open.id
                    ? 'border-accent text-accent-strong'
                    : 'border-transparent text-ink-2 hover:text-ink'
                }`}
              >
                {t.tabs[id]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {choice && <ExamplesNote examples={examples} onShow={show} />}
      <ExamplesContext value={examples}>
        {/* Another study is another page: nothing of the one before stays on it. */}
        <div key={examples ? 'examples' : 'study'} className="pt-6">
          <open.Screen address={open.id === address.tab ? address : parseStaffPath(open.id)} />
        </div>
      </ExamplesContext>
    </main>
  )
}
