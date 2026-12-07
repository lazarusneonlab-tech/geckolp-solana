import { useState } from 'react';
import { X, KeyRound, Shield } from 'lucide-react';
import type { ApiSettings } from '../lib/api';
import { DEFAULT_SOLANA_RPC } from '../lib/api';

interface SettingsModalProps {
  settings: ApiSettings;
  onSave: (next: ApiSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [coingeckoApiKey, setCoingeckoApiKey] = useState(settings.coingeckoApiKey);
  const [coingeckoTier, setCoingeckoTier] = useState<ApiSettings['coingeckoTier']>(settings.coingeckoTier);
  const [solanaRpcUrl, setSolanaRpcUrl] = useState(settings.solanaRpcUrl || DEFAULT_SOLANA_RPC);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      coingeckoApiKey: coingeckoApiKey.trim(),
      coingeckoTier: coingeckoApiKey.trim() ? (coingeckoTier === 'public' ? 'demo' : coingeckoTier) : 'public',
      solanaRpcUrl: solanaRpcUrl.trim() || DEFAULT_SOLANA_RPC,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0d1320] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">API &amp; RPC Settings (BYO Key)</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-300">CoinGecko API Tier</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['public', 'demo', 'pro'] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setCoingeckoTier(tier)}
                  className={`rounded-lg border py-1.5 font-medium capitalize transition ${
                    coingeckoTier === tier
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">
              CoinGecko API Key (Optional)
            </label>
            <input
              type="password"
              value={coingeckoApiKey}
              onChange={(e) => setCoingeckoApiKey(e.target.value)}
              placeholder="CG-xxxxxxxxxxxxxxxxxxxxxxxx"
              className="font-mono-num w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-600 outline-none focus:border-emerald-500/60"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Stored locally in your browser (<code className="text-slate-400">localStorage</code>). Leave empty to use public CoinGecko &amp; GeckoTerminal endpoints.
            </p>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-300">Solana Mainnet RPC URL</label>
            <input
              type="url"
              value={solanaRpcUrl}
              onChange={(e) => setSolanaRpcUrl(e.target.value)}
              placeholder={DEFAULT_SOLANA_RPC}
              className="font-mono-num w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-600 outline-none focus:border-cyan-500/60"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Defaults to CORS-enabled PublicNode (<code className="text-slate-400">{DEFAULT_SOLANA_RPC}</code>).
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-400">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span>
              Keys are sent directly from your browser to CoinGecko headers and never transmitted to any third-party backend.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-800 px-3 py-1.5 font-medium text-slate-300 transition hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-medium text-white transition hover:bg-emerald-500"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
