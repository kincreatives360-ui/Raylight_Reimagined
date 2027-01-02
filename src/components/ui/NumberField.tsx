import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { evaluateMathExpression } from '@/lib/math-eval';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';

export interface NumberFieldProps {
  value: number;
  onChange: (next: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: (committed: boolean) => void;
  prefix?: string;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  mixed?: boolean;
  disabled?: boolean;
  showKeyframe?: boolean;
  keyframed?: boolean;
  onToggleKeyframe?: () => void;
  ariaLabel?: string;
  className?: string;
}

export function NumberField({
  value,
  onChange,
  onScrubStart,
  onScrubEnd,
  prefix,
  unit,
  min = -Infinity,
  max = Infinity,
  step = 1,
  precision = 2,
  mixed = false,
  disabled = false,
  showKeyframe = false,
  keyframed = false,
  onToggleKeyframe,
  ariaLabel,
  className,
}: NumberFieldProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [scrubbing, setScrubbing] = useState(false);
  const fieldLabels = useEditorSettingsStore((s) => s.fieldLabels);

  const inputRef = useRef<HTMLInputElement>(null);
  const scrubRef = useRef<{
    el: HTMLSpanElement;
    pointerId: number;
    lastX: number;
    initialValue: number;
    currentValue: number;
    moved: boolean;
  } | null>(null);

  const clampAndRound = (raw: number) => {
    const clamped = Math.min(max, Math.max(min, raw));
    const factor = 10 ** precision;
    return Math.round(clamped * factor) / factor;
  };

  const cancelScrub = () => {
    const active = scrubRef.current;
    if (!active) return;
    if (active.el.hasPointerCapture(active.pointerId)) {
      active.el.releasePointerCapture(active.pointerId);
    }
    scrubRef.current = null;
    setScrubbing(false);
    if (onScrubEnd) {
      onChange(active.initialValue);
      onScrubEnd(false);
    } else {
      onChange(active.initialValue);
      useDocumentStore.getState().abortTransaction();
    }
  };

  useEffect(() => {
    if (!scrubbing) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && scrubRef.current) {
        e.preventDefault();
        cancelScrub();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scrubbing, onChange, onScrubEnd]);

  const handlePointerDown = (e: PointerEvent<HTMLSpanElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubRef.current = {
      el: e.currentTarget,
      pointerId: e.pointerId,
      lastX: e.clientX,
      initialValue: value,
      currentValue: value,
      moved: false,
    };
    setScrubbing(true);
    if (onScrubStart) {
      onScrubStart();
    } else {
      useDocumentStore.getState().beginTransaction(`Scrub ${ariaLabel ?? prefix ?? 'value'}`);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLSpanElement>) => {
    if (!scrubRef.current) return;
    const dx = e.clientX - scrubRef.current.lastX;
    if (dx === 0) return;
    if (Math.abs(dx) >= 1) scrubRef.current.moved = true;
    scrubRef.current.lastX = e.clientX;
    const multiplier = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const nextRaw = scrubRef.current.currentValue + dx * step * multiplier;
    const clamped = Math.min(max, Math.max(min, nextRaw));
    scrubRef.current.currentValue = clamped;
    onChange(clampAndRound(clamped));
  };

  const handlePointerUp = (e: PointerEvent<HTMLSpanElement>) => {
    if (!scrubRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = scrubRef.current.moved;
    scrubRef.current = null;
    setScrubbing(false);
    if (onScrubEnd) {
      onScrubEnd(true);
    } else {
      useDocumentStore.getState().commitTransaction();
    }
    if (!wasMoved) {
      beginEdit();
    }
  };

  const beginEdit = (initialDraft?: string) => {
    if (disabled) return;
    setDraft(initialDraft ?? (mixed ? '' : String(value)));
    setEditing(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      if (initialDraft === undefined) {
        inputRef.current?.select();
      }
    });
  };

  const commitEdit = () => {
    if (mixed && draft.trim() === '') {
      setEditing(false);
      return;
    }
    const evaluated = evaluateMathExpression(draft, value);
    if (evaluated !== null) {
      onChange(clampAndRound(evaluated));
    }
    setEditing(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setEditing(false);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
      const next = clampAndRound(value + delta);
      onChange(next);
      setDraft(String(next));
    }
  };

  const formattedValue = mixed
    ? 'Mixed'
    : Number.isInteger(value)
      ? String(value)
      : String(clampAndRound(value));

  return (
    <div
      data-slot="number-field"
      className={cn(
        'group flex h-6 items-center gap-1 rounded-sm border border-transparent bg-secondary/80 px-1.5 text-xs transition-colors',
        'hover:bg-secondary focus-within:border-ring focus-within:bg-secondary focus-within:ring-3 focus-within:ring-ring/40',
        scrubbing && 'border-primary bg-secondary',
        disabled && 'pointer-events-none opacity-45',
        className,
      )}
    >
      {prefix && fieldLabels !== 'hidden' ? (
        <span
          role="presentation"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={cancelScrub}
          className="cursor-ew-resize font-medium text-muted-foreground select-none px-0.5 hover:text-foreground"
        >
          {prefix}
        </span>
      ) : null}

      {editing ? (
        <input
          ref={inputRef}
          aria-label={ariaLabel ?? prefix ?? 'Numeric value'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitEdit}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 bg-transparent font-mono text-xs text-foreground outline-none"
        />
      ) : (
        <span
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel ?? prefix ?? 'Numeric value'}
          aria-valuenow={value}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={cancelScrub}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              beginEdit();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const delta = (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
              onChange(clampAndRound(value + delta));
            } else if (e.key.length === 1 && /^[0-9.\-+*/(]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
              e.preventDefault();
              beginEdit(e.key);
            }
          }}
          className={cn(
            'w-full min-w-0 cursor-ew-resize truncate font-mono text-xs select-none outline-none',
            mixed ? 'italic text-muted-foreground' : 'text-foreground',
          )}
        >
          {formattedValue}
        </span>
      )}

      {unit && !mixed ? <span className="shrink-0 text-[11px] text-muted-foreground select-none">{unit}</span> : null}

      {showKeyframe ? (
        <button
          type="button"
          data-ui="sidebar.field.key"
          aria-label={keyframed ? 'Show in timeline' : 'Animate property'}
          aria-pressed={keyframed}
          onClick={(e) => {
            e.stopPropagation();
            onToggleKeyframe?.();
          }}
          className={cn(
            'ml-0.5 flex size-4 shrink-0 items-center justify-center rounded-xs transition-opacity cursor-pointer',
            keyframed
              ? 'text-primary opacity-100'
              : 'text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground',
          )}
        >
          <Icon name="diamond" size={11} />
        </button>
      ) : null}
    </div>
  );
}
