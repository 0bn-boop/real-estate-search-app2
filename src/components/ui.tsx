/**
 * shadcn/ui 相当の最小プリミティブ。
 * 外部依存を増やさず、必要なぶんだけを手元に置く（shadcn と同じ「コピーして持つ」方針）。
 * NFR-7: すべてネイティブのフォーム要素で組み、キーボード到達性を確保する。
 */

import type { ReactNode } from 'react';

export function Section({
  title,
  step,
  children,
  action,
}: {
  title: string;
  step?: number;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="border-b border-slate-200 px-4 py-4 last:border-b-0">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
          {step !== undefined && (
            <span
              aria-hidden
              className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-[11px] font-bold text-white"
            >
              {step}
            </span>
          )}
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: ReactNode;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
      />
      <span className="min-w-0">
        <span className="block text-sm text-slate-800">{label}</span>
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}

export function ChipGroup({
  options,
  selected,
  onToggle,
  ariaLabel,
  multiple = true,
}: {
  options: ReadonlyArray<{ value: string; label: string; title?: string }>;
  selected: readonly string[];
  onToggle: (value: string) => void;
  ariaLabel: string;
  multiple?: boolean;
}) {
  return (
    <div
      role={multiple ? 'group' : 'radiogroup'}
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((option) => {
        const active = selected.includes(option.value);
        return (
          <button
            key={option.value}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={active}
            title={option.title ?? option.label}
            onClick={() => onToggle(option.value)}
            className={[
              'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
              active
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400',
            ].join(' ')}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  label,
  valueLabel,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
  valueLabel: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-xs text-slate-600">{label}</span>
        <span className="text-xs font-semibold tabular-nums text-slate-800">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        aria-valuetext={valueLabel}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  type = 'button',
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  type?: 'button' | 'submit';
  disabled?: boolean;
  title?: string;
}) {
  const styles = {
    primary: 'bg-slate-900 text-white hover:bg-slate-700 disabled:bg-slate-400',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:border-slate-400',
    ghost: 'text-slate-500 hover:text-slate-800',
  }[variant];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${styles}`}
    >
      {children}
    </button>
  );
}

export function Hint({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  const styles =
    tone === 'warn'
      ? 'border-amber-300 bg-amber-50 text-amber-900'
      : 'border-slate-200 bg-slate-50 text-slate-600';
  return (
    <p className={`rounded-md border px-2.5 py-2 text-xs leading-relaxed ${styles}`}>{children}</p>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500" role="status">
      <span
        aria-hidden
        className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600"
      />
      {label}
    </span>
  );
}
