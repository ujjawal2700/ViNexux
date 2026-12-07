// Keyboard-wedge scanners emit a short, rapid burst, usually followed by
// Enter or Tab. Ordinary typing, paste and navigation keys are not scans.
export const createScannerInput = () => {
  let text = '', first = 0, last = 0, scanning = false;
  const reset = () => { text = ''; first = 0; last = 0; scanning = false; };
  const finish = () => { const code = scanning ? text.trim() : ''; reset(); return code; };
  return {
    reset, finish,
    feed(key, now) {
      if (key === 'Shift') return { ignored: true };
      if (key === 'Enter' || key === 'Tab') {
        const code = finish();
        return { code, scanning: Boolean(code), complete: true };
      }
      if (key.length !== 1 || key.charCodeAt(0) < 32 || key.charCodeAt(0) === 127) { reset(); return {}; }
      if (text && now - last > 100) reset();
      const started = !text;
      if (started) first = now;
      text += key; last = now;
      if (text.length > 150) { reset(); return {}; }
      const previous = scanning;
      scanning = text.length >= 4 && (now - first) / (text.length - 1) <= 30;
      return { started, scanning, recognized: scanning && !previous };
    },
  };
};
