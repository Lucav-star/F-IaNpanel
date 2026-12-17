import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, User, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { GununganEmblem } from '../components/ui/JawaSvgs';

export function LoginPage() {
  const { login, register, needsSetup, allowPublicRegistration } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState<'login' | 'register'>(needsSetup ? 'register' : 'login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSetupMode = needsSetup || mode === 'register';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (isSetupMode) {
        await register({ username, email, password, displayName: displayName || username });
        toast(needsSetup ? 'Akun Owner berhasil dibuat' : 'Akun berhasil dibuat', 'success');
      } else {
        await login(username, password);
        toast('Sugeng rawuh!', 'success');
      }
    } catch (err) {
      toast('Autentikasi gagal', 'error', err instanceof Error ? err.message : 'Periksa kembali kredensial Anda');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-[430px] bg-cream-50 rounded-2xl border-[3px] border-tinta-900 shadow-brutal-lg overflow-hidden relative z-10"
      >
        <div className="batik-stripe w-full" />

        <div className="p-8">
          <div className="flex flex-col items-center text-center mb-7">
            <GununganEmblem className="w-20 h-24 mb-2" />
            <h1 className="font-display font-bold text-2xl text-tinta-900 tracking-tight">F-IaNpanel</h1>
            <p className="font-aksara text-sm text-sogan font-semibold mt-1">ꦱꦸꦒꦼꦁ ꦫꦮꦸꦃ — ꦥꦤꦼꦭ꧀ ꦗꦮ</p>
            <p className="text-xs text-tinta-700 font-medium mt-2">
              {needsSetup
                ? 'Setup Awal VPS — Buat akun Owner administrator Anda'
                : mode === 'register'
                  ? 'Daftar akun workspace hosting baru'
                  : 'Masuk untuk mengelola bot Telegram & layanan API'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Input
                label={isSetupMode ? 'Username' : 'Username atau Email'}
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="pl-10"
              />
              <User className="w-4 h-4 text-sogan absolute left-3.5 top-[34px]" />
            </div>

            {isSetupMode && (
              <>
                <div className="relative">
                  <Input
                    label="Alamat Email"
                    type="email"
                    placeholder="owner@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="pl-10"
                  />
                  <Mail className="w-4 h-4 text-sogan absolute left-3.5 top-[34px]" />
                </div>
                <Input
                  label="Nama Tampilan"
                  placeholder="Panel Owner"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </>
            )}

            <div className="relative">
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={isSetupMode ? 8 : 1}
                className="pl-10"
              />
              <Lock className="w-4 h-4 text-sogan absolute left-3.5 top-[34px]" />
            </div>

            <Button type="submit" variant="gold" size="lg" className="w-full mt-2" loading={submitting}>
              <Shield className="w-4 h-4" />
              {needsSetup ? 'Inisialisasi F-IaNpanel' : isSetupMode ? 'Buat Akun' : 'Masuk ke Panel'}
            </Button>
          </form>

          {!needsSetup && allowPublicRegistration && (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => setMode((m) => (m === 'login' ? 'register' : 'login'))}
                className="text-xs font-bold text-sogan hover:text-bata underline underline-offset-2 transition-colors"
              >
                {mode === 'login' ? 'Belum punya akun? Daftar' : 'Sudah punya akun? Masuk'}
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
