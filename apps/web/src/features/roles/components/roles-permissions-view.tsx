'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Users, Shield, RefreshCw } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { getErrorMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/query-keys';
import {
  useRoles,
  useStaffUsers,
  usePermissionsCatalog,
} from '../hooks/use-roles-queries';
import { TeamMembersList } from './team-members-list';
import { RolesList } from './roles-list';

export function RolesPermissionsView() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'team' | 'roles'>('team');

  const {
    data: roles = [],
    isLoading: isRolesLoading,
    isFetching: isRolesFetching,
    error: rolesError,
  } = useRoles();
  const {
    data: users = [],
    isLoading: isUsersLoading,
    isFetching: isUsersFetching,
    error: usersError,
  } = useStaffUsers();
  const {
    data: permissionsData = null,
    isLoading: isPermsLoading,
    isFetching: isPermsFetching,
    error: permsError,
  } = usePermissionsCatalog();

  const isLoading = isRolesLoading || isUsersLoading || isPermsLoading;
  const isFetching = isRolesFetching || isUsersFetching || isPermsFetching;
  const loadError = rolesError || usersError || permsError;

  useEffect(() => {
    if (loadError) {
      toast.error('Failed to load team and role data', {
        description: getErrorMessage(loadError),
      });
    }
  }, [loadError]);

  const fetchData = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
  }, [queryClient]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Sub-Tabs & Quick Refresh */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as 'team' | 'roles')}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TabsList className="h-9 p-1 bg-muted/60 rounded-xl border border-border/70 inline-flex items-center gap-1 w-auto">
            <TabsTrigger
              value="team"
              className="gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1 text-xs font-semibold data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:border data-[state=active]:border-border/60 data-[state=active]:shadow-2xs rounded-lg transition-all cursor-pointer"
            >
              <Users className="size-3.5 text-primary shrink-0" />
              <span>Staff Members</span>
              <span className="text-micro font-bold tabular-nums px-1.5 py-0.2 rounded-full bg-muted text-muted-foreground">
                {users.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="roles"
              className="gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1 text-xs font-semibold data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:border data-[state=active]:border-border/60 data-[state=active]:shadow-2xs rounded-lg transition-all cursor-pointer"
            >
              <Shield className="size-3.5 text-primary shrink-0" />
              <span className="hidden sm:inline">Roles &amp; Permissions</span>
              <span className="sm:hidden">Roles</span>
              <span className="text-micro font-bold tabular-nums px-1.5 py-0.2 rounded-full bg-muted text-muted-foreground">
                {roles.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={isFetching}
            className="h-8.5 px-2.5 sm:px-3 gap-1.5 text-xs shadow-2xs font-semibold cursor-pointer shrink-0"
            title="Refresh team data"
          >
            <RefreshCw className={`size-3 text-primary shrink-0 ${isFetching ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>

        {/* Tab 1: Staff Members */}
        <TabsContent value="team" className="mt-0 focus-visible:outline-hidden">
          <TeamMembersList
            users={users}
            roles={roles}
            isLoading={isLoading}
            onRefresh={fetchData}
          />
        </TabsContent>

        {/* Tab 2: Roles Matrix */}
        <TabsContent value="roles" className="mt-0 focus-visible:outline-hidden">
          <RolesList
            roles={roles}
            permissionsData={permissionsData}
            isLoading={isLoading}
            onRefresh={fetchData}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
