import type { Permission } from '../access'
import type { Action } from '../team/api'

// Texts of the staff area, loaded with it. fr.ts and pt.ts follow this shape: TypeScript flags a
// missing text and messages.test.ts an empty one.

export const en = {
  title: 'Research',
  tabsLabel: 'Research area',
  tabs: {
    overview: 'Overview',
    participants: 'Participants',
    documents: 'Documents',
    groups: 'Groups',
    export: 'Export',
    trash: 'Trash',
    costs: 'Costs',
    team: 'Team',
    log: 'Access log',
    services: 'Test services',
    access: 'Your access',
  },

  examples: {
    title: 'Example data',
    note: 'An invented study, to look at only. Nothing here comes from a participant, and opening or downloading it is not logged.',
    showReal: 'Show the real study',
    real: 'Real study',
    show: 'Show the example data',
  },

  common: {
    loading: 'Loading…',
    failed: 'Could not load this. Check your connection and try again.',
    missing: 'This does not exist, or it is no longer available.',
    retry: 'Try again',
    cancel: 'Cancel',
    timeZone: (zone: string) => `Times are in your time zone: ${zone}.`,
  },

  team: {
    members: 'Members',
    name: 'Name',
    role: 'Role',
    actions: 'Actions',
    you: '(you)',
    noName: 'No name',
    roleOf: (name: string) => `Role of ${name}`,
    changeRole: 'Change role',
    roleConfirm: (name: string, role: string) => `Change ${name} to ${role}? It applies at once.`,
    remove: 'Remove',
    removeName: (name: string) => `Remove ${name}`,
    removeConfirm: (name: string) =>
      `Remove ${name} from the team? They become a participant again: they keep their documents, which count in the study’s data from then on.`,
    lastAdmin:
      'This is the only administrator. Make someone else an administrator first, then try again.',
    changeFailed: 'That could not be done. Try again.',
    invite: 'Invite someone',
    inviteIntro:
      'Makes a link that works once. Send it yourself: WriteAloud does not send e-mail. Whoever opens it signs in and confirms.',
    inviteName: 'Name to recognize them',
    inviteNameExample: 'Research assistant 1',
    validFor: 'Valid for',
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    makeLink: 'Make link',
    linkFor: (name: string) => `Invitation link for ${name}`,
    linkOnce:
      'Copy it now: it is not shown again. Anyone who has it can use it, so send it only to that person.',
    copyLink: 'Copy link',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select the link and copy it instead.',
    pending: 'Pending invitations',
    noInvites: 'No pending invitations.',
    invitedBy: 'Invited by',
    expires: 'Valid until',
    expired: 'Expired',
    cancelInvite: 'Cancel invitation',
    cancelInviteOf: (name: string) => `Cancel the invitation of ${name}`,
  },

  log: {
    title: 'Access log',
    intro:
      'What the team did with people’s data and roles. Entries cannot be changed or erased, and never hold what a text said.',
    filter: 'Show',
    all: 'Everything',
    when: 'When',
    who: 'Who',
    what: 'What',
    about: 'About',
    byHand: 'Command line',
    noName: 'No name',
    empty: 'Nothing yet.',
    newer: 'Newer',
    older: 'Older',
    fromTo: (from: string, to: string) => `${from} → ${to}`,
    actions: {
      invite_created: 'Made an invitation',
      invite_cancelled: 'Cancelled an invitation',
      invite_accepted: 'Joined the team',
      role_changed: 'Changed a role',
      document_opened: 'Opened a text',
      document_recovered: 'Recovered a document',
      data_exported: 'Exported data',
      participant_added: 'Added a participant to a group',
      participant_removed: 'Took a participant out of a group',
    } satisfies Record<Action, string>,
  },

  access: {
    intro: 'What your account may do. An administrator can change your role; it applies at once.',
    role: 'Your role',
    permissions: {
      choose_providers: 'Choose the speech recognition and text editing services',
      view_participants: 'See participants’ texts, use and analyses, by code',
      export_data: 'Export data as CSV',
      manage_groups: 'Create study groups',
      view_costs: 'See what the services cost',
      manage_team: 'Invite people to the team and change roles',
      view_access_log: 'See who opened or exported what',
      recover_documents: 'Recover deleted documents',
      see_examples: 'See the example data',
    } satisfies Record<Permission, string>,
    allowed: 'You can',
    notAllowed: 'Administrators only',
  },
}

export type StaffMessages = typeof en
