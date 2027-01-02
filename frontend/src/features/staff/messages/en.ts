import type { Permission } from '../access'
import type { PartId } from '../tabs'

// Texts of the staff area, loaded with it. fr.ts and pt.ts follow this shape: TypeScript flags a
// missing text and messages.test.ts an empty one.

export const en = {
  title: 'Research',
  parts: {
    overview: 'Overview',
    people: 'People',
    groups: 'Groups',
    active: 'Active',
    deleted: 'Deleted',
    costs: 'Summary',
    days: 'Day by day',
    members: 'Members',
  } satisfies Record<PartId, string>,

  examples: {
    study: {
      title: 'Example data',
      note: 'An invented study, to look at only. Nothing here comes from a participant, and opening or downloading it is not logged.',
      showReal: 'Show the real study',
      real: 'Real study',
      show: 'Show the example data',
    },
    team: {
      title: 'Example team',
      note: 'An invented team, to try things out: invite, follow the link, change roles, remove. It stays in this browser, touches nobody’s account, and starts again tomorrow.',
      showReal: 'Show the real team',
      real: 'Real team',
      show: 'Show the example team',
      restart: 'Start again',
    },
  },

  common: {
    loading: 'Loading…',
    failed: 'Could not load this. Check your connection and try again.',
    missing: 'This does not exist, or it is no longer available.',
    retry: 'Try again',
    cancel: 'Cancel',
    timeZone: (zone: string) =>
      `Times are in the ${zone} time zone. It can be changed in your profile.`,
  },

  team: {
    members: 'Team',
    name: 'Name',
    role: 'Role',
    you: '(you)',
    noName: 'No name',
    remove: 'Remove',
    removeName: (name: string) => `Remove ${name}`,
    removeConfirm: (name: string) =>
      `Remove ${name} from the team? They become a participant again: they keep their documents, which count in the study’s data from then on.`,
    lastAdmin:
      'This is the only administrator. Make someone else an administrator first, then try again.',
    changeFailed: 'That could not be done. Try again.',
    invite: 'Invite someone',
    inviteIntro: 'The person signs in and confirms before joining the team.',
    inviteName: 'Name to recognize them',
    inviteNameExample: 'Research assistant 1',
    validFor: 'Valid for',
    days: (n: number) => (n === 1 ? '1 day' : `${n} days`),
    makeLink: 'Make link',
    linkFor: (name: string) => `Invitation link for ${name}`,
    linkOnce:
      'Copy it now: it is not shown again. Anyone who has it can use it, so send it only to that person.',
    linkExample:
      'An example link: open it in this browser to follow the invitation as that person would.',
    copyLink: 'Copy link',
    copied: 'Copied',
    copyFailed: 'Could not copy. Select the link and copy it instead.',
    expired: 'Expired',
    cancelInvite: 'Cancel invitation',
    status: 'Status',
    active: 'On the team',
    invited: 'Invitation pending',
    validUntil: (when: string) => `Valid until ${when}`,
    invitedBy: (name: string) => `Invited by ${name}`,
    lastSignIn: 'Last sign-in',
    close: 'Close',
    done: 'Done',
    how: 'How to invite',
    byLink: 'By link',
    byEmail: 'By e-mail',
    linkIntro: 'Makes a link that works once, for you to send yourself.',
    email: 'E-mail',
    emailExample: 'name@example.com',
    sendEmail: 'Send invitation',
    emailSoon: 'Sending by e-mail does not work yet. For now, invite by link.',
    editName: (name: string) => `Edit ${name}`,
    roleNote: 'A new role applies at once.',
    save: 'Save',
    back: 'Back',
    removeFromTeam: 'Remove from the team',
    cancelInviteConfirm: 'Cancel this invitation? Its link stops working.',
    filters: 'Filters',
    search: 'Search',
    searchExample: 'Name',
    anyRole: 'Any role',
    anyStatus: 'Any status',
    clear: 'Clear filters',
    nobody: 'Nobody matches these filters.',
    sortBy: (column: string) => `Sort by ${column}`,
  },

  access: {
    intro: 'What your account may do. An administrator can change your role; it applies at once.',
    // Choosing the services has no place in the area for now, so it is not listed.
    permissions: {
      view_participants: 'See participants’ texts, use and analyses, by code',
      export_data: 'Export data as CSV',
      manage_groups: 'Create study groups',
      view_costs: 'See what the services cost',
      manage_team: 'Invite people to the team and change roles',
      recover_documents: 'Recover deleted documents',
      see_examples: 'See the example data',
    } satisfies Record<Exclude<Permission, 'choose_providers'>, string>,
    allowed: 'You can',
    notAllowed: 'Administrators only',
  },
}

export type StaffMessages = typeof en
