"use client";

/** Seletor em cápsula controlado de fora: o valor e a troca ficam com quem usa. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
  disabled = false,
}: {
  options: { value: T; label: string; dot?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`segmented ${className}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          className="segmented-item whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          onClick={() => onChange(o.value)}
        >
          {o.dot && <span aria-hidden className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: o.dot }} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
