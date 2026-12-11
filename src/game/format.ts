export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs < 1000) return `${sign}${Math.floor(abs)}`;
  if (abs < 1_000_000) return `${sign}${(abs / 1000).toFixed(abs < 10_000 ? 2 : 1)}k`;
  if (abs < 1_000_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
}

export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || Math.abs(rate) < 0.05) return '0.0/s';
  const sign = rate > 0 ? '+' : '-';
  const abs = Math.abs(rate);
  if (abs < 100) return `${sign}${abs.toFixed(1)}/s`;
  return `${sign}${formatNumber(abs)}/s`;
}

export function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatCountdownToUtcMidnight(nowMs: number): string {
  const d = new Date(nowMs);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((nextMidnight - nowMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')} UTC`;
}

export function getUtcDateKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function sanitizeEmpireName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 '\-]/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Aurelia';
}

export function sanitizeDisplayName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 '\-_\.]/g, '').trim().slice(0, 32);
  return cleaned.length > 0 ? cleaned : 'Commander';
}
