/**
 * [NEW] SINGLE SOURCE OF TRUTH - Admin Access tree (Heading > Sub-heading > Feature > Actions).
 * Frontend ki  src/app/pages/control-panel/models/access-tree.ts  se bilkul same rakho.
 *
 * Permission ids:
 *   'data.leads.leads'          -> feature (tab) ka access
 *   'data.leads.leads#delete'   -> us feature ka ek action
 */
export interface AccessLeaf {
  id: string;
  name: string;
  acts: string[];
}
export interface AccessGroup {
  id: string;
  name: string;
  leaves: AccessLeaf[];
}
export interface AccessHeading {
  id: string;
  name: string;
  icon: string;
  groups: AccessGroup[];
}

const L = (id: string, name: string, acts: string[] = []): AccessLeaf => ({ id, name, acts });
const G = (id: string, name: string, leaves: AccessLeaf[]): AccessGroup => ({ id, name, leaves });
const H = (id: string, name: string, icon: string, groups: AccessGroup[]): AccessHeading => ({
  id,
  name,
  icon,
  groups,
});

export const ACCESS_TREE: AccessHeading[] = [
  H('todo', 'To-Do List', 'fa-list-check', [
    G('dashboard.todo', 'To-Do List', [
      L('dashboard.todo.open', 'Open Task', ['edit']),
      L('dashboard.todo.all', 'All Task', ['edit', 'delete', 'assign']),
    ]),
  ]),
  H('geo', 'Geo Location', 'fa-location-dot', [
    G('dashboard.geo', 'Geo Location', [
      L('dashboard.geo.timeline', 'Timelines', ['export']),
      L('dashboard.geo.live', 'Live Location'),
      L('dashboard.geo.route', 'Route for Day', ['export']),
    ]),
  ]),
  H('data', 'Data Management', 'fa-database', [
    G('data.contacts', 'Contacts', [
      L('data.contacts.create', 'Create Contact'),
      L('data.contacts.all', 'All Contacts', ['edit', 'delete', 'import', 'export']),
    ]),
    G('data.leads', 'Leads', [
      L('data.leads.leads', 'Leads', ['create', 'edit', 'delete', 'import', 'export', 'assign']),
    ]),
    G('data.opportunities', 'Opportunities', [
      L('data.opportunities.create', 'Create Opportunity'),
      L('data.opportunities.my', 'My Opportunity', ['edit', 'assign']),
      L('data.opportunities.today', "Today's Follow-ups", ['update']),
      L('data.opportunities.open', 'Open Opportunity', ['edit']),
      L('data.opportunities.all', 'All Opportunity', ['edit', 'delete', 'export', 'assign']),
      L('data.opportunities.backlog', 'Backlogs', ['update']),
      L('data.opportunities.calendar', 'Calendar'),
    ]),
    G('data.properties', 'Properties', [
      L('data.properties.create', 'Create Property'),
      L('data.properties.my', 'My Property', ['edit']),
      L('data.properties.today', "Today's Follow-ups", ['update']),
      L('data.properties.available', 'Available Properties', ['edit']),
      L('data.properties.all', 'All Properties', ['edit', 'delete', 'import', 'export']),
      L('data.properties.followup', 'Follow-up Properties', ['update']),
      L('data.properties.backlog', 'Backlog', ['update']),
    ]),
    G('data.projects', 'Projects', [
      L('data.projects.create', 'Create Project'),
      L('data.projects.available', 'Available Projects', ['edit']),
      L('data.projects.all', 'All Projects', ['edit', 'delete', 'export']),
      L('data.projects.rera', 'RERA', ['edit']),
      L('data.projects.hira', 'HIRA', ['edit']),
      L('data.projects.rerahira', 'RERA/HIRA Projects'),
    ]),
    G('data.sitevisit', 'Site Visit', [
      L('data.sitevisit.create', 'Create Visit'),
      L('data.sitevisit.all', 'All Visits', ['edit', 'delete', 'export']),
    ]),
  ]),
  H('marketing', 'Marketing', 'fa-bullhorn', [
    G('marketing.templates', 'Templates', [
      L('marketing.templates.create', 'Create Template'),
      L('marketing.templates.all', 'All Templates', ['edit', 'delete']),
    ]),
    G('marketing.campaigns', 'Campaign', [
      L('marketing.campaigns.audience', 'All Audience', ['create', 'edit', 'delete', 'export']),
      L('marketing.campaigns.all', 'All Campaigns', ['edit', 'delete', 'export']),
    ]),
  ]),
  H('office', 'Office Operations', 'fa-briefcase', [
    G('office.agreements', 'Agreement', [
      L('office.agreements.sold', 'Sold Agreement', ['edit', 'download']),
      L('office.agreements.rent', 'Rent Agreement', ['edit', 'download']),
    ]),
    G('office.documents', 'Documents', [
      L('office.documents.create', 'Create Document'),
      L('office.documents.all', 'All Documents', ['edit', 'delete', 'download', 'upload']),
      L('office.documents.legal', 'Legal Documents', ['download', 'upload']),
    ]),
  ]),
  H('reports', 'Reports', 'fa-chart-column', [
    G('office.reports', 'Reports', [L('office.reports.reports', 'Reports', ['export', 'download'])]),
  ]),
  H('comm', 'Communication', 'fa-comments', [
    G('comm.mailbox', 'Mailbox', [
      L('comm.mailbox.compose', 'Compose'),
      L('comm.mailbox.schedule', 'Schedule Mails', ['edit', 'delete']),
      L('comm.mailbox.delivered', 'Delivered Reports', ['export']),
    ]),
    G('comm.messages', 'Messages', [
      L('comm.messages.send', 'Send SMS'),
      L('comm.messages.schedule', 'Schedule SMS', ['edit', 'delete']),
      L('comm.messages.delivered', 'Delivered Reports', ['export']),
    ]),
  ]),
  H('control', 'Control Panel', 'fa-sliders', [
    G('control.security', 'Data Security & Audit', [
      L('control.security.rbac', 'Role-Based Access', ['edit']),
      L('control.security.backup', 'Data Backup', ['create', 'download', 'restore']),
      L('control.security.sessions', 'Active Sessions', ['terminate']),
      L('control.audit.log', 'Log History', ['export']),
    ]),
    G('control.setup', 'Setup', [
      L('control.setup.branches', 'Branches', ['create', 'edit', 'delete']),
      L('control.setup.sources', 'Sources', ['create', 'edit', 'delete']),
    ]),
  ]),
  H('admin', 'Administrator', 'fa-user-shield', [
    G('admin', 'Administrator', [
      L('admin.dashboard', 'Dashboard'),
      L('admin.employee', 'Employees', ['create', 'edit', 'delete', 'export', 'assign']),
      L('admin.attendance', 'Attendance', ['edit', 'approve', 'export']),
      L('admin.leave', 'Leave', ['approve', 'edit']),
      L('admin.payroll', 'Payroll', ['edit', 'approve', 'export', 'download']),
      L('admin.document', 'Document', ['edit', 'delete', 'download', 'upload']),
      L('admin.assist', 'Assets', ['create', 'edit', 'delete', 'assign']),
      L('admin.holidays', 'Holidays', ['create', 'edit', 'delete']),
    ]),
  ]),
];

export const ALL_LEAVES: AccessLeaf[] = ACCESS_TREE.flatMap((h) =>
  h.groups.flatMap((g) => g.leaves),
);

/** Saari valid ids: feature + feature#action */
export const ALL_ACCESS_IDS: string[] = ALL_LEAVES.flatMap((l) => [
  l.id,
  ...l.acts.map((a) => `${l.id}#${a}`),
]);

const VALID = new Set(ALL_ACCESS_IDS);

/** Invalid ids hatao; action tabhi rakho jab uska feature bhi ON ho. */
export function cleanAccess(input: unknown): string[] {
  const set = new Set((Array.isArray(input) ? input : []).filter((i) => VALID.has(i)));
  for (const id of Array.from(set)) {
    const k = id.indexOf('#');
    if (k > 0 && !set.has(id.slice(0, k))) set.delete(id);
  }
  return Array.from(set);
}
