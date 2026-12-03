'use client';
import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * Diálogo · Dirección «Aire»: hoja inferior en móvil (`rounded-t-hoja`) y
 * tarjeta flotante desde 640 px, ambas con `shadow-flotante` (lo único que
 * flota lleva sombra). Fondo en tinta como Agenda y el Drawer «Más».
 */
export default function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const maxW = size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-2xl' : 'max-w-md';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-tinta/40 veli-fade-enter" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative bg-lienzo border border-borde w-full ${maxW} rounded-t-hoja sm:rounded-tarjeta shadow-flotante max-h-[90vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-3 sm:hidden">
          <div className="w-10 h-1 bg-borde rounded-full" />
        </div>

        <div className="p-5 sm:p-6">
          {title && (
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="m-0 text-titulo-seccion text-tinta">{title}</h3>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="min-w-[44px] min-h-[44px] rounded-control bg-transparent hover:bg-neutro border border-transparent text-tinta flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
