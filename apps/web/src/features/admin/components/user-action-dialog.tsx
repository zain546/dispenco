'use client';

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUpdateUserStatus } from '../hooks/use-admin';

export interface UserActionTarget {
  user: {
    id: string;
    name: string;
    email: string;
    tenantName: string;
  };
  mode: 'deactivate' | 'activate' | 'revoke';
}

export function UserActionDialog({
  target,
  onClose,
}: {
  target: UserActionTarget | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const updateMutation = useUpdateUserStatus();

  useEffect(() => {
    if (target) {
      setReason('');
    }
  }, [target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || reason.trim().length < 3) return;

    const payload =
      target.mode === 'deactivate'
        ? { isActive: false, revokeSessions: true, reason: reason.trim() }
        : target.mode === 'activate'
          ? { isActive: true, reason: reason.trim() }
          : { revokeSessions: true, reason: reason.trim() };

    await updateMutation.mutateAsync({ userId: target.user.id, payload });
    setReason('');
    onClose();
  };

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (updateMutation.isPending) return;
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target?.mode === 'deactivate'
              ? 'Deactivate User Account'
              : target?.mode === 'activate'
                ? 'Reactivate User Account'
                : 'Revoke Active Sessions'}
          </DialogTitle>
          <DialogDescription>
            {target && (
              <>
                Target: <span className="font-medium text-foreground">{target.user.name}</span> (
                {target.user.email}) in {target.user.tenantName}.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="user-action-reason">Audit Reason (required)</Label>
            <Textarea
              id="user-action-reason"
              placeholder="e.g. Owner reported compromised password via support"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              minLength={3}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={updateMutation.isPending}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={target?.mode === 'deactivate' ? 'destructive' : 'default'}
              disabled={updateMutation.isPending || reason.trim().length < 3}
            >
              {updateMutation.isPending ? 'Saving...' : 'Confirm'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
