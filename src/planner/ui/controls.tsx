import { type ComponentProps, type ReactNode, useEffect, useId, useState } from 'react';

const BUTTON =
  'inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-3.5 text-[13px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45';
const VARIANT = {
  primary:
    'border-accent bg-accent text-accent-ink enabled:hover:brightness-95 enabled:active:brightness-90',
  plain: 'border-rule-strong bg-sheet text-ink enabled:hover:bg-well enabled:active:bg-rule',
  float:
    'border-transparent bg-sheet text-ink shadow-float enabled:hover:bg-well enabled:active:bg-rule',
  quiet: 'border-transparent bg-transparent text-ink enabled:hover:bg-well enabled:active:bg-rule',
  danger: 'border-stop bg-sheet text-stop enabled:hover:bg-stop-wash enabled:active:border-ink',
} as const;

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANT;
}

export function Button({ variant = 'plain', className = '', ...rest }: ButtonProps) {
  return (
    <button type="button" className={`${BUTTON} ${VARIANT[variant]} ${className}`} {...rest} />
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className="inline-flex h-9 rounded-md bg-well p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex cursor-pointer items-center rounded-sm px-2 font-semibold text-ink-2 roomy:px-2.5 transition-colors duration-150 hover:text-ink has-checked:bg-ink has-checked:text-sheet has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input
            type="radio"
            className="sr-only"
            name={name}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  prefix?: string;
  suffix?: string;
  hint?: string;
}

/** Keeps the typed text separate from the committed number so a half-typed value never recalculates. */
export function NumberField(props: NumberFieldProps) {
  const {
    label,
    value,
    onCommit,
    min = 0,
    max = 1_000_000,
    step = 1,
    prefix,
    suffix,
    hint,
  } = props;
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const parsed = Number(draft);
  const valid = draft.trim() !== '' && Number.isFinite(parsed) && parsed >= min && parsed <= max;

  function change(text: string) {
    setDraft(text);
    const next = Number(text);
    if (text.trim() !== '' && Number.isFinite(next) && next >= min && next <= max) onCommit(next);
  }

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-1.5">
      <label htmlFor={id}>
        {label}
        {hint ? <span className="block text-[12px] text-ink-2">{hint}</span> : null}
      </label>
      <span className="figure flex h-9 w-32 items-center rounded-md border border-rule-strong bg-sheet px-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
        {prefix ? <span className="text-ink-2">{prefix}</span> : null}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          className="w-full min-w-0 bg-transparent text-right outline-none"
          min={min}
          max={max}
          step={step}
          value={draft}
          aria-invalid={!valid}
          aria-describedby={valid ? undefined : `${id}-error`}
          onChange={(event) => change(event.target.value)}
          onBlur={() => {
            if (!valid) setDraft(String(value));
          }}
        />
        {suffix ? <span className="pl-1 text-ink-2">{suffix}</span> : null}
      </span>
      {valid ? null : (
        <p id={`${id}-error`} className="col-span-2 mt-1 text-[12px] text-stop">
          Enter a number from {min} to {max.toLocaleString('en-US')}.
        </p>
      )}
    </div>
  );
}

interface CheckFieldProps {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function CheckField({ label, checked, onChange, disabled = false }: CheckFieldProps) {
  return (
    <label
      className={`flex items-center gap-2 py-1.5 ${disabled ? 'text-ink-2' : 'cursor-pointer'}`}
    >
      <input
        type="checkbox"
        className="size-4 accent-(--ink) [color-scheme:light]"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
