import React, { useRef, useState, useEffect } from 'react';
import FormField from './FormField';

export const OTPInput = ({
  length = 6,
  value = '',
  onChange,
  onComplete,
  label = 'Verification Code (6 Digits)',
  error,
  helperText,
  isDisabled = false,
  className = '',
}) => {
  const [digits, setDigits] = useState(() => {
    const arr = Array(length).fill('');
    for (let i = 0; i < Math.min(value.length, length); i++) {
      arr[i] = value[i];
    }
    return arr;
  });

  const inputRefs = useRef([]);

  useEffect(() => {
    const arr = Array(length).fill('');
    for (let i = 0; i < Math.min(value.length, length); i++) {
      arr[i] = value[i];
    }
    setDigits(arr);
  }, [value, length]);

  const handleChange = (e, index) => {
    const val = e.target.value;
    if (val.length > 1) {
      const code = val.replace(/\D/g, '').slice(0, length);
      const next = Array.from({ length }, (_, position) => code[position] || '');
      setDigits(next);
      onChange?.(code);
      inputRefs.current[Math.min(code.length, length - 1)]?.focus();
      if (code.length === length) onComplete?.(code);
      return;
    }
    const lastChar = val.substring(val.length - 1);

    if (val && !/^\d+$/.test(lastChar)) return;

    const newDigits = [...digits];
    newDigits[index] = lastChar;
    setDigits(newDigits);

    const combined = newDigits.join('');
    if (onChange) onChange(combined);

    if (lastChar && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (combined.length === length && !newDigits.includes('') && onComplete) {
      onComplete(combined);
    }
  };

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace') {
      if (!digits[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').trim().replace(/\D/g, '').slice(0, length);
    if (!pastedData) return;

    const newDigits = Array(length).fill('');
    for (let i = 0; i < pastedData.length; i++) {
      newDigits[i] = pastedData[i];
    }
    setDigits(newDigits);

    const combined = newDigits.join('');
    if (onChange) onChange(combined);

    const targetIndex = Math.min(pastedData.length, length - 1);
    inputRefs.current[targetIndex]?.focus();

    if (combined.length === length && onComplete) {
      onComplete(combined);
    }
  };

  return (
    <FormField label={label} error={error} helperText={helperText}>
      <div role="group" aria-label={label || "Verification code"} className={`auth-otp-row flex items-center justify-center gap-2 sm:gap-3 max-w-md mx-auto ${className}`}>
        {Array.from({ length }).map((_, index) => (
          <input
            key={index}
            ref={(el) => (inputRefs.current[index] = el)}
            type="text"
            inputMode="numeric"
            maxLength={length}
            data-otp-digit
            aria-label={`OTP digit ${index + 1}`}
            aria-invalid={Boolean(error)}
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            onFocus={event => event.target.select()}
            value={digits[index] || ''}
            disabled={isDisabled}
            onChange={(e) => handleChange(e, index)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            onPaste={handlePaste}
            className={`w-9 h-12 sm:w-12 sm:h-14 text-center text-xl font-mono font-bold bg-slate-100/90 dark:bg-white/5 focus:bg-white dark:focus:bg-white/10 border ${
              error
                ? 'border-rose-500 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/40'
                : 'border-slate-300 dark:border-white/15 focus:border-primary dark:focus:border-rose-500 focus:ring-2 focus:ring-primary/30 dark:focus:ring-rose-500/40'
            } rounded-xl text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-muted-foreground/50 transition-all shadow-sm dark:shadow-inner outline-none disabled:opacity-50 disabled:cursor-not-allowed`}
          />
        ))}
      </div>
    </FormField>
  );
};

export default OTPInput;
