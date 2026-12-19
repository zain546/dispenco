import type { Metadata } from 'next';
import React from 'react';
import { AdminShell } from '@/features/admin/components/admin-shell';

export const metadata: Metadata = {
  title: {
    default: 'Founder Admin',
    template: '%s | Founder Admin | Dispenco',
  },
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
