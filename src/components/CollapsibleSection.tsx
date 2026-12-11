import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface CollapsibleSectionProps {
  id: string;
  title: string;
  summary?: string;
  collapsed: boolean;
  onToggle: (id: string) => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  compact?: boolean;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  id,
  title,
  summary,
  collapsed,
  onToggle,
  rightSlot,
  children,
  className = '',
  bodyClassName = '',
  compact = false,
}) => {
  return (
    <section
      data-section-id={id}
      className={`rounded-xl border border-[var(--border)] bg-[var(--surface)] ${className}`}
    >
      <div className="flex items-center justify-between gap-2 min-h-[44px] px-3 sm:px-4">
        <button
          type="button"
          onClick={() => onToggle(id)}
          aria-expanded={!collapsed}
          className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2 text-left py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-md"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
          )}
          <span
            className={`${
              compact ? 'text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)]' : 'text-sm font-semibold text-[var(--fg)]'
            } truncate`}
          >
            {title}
          </span>
          {summary ? (
            <span className="ml-auto font-ledger text-[11px] text-[var(--muted)] truncate pl-2">
              {summary}
            </span>
          ) : null}
        </button>
        {rightSlot ? <div className="shrink-0 flex items-center gap-1.5">{rightSlot}</div> : null}
      </div>
      {!collapsed ? (
        <div className={`${compact ? 'px-3 pb-3 pt-1' : 'px-3 sm:px-4 pb-3.5 pt-1'} border-t border-[var(--border)] ${bodyClassName}`}>
          {children}
        </div>
      ) : null}
    </section>
  );
};
