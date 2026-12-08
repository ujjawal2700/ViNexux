import React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useThemeScope } from '../../hooks/useThemeScope';

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-6xl',
};

/**
 * Modal - shadcn/Radix Dialog under the hood, same external API as before
 * (isOpen/onClose/title/description/children/footer/size/closeOnOutsideClick)
 * so no call site needs to change. Gets a real focus trap, ESC handling,
 * scroll lock, and ARIA wiring for free from Radix.
 */
export const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnOutsideClick = true,
  showCloseButton = true,
  className = '',
  onOpenAutoFocus,
}) => {
  const { inStorefront, themeStyle } = useThemeScope();
  const scrollRef = React.useRef(null);

  React.useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [isOpen]);

  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          style={themeStyle}
          onOpenAutoFocus={onOpenAutoFocus}
          onPointerDownOutside={(e) => {
            if (!closeOnOutsideClick) e.preventDefault();
          }}
          onInteractOutside={(e) => {
            if (!closeOnOutsideClick) e.preventDefault();
          }}
          className={cn(
            inStorefront && 'storefront-theme',
            'fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)]',
            sizeClasses[size] || sizeClasses.md,
            'bg-white text-gray-900 rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
            className
          )}
        >
          {(title || description || onClose) && (
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-white">
              <div>
                {title && (
                  <DialogPrimitive.Title className="text-base font-bold text-gray-900">
                    {title}
                  </DialogPrimitive.Title>
                )}
                {description && (
                  <DialogPrimitive.Description className="text-xs text-gray-500 mt-0.5">
                    {description}
                  </DialogPrimitive.Description>
                )}
              </div>
              {showCloseButton && <DialogPrimitive.Close asChild>
                <button
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer"
                  title="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </DialogPrimitive.Close>}
            </div>
          )}

          <div ref={scrollRef} className="p-6 overflow-y-auto flex-1 space-y-4 text-sm text-gray-700 bg-white">
            {children}
          </div>

          {footer && (
            <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/80 flex items-center justify-end gap-3">
              {footer}
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default Modal;
