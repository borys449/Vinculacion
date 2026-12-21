'use client';

import { ReactNode, useEffect } from 'react';
import { FiX } from 'react-icons/fi';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  elevated?: boolean;
}

let modalesAbiertos = 0;
let overflowAnterior = '';

export default function Modal({
  isOpen,
  onClose,
  title,
  children,
  size = 'md',
  elevated = false,
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    if (modalesAbiertos === 0) {
      overflowAnterior = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    modalesAbiertos += 1;
    return () => {
      modalesAbiertos -= 1;
      if (modalesAbiertos === 0) document.body.style.overflow = overflowAnterior;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div className={`fixed inset-0 overflow-y-auto ${elevated ? 'z-[70]' : 'z-50'}`} role="dialog" aria-modal="true" aria-label={title}>
      {/* Overlay */}
      <div
        className="fixed inset-0 backdrop-blur-sm bg-black/20 transition-opacity"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div
          className={`relative bg-white rounded-lg shadow-xl border border-gray-200 dark:border-slate-700 ${sizeClasses[size]} w-full max-h-[90vh] overflow-y-auto`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b">
            <h3 className="text-xl font-semibold text-gray-900">{title}</h3>
            <button
              onClick={onClose}
              className="text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white transition-colors"
              aria-label="Cerrar modal"
            >
              <FiX className="h-6 w-6" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
