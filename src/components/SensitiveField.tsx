import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Eye, EyeOff, Lock } from 'lucide-react';
import { isEmptyOrNA } from '../lib/format';

interface Props {
  label: string;
  value?: string | null;
  isLink?: boolean;
  resetKey?: string;
  compact?: boolean;
}

export function SensitiveField({ label, value, isLink = false, resetKey, compact = false }: Props) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  // Automatically re-blur whenever switching calibration updates
  useEffect(() => {
    setRevealed(false);
    setCopied(false);
  }, [resetKey, value]);

  if (isEmptyOrNA(value)) {
    return (
      <div className={compact ? 'flex items-center gap-2' : 'rounded-xl border px-3 py-2.5'} style={compact ? undefined : { background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
        <div className="text-[10px] font-semibold uppercase tracking-wider shrink-0" style={{ color: 'var(--text-muted)' }}>
          {label}
        </div>
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md inline-block mt-0.5" style={{ background: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
          NA
        </span>
      </div>
    );
  }

  const raw = value!.trim();
  const looksLikeUrl = isLink || /^https?:\/\//i.test(raw);
  const maskText = looksLikeUrl ? 'https://••••••••••.•••/••••••••••••' : '•'.repeat(Math.min(Math.max(raw.length, 10), 22));

  function handleCopy() {
    navigator.clipboard.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div
      className={compact ? 'flex flex-wrap items-center gap-2' : 'rounded-xl border px-3 py-2.5 space-y-1.5'}
      style={compact ? undefined : { background: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          <Lock className="w-2.5 h-2.5" />
          {label}
        </span>
        {revealed && !compact && (
          <button
            type="button"
            onClick={() => setRevealed(false)}
            className="inline-flex items-center gap-0.5 text-[10px] font-medium hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
            title="Hide again"
          >
            <EyeOff className="w-3 h-3" />
            Hide
          </button>
        )}
      </div>

      {!revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="group relative w-full text-left rounded-lg border px-2.5 py-1.5 overflow-hidden transition hover:border-[#3b4a54]"
          style={{
            background: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            width: compact ? 'auto' : '100%',
            minWidth: compact ? '210px' : undefined,
          }}
          title={`Click to reveal ${label}`}
        >
          <span
            aria-hidden="true"
            className="block font-mono text-xs select-none pointer-events-none truncate"
            style={{ filter: 'blur(5px)', color: 'var(--text-primary)', opacity: 0.7 }}
          >
            {maskText}
          </span>
          <span
            className="absolute inset-0 flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-lg transition group-hover:bg-white/40"
            style={{ color: 'var(--accent-slate)' }}
          >
            <Eye className="w-3.5 h-3.5" />
            Click to reveal
          </span>
        </button>
      ) : (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
          style={{ background: 'var(--bg-surface)', borderColor: '#c9d7d0' }}
        >
          {looksLikeUrl ? (
            <a
              href={raw}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono underline truncate hover:opacity-80"
              style={{ color: 'var(--accent-slate)' }}
              title={raw}
            >
              {raw}
            </a>
          ) : (
            <span className="text-xs font-mono font-semibold truncate select-all" style={{ color: 'var(--text-primary)' }}>
              {raw}
            </span>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {looksLikeUrl && (
              <a
                href={raw}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 rounded hover:bg-[#e5e4df]"
                style={{ color: 'var(--accent-slate)' }}
                title="Open link in new tab"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="p-1 rounded hover:bg-[#e5e4df]"
              style={{ color: copied ? 'var(--accent-sage)' : 'var(--text-secondary)' }}
              title={`Copy ${label}`}
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            {compact && (
              <button
                type="button"
                onClick={() => setRevealed(false)}
                className="p-1 rounded hover:bg-[#e5e4df]"
                style={{ color: 'var(--text-muted)' }}
                title="Hide again"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
