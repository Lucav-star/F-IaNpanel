import React, { useEffect, useState } from 'react';
import { Shield, Server, KeyRound, Users, AlertTriangle } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import type { User } from '../types';

interface ServerInfo {
  appName: string;
  version: string;
  platform: string;
  nodeVersion: string;
  port: number;
  publicUrl: string | null;
  railwayDomain: string | null;
  ephemeralWarning: string;
  limits: {
    maxUploadSizeMb: number;
    maxProjectsPerUser: number;
    maxTotalProcesses: number;
    apiPortRange: string;
  };
}

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    void apiFetch<ServerInfo>('/api/settings/server').then(setServerInfo).catch(() => null);
    if (user?.role === 'owner' || user?.role === 'admin') {
      void apiFetch<{ users: User[] }>('/api/auth/users').then((r) => setUsers(r.users)).catch(() => null);
    }
  }, [user?.role]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, email }),
      });
      await refreshUser();
      toast('Profile updated', 'success');
    } catch (err) {
      toast('Update failed', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password updated successfully', 'success');
    } catch (err) {
      toast('Password update failed', 'error', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <div className="flex items-center gap-2.5 mb-4">
            <Shield className="w-4 h-4 text-tinta-900" />
            <h3 className="font-display font-semibold text-base text-tinta-900">Account Profile</h3>
          </div>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <Input label="Display Name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            <Input label="Email Address" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Button type="submit" variant="gold">Save Profile</Button>
          </form>
        </Card>

        <Card>
          <div className="flex items-center gap-2.5 mb-4">
            <KeyRound className="w-4 h-4 text-tinta-900" />
            <h3 className="font-display font-semibold text-base text-tinta-900">Change Password</h3>
          </div>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            <Input
              label="Current Password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              label="New Password (min 8 chars)"
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="secondary">Update Password</Button>
          </form>
        </Card>
      </div>

      {serverInfo && (
        <Card className="space-y-4">
          <div className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-tinta-900" />
            <h3 className="font-display font-semibold text-base text-tinta-900">Server & Railway Runtime</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
              <p className="text-sogan">Version</p>
              <p className="font-mono text-tinta-900 mt-0.5">{serverInfo.appName} v{serverInfo.version}</p>
            </div>
            <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
              <p className="text-sogan">Node.js Runtime</p>
              <p className="font-mono text-tinta-900 mt-0.5">{serverInfo.nodeVersion}</p>
            </div>
            <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
              <p className="text-sogan">Listening Port</p>
              <p className="font-mono text-sogan mt-0.5">{serverInfo.port}</p>
            </div>
            <div className="p-3 rounded-xl bg-cream-100 border-2 border-tinta-900">
              <p className="text-sogan">API Port Range</p>
              <p className="font-mono text-tinta-900 mt-0.5">{serverInfo.limits.apiPortRange}</p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FEF3C7] border-2 border-tinta-900 text-xs text-tinta-900 font-medium shadow-brutal-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-sogan" />
            <p>{serverInfo.ephemeralWarning}</p>
          </div>
        </Card>
      )}

      {(user?.role === 'owner' || user?.role === 'admin') && users.length > 0 && (
        <Card>
          <div className="flex items-center gap-2.5 mb-4">
            <Users className="w-4 h-4 text-tinta-900" />
            <h3 className="font-display font-semibold text-base text-tinta-900">User Management (RBAC)</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-sogan border-b border-tinta-900/20">
                <tr>
                  <th className="py-2 pr-4 font-medium">Username</th>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tinta-900/15">
                {users.map((u) => (
                  <tr key={u.id} className="text-tinta-800">
                    <td className="py-2.5 pr-4 font-medium text-tinta-900">{u.username}</td>
                    <td className="py-2.5 pr-4 text-tinta-700">{u.email}</td>
                    <td className="py-2.5 pr-4 uppercase text-[10px] tracking-wider text-tinta-900">{u.role}</td>
                    <td className="py-2.5 text-pandan">{u.isActive ? 'Active' : 'Disabled'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
