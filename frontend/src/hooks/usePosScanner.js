import { useEffect, useRef } from 'react';
import { createScannerInput } from '../utils/scannerInput';

export default function usePosScanner({ enabled, searchInputRef, onScan, onRestoreSearch, captureOutsideSearch = true }) {
  const callbacks = useRef({ onScan, onRestoreSearch });
  useEffect(() => { callbacks.current = { onScan, onRestoreSearch }; });
  useEffect(() => {
    if (!enabled) return undefined;
    const scanner = createScannerInput();
    let timer, originalSearch;
    const finish = () => {
      clearTimeout(timer);
      const code = scanner.finish();
      if (code) callbacks.current.onScan(code);
    };
    const reset = () => { clearTimeout(timer); scanner.reset(); originalSearch = undefined; };
    const handleKey = event => {
      const editable = event.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');
      if (!captureOutsideSearch && editable !== searchInputRef.current) { reset(); return; }
      if (event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
        (editable && editable !== searchInputRef.current) || document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        reset(); return;
      }
      // Native event timestamps preserve device timing when rendering delays
      // processing of keystrokes already queued by the scanner.
      const result = scanner.feed(event.key, event.timeStamp);
      if (result.ignored) return;
      clearTimeout(timer);
      if (result.started) originalSearch = editable === searchInputRef.current ? editable.value : undefined;
      if (result.recognized && originalSearch !== undefined) callbacks.current.onRestoreSearch(originalSearch);
      if (result.scanning) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (result.complete) callbacks.current.onScan(result.code);
        else timer = setTimeout(finish, 80);
      }
    };
    const handlePaste = () => reset();
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('paste', handlePaste, true);
    window.addEventListener('blur', reset);
    return () => {
      reset();
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('paste', handlePaste, true);
      window.removeEventListener('blur', reset);
    };
  }, [enabled, searchInputRef, captureOutsideSearch]);
}
