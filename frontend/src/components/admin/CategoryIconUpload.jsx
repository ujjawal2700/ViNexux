import React, { useEffect, useMemo, useState } from 'react';
import HeaderCategoryIcon from '../navigation/HeaderCategoryIcon';
import BrowseIcon from '../navigation/BrowseIcon';

export default function CategoryIconUpload({ name, icon, file, onChange, disabled, level = 'Header' }) {
  const preview = useMemo(() => file ? URL.createObjectURL(file) : '', [file]);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <div className="rounded-xl border border-border bg-background p-4 space-y-3">
    <div className="flex items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border text-foreground"><HeaderCategoryIcon name={name} icon={preview || icon} size={28} fallback={level === 'Header' ? undefined : <BrowseIcon name={name} size={28}/>}/></span><div><p className="font-semibold text-foreground">{level} category icon</p><p className="text-sm text-muted-foreground">Use the matching default or upload your own icon.</p></div></div>
    <input aria-label={`${level} category icon`} type="file" disabled={disabled} accept="image/png,image/jpeg,image/webp,image/svg+xml" className="block w-full text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:py-2 file:text-foreground" onChange={event => {
      const next = event.target.files?.[0];
      if (!next) return;
      if (!['image/png','image/jpeg','image/webp','image/svg+xml'].includes(next.type) || next.size > 5 * 1024 * 1024) { setError('Choose a PNG, JPG, WebP or SVG up to 5 MB.'); event.target.value = ''; return; }
      setError(''); onChange(next, icon);
    }}/>
    {file && <p className="text-sm text-muted-foreground break-all">Selected: {file.name}</p>}
    {(file || icon) && <button type="button" disabled={disabled} className="text-sm font-semibold text-primary underline" onClick={event => { const input = event.currentTarget.parentElement.querySelector('input'); if (input) input.value = ''; setError(''); onChange(null, ''); }}>Restore default icon</button>}
    <p className="text-sm text-muted-foreground">PNG, JPG, WebP or SVG · up to 5 MB. Uploaded when you save. Separate from the category banner.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
