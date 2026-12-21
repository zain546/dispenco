'use client';

import React, { useState } from 'react';
import {
  useNotifications,
  useMarkNotificationRead,
  useMarkAllNotificationsRead,
  useTriggerInventoryScan,
} from '@/features/notifications/hooks/use-notifications-queries';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Bell,
  CheckCheck,
  AlertTriangle,
  Info,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);

  const { data: notificationsRes } = useNotifications();
  const markAsReadMutation = useMarkNotificationRead();
  const markAllAsReadMutation = useMarkAllNotificationsRead();
  const triggerScanMutation = useTriggerInventoryScan();

  const notifications = notificationsRes?.success ? notificationsRes.data || [] : [];
  const unreadCount = notificationsRes?.success ? notificationsRes.unreadCount || 0 : 0;

  const handleMarkAsRead = async (id: string) => {
    try {
      await markAsReadMutation.mutateAsync(id);
    } catch {
      toast.error('Failed to mark notification as read');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await markAllAsReadMutation.mutateAsync();
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const handleManualScan = async () => {
    try {
      await triggerScanMutation.mutateAsync();
      toast.success('Inventory alert scan completed successfully');
    } catch {
      toast.error('Failed to trigger inventory scan');
    }
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        className="relative size-8.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 cursor-pointer"
        title="Notifications"
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center pointer-events-none">
            {/* Blinking outer radar ping */}
            <span className="absolute inline-flex size-4.5 rounded-full bg-red-500 opacity-75 animate-ping" />
            {/* Crisp white text badge with blinking pulse */}
            <span className="relative flex min-w-4.5 h-4.5 px-1 items-center justify-center rounded-full bg-red-600 text-[10px] font-bold text-white shadow-sm ring-2 ring-background animate-pulse">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          </span>
        )}
      </Button>

      {isOpen && (
        <>
          {/* Backdrop overlay */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          {/* Dropdown Panel - Firmly anchored right beneath notification bell, responsive full-width card */}
          <div className="absolute -right-8 sm:right-0 mt-2 z-50 w-[min(380px,calc(100vw-1.5rem))] sm:w-[380px] rounded-2xl border border-border/80 bg-popover shadow-2xl overflow-hidden font-sans">
            <div className="flex items-center justify-between gap-2 p-3 border-b border-border/70 bg-muted/40">
              <div className="flex items-center gap-1.5 min-w-0">
                <Bell className="size-4 text-primary shrink-0" />
                <span className="text-sm font-bold text-foreground truncate">Notifications</span>
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="text-micro h-4 px-1.5 font-bold text-white bg-red-600 shrink-0">
                    {unreadCount} Unread
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleManualScan}
                  disabled={triggerScanMutation.isPending}
                  title="Run Low-Stock Scan"
                  className="size-7 text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`size-3.5 ${triggerScanMutation.isPending ? 'animate-spin' : ''}`} />
                </Button>
                {unreadCount > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleMarkAllAsRead}
                    className="h-7 px-2 text-xs gap-1 font-semibold text-primary hover:text-primary hover:bg-primary/10 shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <CheckCheck className="size-3.5 shrink-0" />
                    <span>Mark all read</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-border/60">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground space-y-1">
                  <Info className="size-6 text-muted-foreground/50 mx-auto" />
                  <p className="font-medium">No notifications</p>
                  <p className="text-xs">You're all caught up!</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    onClick={() => !n.read && handleMarkAsRead(n.id)}
                    className={`p-3 text-xs transition-colors flex gap-3 cursor-pointer ${
                      n.read ? 'bg-background hover:bg-muted/40' : 'bg-primary/5 hover:bg-primary/10 font-medium'
                    }`}
                  >
                    <div className="shrink-0 mt-0.5">
                      {n.type === 'LOW_STOCK' ? (
                        <div className="size-6 rounded-full bg-warning/15 flex items-center justify-center text-warning">
                          <AlertTriangle className="size-3.5" />
                        </div>
                      ) : (
                        <div className="size-6 rounded-full bg-primary/15 flex items-center justify-center text-primary">
                          <Info className="size-3.5" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1 min-w-0 flex-1">
                      <p className="text-foreground leading-relaxed text-xs">{n.message}</p>
                      <div className="flex items-center gap-1 text-micro text-muted-foreground">
                        <Clock className="size-3" />
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
