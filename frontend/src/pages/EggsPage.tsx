import { useEffect, useState } from 'react';
import { Egg, CheckCircle2, AlertCircle, Terminal, Plus, Package } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { CreateProjectModal } from '../components/modals/CreateProjectModal';
import { apiFetch } from '../lib/api';
import type { EggDefinition } from '../types';

export function EggsPage() {
  const [eggs, setEggs] = useState<EggDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'nodejs' | 'python'>('all');
  const [selectedEgg, setSelectedEgg] = useState<EggDefinition | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    void apiFetch<{ eggs: EggDefinition[] }>('/api/eggs')
      .then((res) => setEggs(res.eggs))
      .finally(() => setLoading(false));
  }, []);

  const visible = filter === 'all' ? eggs : eggs.filter((e) => e.runtime === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-tinta-900">
            Runtime Eggs <span className="font-aksara text-sm text-sogan font-semibold ml-1">ꦌꦒ꧀ ꦫꦸꦤ꧀ꦠꦶꦩꦼ</span>
          </h2>
          <p className="text-xs text-tinta-700 mt-0.5">
            Template runtime bergaya Pterodactyl untuk Node.js (18/20/22 LTS) dan Python (3.10/3.11/3.12).
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-cream-50 border-2 border-tinta-900 rounded-lg p-1 shadow-brutal-sm">
          {(['all', 'nodejs', 'python'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1 rounded-md text-xs font-bold uppercase transition-colors ${
                filter === tab ? 'bg-kunyit text-tinta-900 border-2 border-tinta-900' : 'text-sogan hover:bg-cream-200 border-2 border-transparent'
              }`}
            >
              {tab === 'all' ? 'Semua' : tab === 'nodejs' ? 'Node.js' : 'Python'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((egg) => (
            <Card key={egg.id} hover className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg border-2 border-tinta-900 shadow-brutal-sm flex items-center justify-center shrink-0 ${
                        egg.runtime === 'nodejs' ? 'bg-pandan-soft text-pandan' : 'bg-nila-soft text-nila'
                      }`}
                    >
                      <Egg className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-sm text-tinta-900">{egg.name}</h3>
                      <p className="font-aksara text-[11px] text-sogan font-semibold">{egg.aksara}</p>
                    </div>
                  </div>

                  {egg.installed ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border-2 border-tinta-900 bg-pandan-soft text-pandan text-[10px] font-bold uppercase">
                      <CheckCircle2 className="w-3 h-3" /> Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border-2 border-tinta-900 bg-cream-200 text-sogan text-[10px] font-bold uppercase">
                      <AlertCircle className="w-3 h-3" /> Fallback
                    </span>
                  )}
                </div>

                <div className="mt-4 space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-cream-200 border-2 border-tinta-900">
                    <p className="text-[10px] font-bold uppercase text-sogan">Versi / Binary Terdeteksi</p>
                    <p className="font-mono text-xs text-tinta-900 mt-0.5">
                      {egg.detectedVersion || 'Belum terdeteksi di host'}
                      {egg.resolvedBinary ? ` (${egg.resolvedBinary})` : ''}
                    </p>
                  </div>

                  <div className="space-y-1 text-[11px]">
                    <p className="flex items-center gap-1.5 text-tinta-800 font-mono truncate" title={egg.defaultInstallCommand}>
                      <Package className="w-3.5 h-3.5 text-sogan shrink-0" />
                      {egg.defaultInstallCommand}
                    </p>
                    <p className="flex items-center gap-1.5 text-tinta-800 font-mono truncate">
                      <Terminal className="w-3.5 h-3.5 text-sogan shrink-0" />
                      {egg.presets.telegram_bot?.startCommand || 'custom'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t-2 border-tinta-900/15 flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono font-bold text-sogan">{egg.id}</span>
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => {
                    setSelectedEgg(egg);
                    setCreateOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Gunakan Egg
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <CreateProjectModal
        open={createOpen}
        defaultEggId={selectedEgg?.id}
        onClose={() => setCreateOpen(false)}
        onCreated={() => setCreateOpen(false)}
      />
    </div>
  );
}
