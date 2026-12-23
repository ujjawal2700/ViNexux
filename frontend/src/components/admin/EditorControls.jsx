import { Upload } from 'lucide-react';

export function PanelHeader({ title, description, action }) {
  return <div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 max-w-2xl"><h2 className="text-lg font-bold text-foreground">{title}</h2>{description && <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>}</div>{action}</div>;
}

export function Field({ label, hint, children }) {
  return <div className="grid gap-3 border-t border-border py-5 first:border-t-0 first:pt-0 last:pb-0 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
    <div><p className="text-sm font-semibold text-foreground">{label}</p>{hint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}</div>
    <div className="min-w-0">{children}</div>
  </div>;
}

export function Toggle({ label, checked, onChange, disabled }) {
  return <label className={`inline-flex min-h-11 items-center gap-3 text-sm font-semibold ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
    <span>{checked ? 'On' : 'Off'}</span>
    <span className="relative inline-flex h-7 w-12 shrink-0">
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} className="peer absolute inset-0 z-10 m-0 h-full w-full cursor-[inherit] opacity-0" />
      <span aria-hidden="true" className="absolute inset-0 rounded-full bg-muted-foreground/40 transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2" />
      <span aria-hidden="true" className="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
    </span>
  </label>;
}

// Native radios keep arrow-key navigation and announce "2 of 3".
export function Segmented({ label, name, value, options, onChange }) {
  return <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-border bg-muted p-1">
    {options.map(option => <label key={option.value} className="relative cursor-pointer">
      <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0" />
      <span className="flex min-h-9 items-center rounded-lg px-4 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground peer-checked:bg-card peer-checked:text-primary peer-checked:shadow-sm peer-focus-visible:ring-2 peer-focus-visible:ring-primary">{option.label}</span>
    </label>)}
  </div>;
}

export const speedOptions = [{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }];

// The real input covers the box, so clicking and dropping files both work.
export function FileDrop({ label, title, hint, busy, ...input }) {
  return <div className={`relative flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border bg-background px-6 py-8 text-center transition-colors focus-within:border-primary ${input.disabled ? 'opacity-50' : 'hover:border-primary hover:bg-primary/5'}`}>
    <span className="grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true"><Upload size={20} /></span>
    <p className="text-sm font-semibold text-foreground">{busy || title}</p><p className="text-xs text-muted-foreground">{hint}</p>
    <input type="file" aria-label={label} title="" className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" {...input} />
  </div>;
}
