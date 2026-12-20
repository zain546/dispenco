'use client';

import React, { useEffect, useState } from 'react';
import { Check, KeyRound, Laptop, ShieldCheck, User as UserIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/context/auth-context';
import {
  useChangePassword,
  useRevokeOtherSessions,
  useUpdateProfile,
} from '../hooks/use-settings-queries';

export function AccountSecurityView() {
  const { user, storeName } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false);

  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const revokeOtherSessions = useRevokeOtherSessions();

  useEffect(() => {
    setName(user?.name ?? '');
    setPhone(user?.phone ?? '');
  }, [user?.name, user?.phone]);

  const isProfileDirty =
    name.trim() !== (user?.name ?? '').trim() ||
    phone.trim() !== (user?.phone ?? '').trim();

  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmitPassword =
    currentPassword.length > 0 &&
    newPassword.length >= 8 &&
    newPassword === confirmPassword &&
    newPassword !== currentPassword;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    try {
      await updateProfile.mutateAsync({
        name: name.trim(),
        phone: phone.trim(),
      });
    } catch {
      /* Error feedback is displayed by useUpdateProfile onError */
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmitPassword) return;
    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      /* Error feedback is displayed by useChangePassword onError */
    }
  };

  const handleRevokeOthers = async () => {
    try {
      await revokeOtherSessions.mutateAsync();
      setRevokeConfirmOpen(false);
    } catch {
      /* Error feedback is displayed by useRevokeOtherSessions onError */
    }
  };

  return (
    <div className="space-y-6">
      {/* Personal Profile */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <UserIcon className="size-4 text-primary" />
                My Profile
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Update your display name and contact phone shown on receipts and team records.
              </CardDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="secondary" className="text-xs font-medium">
                {user?.role || 'Staff'}
              </Badge>
              {storeName && (
                <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
                  {storeName}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <form onSubmit={handleSaveProfile}>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name" className="text-xs">
                  Full Name
                </Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  minLength={2}
                  maxLength={80}
                  required
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="profile-phone" className="text-xs">
                  Phone / WhatsApp Number
                </Label>
                <Input
                  id="profile-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 03001234567"
                  maxLength={30}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email" className="text-xs">
                Email Address
              </Label>
              <Input
                id="profile-email"
                value={user?.email ?? ''}
                disabled
                className="h-9 text-xs bg-muted/40 text-muted-foreground"
              />
              <p className="text-[11px] text-muted-foreground">
                Email is used for sign-in and security notifications. Contact Dispenco support if you need to change it.
              </p>
            </div>
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-4 flex justify-end">
            <Button
              type="submit"
              size="sm"
              className="h-8.5 text-xs gap-1.5"
              disabled={!isProfileDirty || name.trim().length < 2 || updateProfile.isPending}
            >
              <Check className="size-3.5" />
              {updateProfile.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Change Password */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="size-4 text-primary" />
            Change Password
          </CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Changing your password automatically signs out all other browsers and counter terminals for your security.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleChangePassword}>
          <CardContent className="space-y-4">
            <div className="space-y-1.5 max-w-md">
              <Label htmlFor="current-password" className="text-xs">
                Current Password
              </Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
              <div className="space-y-1.5">
                <Label htmlFor="new-password" className="text-xs">
                  New Password
                </Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                  className="h-9 text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  Minimum 8 characters. Avoid reusing old or shared counter passwords.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm-password" className="text-xs">
                  Confirm New Password
                </Label>
                <Input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                  className="h-9 text-xs"
                />
                {passwordMismatch && (
                  <p className="text-[11px] text-destructive">Passwords do not match.</p>
                )}
                {newPassword.length > 0 && newPassword === currentPassword && (
                  <p className="text-[11px] text-destructive">
                    New password must differ from your current password.
                  </p>
                )}
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-border/60 pt-4 flex justify-end">
            <Button
              type="submit"
              size="sm"
              className="h-8.5 text-xs gap-1.5"
              disabled={!canSubmitPassword || changePassword.isPending}
            >
              <ShieldCheck className="size-3.5" />
              {changePassword.isPending ? 'Updating Password...' : 'Update Password'}
            </Button>
          </CardFooter>
        </form>
      </Card>

      {/* Active Sessions */}
      <Card className="rounded-2xl border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Laptop className="size-4 text-primary" />
            Active Devices &amp; Sessions
          </CardTitle>
          <CardDescription className="text-xs mt-0.5">
            Forgot to sign out on another pharmacy PC or phone? Immediately revoke all other login sessions while keeping this browser signed in.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground">
            Your current session stays active and refreshes automatically.
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8.5 text-xs border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive shrink-0"
            onClick={() => setRevokeConfirmOpen(true)}
            disabled={revokeOtherSessions.isPending}
          >
            Sign Out All Other Devices
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={revokeConfirmOpen}
        onOpenChange={setRevokeConfirmOpen}
        title="Sign out all other devices?"
        description="Every other browser, phone, or POS counter signed into your account will be logged out immediately. This browser will remain signed in."
        confirmLabel="Sign Out Other Devices"
        variant="destructive"
        isLoading={revokeOtherSessions.isPending}
        onConfirm={handleRevokeOthers}
      />
    </div>
  );
}
