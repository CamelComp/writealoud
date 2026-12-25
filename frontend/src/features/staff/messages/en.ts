import type { Permission } from '../access'

// Texts of the staff area, loaded with it. fr.ts and pt.ts follow this shape: TypeScript flags a
// missing text and messages.test.ts an empty one.

export const en = {
  title: 'Research',
  tabsLabel: 'Research area',
  tabs: {
    access: 'Your access',
  },

  access: {
    intro: 'What your account may do. An administrator can change your role; it applies at once.',
    role: 'Your role',
    permissions: {
      choose_providers: 'Choose the speech recognition and text editing services, in Settings',
      view_participants: 'See participants’ texts, use and analyses, by code',
      export_data: 'Export data as CSV',
      manage_groups: 'Create study groups',
      view_costs: 'See what the services cost',
      manage_team: 'Invite people to the team and change roles',
      view_access_log: 'See who opened or exported what',
      recover_documents: 'Recover deleted documents',
    } satisfies Record<Permission, string>,
    allowed: 'You can',
    notAllowed: 'Administrators only',
  },
}

export type StaffMessages = typeof en
