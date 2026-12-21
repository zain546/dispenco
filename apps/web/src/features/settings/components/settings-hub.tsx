'use client';

import React, { useMemo, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  CreditCard,
  Key,
  Percent,
  Settings,
  Store,
  UserCog,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { usePermissions } from '@/hooks/use-permissions';
import { RolesPermissionsView } from '@/features/roles/components/roles-permissions-view';
import { IntegrationsHub } from '@/features/integrations/components/integrations-hub';
import { BillingView } from './billing-view';
import { StorePosSettingsView } from './store-pos-settings-view';
import { TaxRatesView } from './tax-rates-view';
import { AccountSecurityView } from './account-security-view';

type SettingsTabId = 'store' | 'taxes' | 'team' | 'billing' | 'integrations' | 'account';

interface SettingsNavItem {
  id: SettingsTabId;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ElementType;
  group: 'Pharmacy' | 'Organization' | 'Personal' | 'Advanced';
  visible: boolean;
}

export function SettingsHub() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    canManageSettings,
    canManageBilling,
    canManageStaff,
    canManageRoles,
  } = usePermissions();

  const navItems = useMemo<SettingsNavItem[]>(
    () =>
      [
        {
          id: 'store' as const,
          label: 'Store & POS Printer',
          shortLabel: 'Store & POS',
          description: 'Branch info, receipt footer, expiry & printer',
          icon: Store,
          group: 'Pharmacy' as const,
          visible: canManageSettings,
        },
        {
          id: 'taxes' as const,
          label: 'Tax Rates',
          shortLabel: 'Taxes',
          description: 'GST & exempt medicine profiles',
          icon: Percent,
          group: 'Pharmacy' as const,
          visible: canManageSettings,
        },
        {
          id: 'team' as const,
          label: 'Team & Roles',
          shortLabel: 'Team',
          description: 'Staff accounts and RBAC matrix',
          icon: Users,
          group: 'Organization' as const,
          visible: canManageStaff || canManageRoles,
        },
        {
          id: 'billing' as const,
          label: 'Billing & Plan',
          shortLabel: 'Billing',
          description: 'Subscription, Safepay & invoices',
          icon: CreditCard,
          group: 'Organization' as const,
          visible: canManageBilling,
        },
        {
          id: 'integrations' as const,
          label: 'Developer API',
          shortLabel: 'API',
          description: 'API keys and REST documentation',
          icon: Key,
          group: 'Advanced' as const,
          visible: canManageSettings,
        },
        {
          id: 'account' as const,
          label: 'My Account & Security',
          shortLabel: 'Account',
          description: 'Profile, password & active sessions',
          icon: UserCog,
          group: 'Personal' as const,
          visible: true,
        },
      ].filter((item) => item.visible),
    [canManageSettings, canManageBilling, canManageStaff, canManageRoles],
  );

  const visibleIds = useMemo(() => new Set(navItems.map((i) => i.id)), [navItems]);
  const defaultTab: SettingsTabId = navItems[0]?.id ?? 'account';
  const tabParam = searchParams.get('tab') as SettingsTabId | null;

  const [activeTab, setActiveTab] = useState<SettingsTabId>(() =>
    tabParam && visibleIds.has(tabParam) ? tabParam : defaultTab,
  );

  useEffect(() => {
    if (tabParam && visibleIds.has(tabParam)) {
      setActiveTab(tabParam);
    } else if (!visibleIds.has(activeTab)) {
      setActiveTab(defaultTab);
    }
  }, [tabParam, visibleIds, activeTab, defaultTab]);

  const handleTabChange = (nextTab: SettingsTabId) => {
    setActiveTab(nextTab);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', nextTab);
    router.replace(`/settings?${params.toString()}`);
  };

  const groups: Array<'Pharmacy' | 'Organization' | 'Personal' | 'Advanced'> = [
    'Pharmacy',
    'Organization',
    'Personal',
    'Advanced',
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="border-b border-border/70 pb-4">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
          <Settings className="size-5 sm:size-6 text-primary shrink-0" aria-hidden="true" />
          <span>Settings &amp; Organization</span>
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-1 max-w-2xl">
          Manage branches, receipts, tax profiles, team access, billing, and account security.
        </p>
      </div>

      {/* Mobile / Tablet Horizontal Scrollable Section Pills */}
      <nav
        aria-label="Settings sections"
        className="flex lg:hidden items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-none"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleTabChange(item.id)}
              className={cn(
                'inline-flex items-center gap-1.5 min-h-9 px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 border transition-colors cursor-pointer',
                isActive
                  ? 'bg-primary/12 text-primary border-primary/25 font-semibold dark:bg-white/[0.08] dark:text-white dark:border-white/15'
                  : 'bg-card/60 text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/40',
              )}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop 2-Column Minimalist Navigation + Content */}
      <div className="flex flex-col lg:flex-row gap-6 xl:gap-8 items-start">
        <aside
          aria-label="Settings sections"
          className="hidden lg:block w-56 shrink-0 sticky top-4 space-y-5"
        >
          {groups.map((groupName) => {
            const groupItems = navItems.filter((item) => item.group === groupName);
            if (groupItems.length === 0) return null;

            return (
              <div key={groupName} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/65 px-3 pb-1 select-none">
                  {groupName}
                </div>
                <div className="flex flex-col gap-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => handleTabChange(item.id)}
                        className={cn(
                          'w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl transition-colors cursor-pointer border text-xs',
                          isActive
                            ? 'bg-primary/10 text-primary font-semibold border-primary/20 dark:bg-white/[0.07] dark:text-white dark:border-white/12'
                            : 'text-muted-foreground font-medium hover:text-foreground hover:bg-muted/50 border-transparent',
                        )}
                      >
                        <Icon
                          className={cn(
                            'size-4 shrink-0',
                            isActive ? 'text-primary dark:text-white' : 'text-muted-foreground/80',
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        <div className="flex-1 min-w-0 w-full">
          {activeTab === 'store' && <StorePosSettingsView />}
          {activeTab === 'taxes' && <TaxRatesView />}
          {activeTab === 'team' && <RolesPermissionsView />}
          {activeTab === 'billing' && <BillingView />}
          {activeTab === 'integrations' && <IntegrationsHub />}
          {activeTab === 'account' && <AccountSecurityView />}
        </div>
      </div>
    </div>
  );
}
