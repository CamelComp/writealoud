import { useState, type ComponentType } from 'react'
import { useTimeZone } from '../../app/timeZone'
import { useAccess } from './access'
import { staffHref, type StaffAddress } from './address'
import { ExamplesContext, saveExamples, savedExamples } from './examples'
import { ExamplesNote } from './ExamplesNote'
import { useStaffT } from './messages'
import { useGateT } from './messages/gate'
import { CostsTab } from './costs/CostsTab'
import { DaysTab } from './costs/DaysTab'
import { GroupsTab } from './groups/GroupsTab'
import { OverviewTab } from './overview/OverviewTab'
import { SubTabs } from './parts'
import { DocumentsTab } from './study/DocumentsTab'
import { sharedFilters, withParams } from './study/filters'
import { ParticipantsTab } from './study/ParticipantsTab'
import { TrashTab } from './study/TrashTab'
import { openTab, tabsFor, type PartId } from './tabs'
import { restartPractice } from './team/practice'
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
  days: DaysTab,
  members: TeamTab,
}

export default function StaffArea({ path }: { path: string }) {
  const t = useStaffT()
  const { tabs: names } = useGateT()
  const { can } = useAccess()
  const zone = useTimeZone()
  const [chosen, setChosen] = useState(savedExamples)
  const [restarts, setRestarts] = useState(0)
  const open = openTab(tabsFor(can), path)
  if (!open) return null
  const { tab, part, opened, address } = open
  const Screen = SCREENS[part.id]

  const invented = can('see_examples') ? part.examples : undefined
  const examples = Boolean(invented) && chosen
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
      {invented && (
        <ExamplesNote
          of={invented}
          examples={examples}
          onShow={show}
          onRestart={() => {
            restartPractice()
            setRestarts((n) => n + 1)
          }}
        />
      )}
      {tab.parts.length > 1 && !opened && (
        <SubTabs
          label={names[tab.id]}
          tabs={tab.parts.map(({ id, item }) => ({
            name: t.parts[id],
            // The parts of Costs share the period and the kind of service.
            href: staffHref(
              tab.id,
              item,
              tab.study ? sharedFilters(address.filters) : withParams(address, { page: '' }),
            ),
            current: id === part.id,
          }))}
        />
      )}
      <ExamplesContext value={examples}>
        {/* Another study is another page: nothing of the one before stays on it. In another time
            zone, the days begin at other times and everything is asked for again. */}
        <div key={`${part.id} ${examples} ${restarts} ${zone}`}>
          <Screen address={address} />
        </div>
      </ExamplesContext>
    </main>
  )
}
