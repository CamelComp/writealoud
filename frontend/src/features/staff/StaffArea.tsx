import { useState, type ComponentType } from 'react'
import { TestServices } from '../settings/TestServices'
import { useAccess } from './access'
import { staffHref, type StaffAddress } from './address'
import { ExamplesContext, saveExamples, savedExamples } from './examples'
import { ExamplesNote } from './ExamplesNote'
import { useStaffT } from './messages'
import { useGateT } from './messages/gate'
import { CostsTab } from './costs/CostsTab'
import { GroupsTab } from './groups/GroupsTab'
import { OverviewTab } from './overview/OverviewTab'
import { SubTabs } from './parts'
import { DocumentsTab } from './study/DocumentsTab'
import { sharedFilters } from './study/filters'
import { ParticipantsTab } from './study/ParticipantsTab'
import { TrashTab } from './study/TrashTab'
import { openTab, tabsFor, type PartId } from './tabs'
import { AccessLogTab } from './team/AccessLogTab'
import { TeamTab } from './team/TeamTab'

// The research team's area. Its tabs are in the header (tabs.ts). The tab, its part, the open item
// and the filters are in the address, so Back, reload and links work.

const SCREENS: Record<PartId, ComponentType<{ address: StaffAddress }>> = {
  overview: OverviewTab,
  people: ParticipantsTab,
  groups: GroupsTab,
  active: DocumentsTab,
  deleted: TrashTab,
  costs: CostsTab,
  test: TestServices,
  members: TeamTab,
  log: AccessLogTab,
}

export default function StaffArea({ path }: { path: string }) {
  const t = useStaffT()
  const { tabs: names } = useGateT()
  const { can } = useAccess()
  const [chosen, setChosen] = useState(savedExamples)
  const open = openTab(tabsFor(can), path)
  if (!open) return null
  const { tab, part, opened, address } = open
  const Screen = SCREENS[part.id]

  const choice = can('see_examples') && Boolean(part.examples)
  const examples = choice && chosen
  const show = (next: boolean) => {
    saveExamples(next)
    setChosen(next)
    // The open item and the filters may be about something only the other study has.
    window.location.assign(staffHref(tab.id, part.item))
  }

  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:py-8"
    >
      <h1 className="sr-only">{t.title}</h1>
      {choice && <ExamplesNote examples={examples} onShow={show} />}
      {tab.parts.length > 1 && !opened && (
        <SubTabs
          label={names[tab.id]}
          tabs={tab.parts.map(({ id, item }) => ({
            name: t.parts[id],
            href: staffHref(tab.id, item, tab.study ? sharedFilters(address.filters) : {}),
            current: id === part.id,
          }))}
        />
      )}
      <ExamplesContext value={examples}>
        {/* Another study is another page: nothing of the one before stays on it. */}
        <div key={`${part.id} ${examples}`}>
          <Screen address={address} />
        </div>
      </ExamplesContext>
    </main>
  )
}
