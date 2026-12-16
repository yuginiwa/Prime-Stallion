'use client';

import { usePathname } from 'next/navigation';
import { WorkspaceShell, type WorkspaceNavItem } from '@/components/WorkspaceShell';
import type { UserProfile } from '@/domain/cashflow';

export function PmShell({
  profile,
  mfaEnrolled,
  children,
}: {
  profile: UserProfile;
  mfaEnrolled: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const match = /^\/pm\/([0-9a-f-]{36})(?:\/|$)/i.exec(pathname);
  const activeProjectId = match?.[1] ?? null;

  const topNav: WorkspaceNavItem[] = activeProjectId
    ? [
        { href: '/pm', label: 'Portfolio', exact: true },
        { href: `/pm/${activeProjectId}/schedule`, label: 'Schedule' },
        { href: `/pm/${activeProjectId}/diary`, label: 'Site Diary' },
        { href: `/pm/${activeProjectId}/commercial`, label: 'Commercial' },
        { href: `/pm/${activeProjectId}/reports`, label: 'Reports' },
      ]
    : [
        { href: '/pm', label: 'Portfolio', exact: true },
        { href: '/pm/new', label: '+ New Project' },
      ];

  const subNav: WorkspaceNavItem[] = activeProjectId
    ? [
        { href: `/pm/${activeProjectId}`, label: 'Overview', exact: true },
        { href: `/pm/${activeProjectId}/schedule`, label: 'Schedule & Gantt' },
        { href: `/pm/${activeProjectId}/diary`, label: 'Site Diary' },
        { href: `/pm/${activeProjectId}/issues`, label: 'Issues & Materials' },
        { href: `/pm/${activeProjectId}/commercial`, label: 'Commercial & Billing' },
        { href: `/pm/${activeProjectId}/files`, label: 'Drawings & Files' },
        { href: `/pm/${activeProjectId}/reports`, label: 'Client Reports' },
        { href: `/pm/${activeProjectId}/turnover`, label: 'Turnover & Warranty' },
      ]
    : [];

  return (
    <WorkspaceShell
      toolName="Projects"
      toolHref="/pm"
      toolIcon="projects"
      navItems={topNav}
      subNavItems={subNav}
      navLabel="Project management navigation"
      subNavLabel="Project workspace sections"
      fullName={profile.full_name}
      role={profile.role}
      mfaEnrolled={mfaEnrolled}
    >
      {children}
    </WorkspaceShell>
  );
}
