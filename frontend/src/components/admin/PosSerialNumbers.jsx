import { useRef, useState } from 'react';
import usePosScanner from '../../hooks/usePosScanner';
import { appendScannedSerial } from '../../../../shared/posSerialNumbers.js';

export default function PosSerialNumbers({ value, onChange, quantity, disabled, error, fieldPath }) {
  const input = useRef(null), baseline = useRef('');
  const [scanError, setScanError] = useState('');
  usePosScanner({ enabled: !disabled, searchInputRef: input, captureOutsideSearch: false,
    onRestoreSearch: original => { baseline.current = original; onChange(original); },
    onScan: code => {
      const result = appendScannedSerial(baseline.current, code, quantity);
      if (result.error) { setScanError(result.error); return; }
      setScanError(''); onChange(result.text); baseline.current = result.text;
      requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(result.text.length, result.text.length); });
    },
  });
  return <label className="col-span-2 block space-y-1.5 text-xs text-slate-600 sm:col-span-1">Serial numbers
    <textarea ref={input} aria-label="Serial numbers" data-pos-field={fieldPath} aria-invalid={!!(error || scanError)} rows={3} value={value} disabled={disabled}
      placeholder="Type comma-separated serials, or focus here and scan each unit" className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900"
      onChange={event => { setScanError(''); onChange(event.target.value); }} />
    <span className="block text-[11px] text-slate-500">Scans are added one per line. Commas and new lines are accepted.</span>
    {(error || scanError) && <span role="alert" className="block text-xs text-rose-700">{error || scanError}</span>}
  </label>;
}
