'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ProtectedRoute } from '@/features/auth/components/protected-route';
import { SignOutDialog } from '@/features/auth/components/sign-out-dialog';
import { useSignOutConfirmation } from '@/features/auth/hooks/use-sign-out-confirmation';
import { DispencoMark } from '@/components/brand/dispenco-mark';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { PrivacyProvider } from '@/context/privacy-context';
import { useAuth } from '@/context/auth-context';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { name: 'Overview', href: '/admin', icon: LayoutDashboard, exact: true },
  { name: 'Tenants & Plans', href: '/admin/tenants', icon: Building2, exact: false },
  { name: 'Users', href: '/admin/users', icon: Users, exact: false },
  { name: 'Billing & Webhooks', href: '/admin/billing', icon: CreditCard, exact: false },
  { name: 'System & Audit', href: '/admin/system', icon: Activity, exact: false },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { requestSignOut, dialogProps } = useSignOutConfirmation(logout);

  const initials = (user?.name || 'FA')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const renderNav = (inMobile = false) => (
    <nav className="flex flex-col gap-1">
      {ADMIN_NAV.map((item) => {
        const Icon = item.icon;
        const isActive = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => inMobile && setMobileOpen(false)}
            className={cn(
              'flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors',
              isActive
                ? 'bg-primary/15 text-primary border border-primary/25 font-semibold dark:bg-white/[0.08] dark:text-white dark:border-white/10'
                : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground border border-transparent',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <ProtectedRoute>
      <PrivacyProvider>
        <div className="flex h-screen w-full overflow-hidden bg-background">
          {/* Desktop Admin Sidebar */}
          <aside className="hidden lg:flex w-64 h-full bg-sidebar text-sidebar-foreground border-r border-sidebar-border flex-col justify-between p-4 shrink-0">
            <div className="flex flex-col gap-5 min-h-0 flex-1">
              <div className="pb-3.5 border-b border-sidebar-border flex items-center justify-between gap-2 shrink-0">
                <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
                  <DispencoMark className="size-9 rounded-xl shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base font-bold tracking-tight text-primary leading-none">
                        Dispenco
                      </span>
                      <Badge
                        variant="secondary"
                        className="text-[10px] px-1.5 py-0 h-4 font-semibold"
                      >
                        Admin
                      </Badge>
                    </div>
                    <span className="text-[11px] text-muted-foreground block mt-0.5 truncate">
                      Founder Console
                    </span>
                  </div>
                </Link>
              </div>

              <div className="overflow-y-auto flex-1">{renderNav(false)}</div>
            </div>

            <div className="pt-3 border-t border-sidebar-border space-y-2.5 shrink-0">
              <Button
                variant="outline"
                size="sm"
                asChild
                className="w-full justify-start gap-2 text-xs h-8"
              >
                <Link href="/dashboard">
                  <ArrowLeft className="size-3.5" />
                  <span>Back to Pharmacy App</span>
                </Link>
              </Button>

              <div className="flex items-center gap-2.5 px-1.5 pt-1">
                <Avatar className="size-8 border border-border/60 shrink-0">
                  <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
                </Avatar>
                <div className="text-xs min-w-0 flex-1">
                  <div className="font-medium truncate">{user?.name || 'Founder'}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{user?.email}</div>
                </div>
              </div>

              <Button
                variant="ghost"
                onClick={requestSignOut}
                className="w-full justify-start gap-2 text-xs font-medium text-destructive hover:bg-destructive/10 hover:text-destructive h-8 px-2.5"
              >
                <LogOut className="size-3.5" />
                <span>Sign Out</span>
              </Button>
            </div>
          </aside>

          {/* Main Admin Workspace */}
          <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden">
            <header className="h-14 bg-background/80 backdrop-blur-md border-b border-border/70 flex items-center justify-between px-4 sm:px-6 shrink-0 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
                  <SheetTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon"
                      className="lg:hidden size-8.5 rounded-lg shrink-0"
                      aria-label="Open Admin Menu"
                    >
                      <Menu className="size-4" />
                    </Button>
                  </SheetTrigger>
                  <SheetContent
                    side="left"
                    className="w-72 p-4 flex flex-col justify-between bg-sidebar text-sidebar-foreground"
                  >
                    <div className="space-y-4">
                      <SheetHeader className="p-0 pb-3 border-b border-sidebar-border text-left">
                        <SheetTitle className="flex items-center gap-2.5">
                          <DispencoMark className="size-8 rounded-xl" />
                          <span>Dispenco Admin</span>
                        </SheetTitle>
                      </SheetHeader>
                      {renderNav(true)}
                    </div>
                    <div className="pt-3 border-t border-sidebar-border space-y-2.5">
                      <Button variant="outline" size="sm" asChild className="w-full justify-start gap-2 text-xs">
                        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
                          <ArrowLeft className="size-3.5" />
                          <span>Back to Pharmacy App</span>
                        </Link>
                      </Button>
                      <div className="flex items-center gap-2.5 px-1.5 pt-1">
                        <Avatar className="size-8 border border-border/60 shrink-0">
                          <AvatarFallback className="text-xs font-semibold">{initials}</AvatarFallback>
                        </Avatar>
                        <div className="text-xs min-w-0 flex-1">
                          <div className="font-medium truncate">{user?.name || 'Founder'}</div>
                          <div className="text-[11px] text-muted-foreground truncate">{user?.email}</div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={requestSignOut}
                        className="w-full justify-start gap-2 text-xs text-destructive hover:bg-destructive/10"
                      >
                        <LogOut className="size-3.5" />
                        <span>Sign Out</span>
                      </Button>
                    </div>
                  </SheetContent>
                </Sheet>

                <div className="flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                  <ShieldCheck className="size-4 text-primary shrink-0" />
                  <span className="font-medium text-foreground truncate">
                    Platform Administration
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ThemeToggle />
              </div>
            </header>

            <main className="flex-1 min-h-0 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto overflow-y-auto">
              {children}
            </main>
          </div>
        </div>
        <SignOutDialog {...dialogProps} />
      </PrivacyProvider>
    </ProtectedRoute>
  );
}
