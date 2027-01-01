-- =============================================================
-- AUSTRC Shared/Core RBAC Baseline Seed (IDEMPOTENT)
-- PostgreSQL only. Safe to re-run without duplicating rows.
-- Run manually AFTER reviewing:
--   psql "$DATABASE_URL" -f database/seeds/shared_rbac_seed.sql
-- =============================================================

INSERT INTO core_roles (role_key, role_name, module_scope, description, status)
VALUES
  ('SUPER_ADMIN',     'Super Administrator',      'GLOBAL',         'Full platform access across all modules and infrastructure.', 'ACTIVE'),
  ('ADMIN',           'Club Administrator',       'GLOBAL',         'Manages club operations, users, panels, and communications.', 'ACTIVE'),
  ('EXECUTIVE_LEAD',  'Executive Panel Lead',     'ADMINISTRATION', 'Leads executive panels, memberships, certificates, and tasks.', 'ACTIVE'),
  ('EVENT_MANAGER',   'Event Manager',            'EVENT',          'Manages events, segments, registrations, attendance, and results.', 'ACTIVE'),
  ('EVENT_STAFF',     'Event Staff',              'EVENT',          'Operates QR scanning, check-in, and event service distribution.', 'ACTIVE'),
  ('MEMBER',          'Official Club Member',     'GLOBAL',         'Authenticated official AUSTRC club member.', 'ACTIVE'),
  ('PARTICIPANT',     'Event Participant',        'EVENT',          'Participant portal access for registered events.', 'ACTIVE')
ON CONFLICT (role_key) DO NOTHING;

INSERT INTO core_permissions (permission_key, permission_name, module_scope, description)
VALUES
  -- Shared / Core
  ('users.read',          'View Users',                'SHARED',         'List and inspect system user accounts.'),
  ('users.manage',        'Manage Users',              'SHARED',         'Create, update, and suspend system user accounts.'),
  ('members.read',        'View Official Members',     'SHARED',         'View official AUSTRC member directory.'),
  ('members.manage',      'Manage Official Members',   'SHARED',         'Create, update, and link official club member records.'),
  ('rbac.manage',         'Manage Roles & Permissions','SHARED',         'Manage roles, permissions, and user role assignments.'),
  ('files.read',          'View Files',                'SHARED',         'List and download shared uploaded files.'),
  ('files.upload',        'Upload Files',              'SHARED',         'Upload files into shared storage.'),
  ('files.delete',        'Delete Files',              'SHARED',         'Soft-delete unreferenced files in shared storage.'),
  ('documents.read',      'View Documents',            'SHARED',         'View document templates and generated documents.'),
  ('documents.manage',    'Manage Document Templates', 'SHARED',         'Create and edit document templates.'),
  ('documents.generate',  'Generate Documents',        'SHARED',         'Generate PDFs/documents from templates.'),
  ('email.read',          'View Email Center',         'SHARED',         'View email templates, queue, and delivery attempts.'),
  ('email.manage',        'Manage Email Templates',    'SHARED',         'Create and edit email templates.'),
  ('email.send',          'Send / Retry Emails',       'SHARED',         'Queue emails and trigger retries.'),
  ('audit.read',          'View Audit Logs',           'SHARED',         'Read system-wide audit logs.'),

  -- Administration module
  ('admin.panels.manage',        'Manage Executive Panels',     'ADMINISTRATION', 'Create/update panel terms, positions, and teams.'),
  ('admin.memberships.manage',   'Manage Panel Memberships',    'ADMINISTRATION', 'Assign, end, or void executive panel memberships.'),
  ('admin.certificates.manage',  'Manage Executive Certificates','ADMINISTRATION','Create and advance executive panel certificates.'),
  ('admin.forms.manage',         'Manage Admin Forms',          'ADMINISTRATION', 'Create and publish dynamic administration forms.'),
  ('admin.applications.review',  'Review Applications',         'ADMINISTRATION', 'Review submissions and transition application statuses.'),
  ('admin.tasks.manage',         'Manage Tasks',                'ADMINISTRATION', 'Create, assign, and review tasks.'),
  ('admin.campaigns.manage',     'Manage Email Campaigns',      'ADMINISTRATION', 'Create and send bulk email campaigns.'),

  -- Event module
  ('event.events.manage',        'Manage Events',               'EVENT', 'Create, update, publish, and close events and segments.'),
  ('event.registrations.manage', 'Manage Registrations',        'EVENT', 'Review and update event registrations.'),
  ('event.qr.operate',           'Operate QR Services',         'EVENT', 'Scan QR codes and distribute event services.'),
  ('event.attendance.operate',   'Operate Attendance',          'EVENT', 'Check participants in/out of event sessions.'),
  ('event.results.manage',       'Manage Results',              'EVENT', 'Enter, revise, and publish event results.'),
  ('event.certificates.manage',  'Manage Event Certificates',   'EVENT', 'Evaluate eligibility and issue event certificates.')
ON CONFLICT (permission_key) DO NOTHING;

-- Grant ADMIN all non-destructive operational permissions (everything except rbac.manage stays optional — here we grant all listed).
INSERT INTO core_role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM core_roles r
CROSS JOIN core_permissions p
WHERE r.role_key IN ('SUPER_ADMIN', 'ADMIN')
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- EXECUTIVE_LEAD permissions
INSERT INTO core_role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM core_roles r
JOIN core_permissions p ON p.permission_key IN (
  'members.read', 'files.read', 'files.upload',
  'documents.read', 'documents.generate',
  'email.read', 'email.send',
  'admin.panels.manage', 'admin.memberships.manage', 'admin.certificates.manage',
  'admin.forms.manage', 'admin.applications.review', 'admin.tasks.manage', 'admin.campaigns.manage'
)
WHERE r.role_key = 'EXECUTIVE_LEAD'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- EVENT_MANAGER permissions
INSERT INTO core_role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM core_roles r
JOIN core_permissions p ON p.permission_key IN (
  'files.read', 'files.upload',
  'documents.read', 'documents.generate',
  'email.read', 'email.send',
  'event.events.manage', 'event.registrations.manage', 'event.qr.operate',
  'event.attendance.operate', 'event.results.manage', 'event.certificates.manage'
)
WHERE r.role_key = 'EVENT_MANAGER'
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- EVENT_STAFF permissions
INSERT INTO core_role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM core_roles r
JOIN core_permissions p ON p.permission_key IN (
  'event.qr.operate', 'event.attendance.operate'
)
WHERE r.role_key = 'EVENT_STAFF'
ON CONFLICT (role_id, permission_id) DO NOTHING;
