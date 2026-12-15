"use client";

import { Select } from "./select";

/** Lista de escolha com rótulo, usada nos filtros das telas. */
export function FilterSelect<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="grid gap-1 sm:flex sm:items-center sm:gap-2">
      <span className="label">{label}</span>
      <Select aria-label={label} className="!h-9 sm:!w-auto" value={value} onChange={(v) => onChange(v as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </div>
  );
}
