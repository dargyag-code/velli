import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import CorreoSoporte from '@/components/legal/CorreoSoporte';
import { VeliLogoMark } from '@/components/v2/VelvetTopHeader';

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-lienzo text-tinta font-sans">
      <header className="sticky top-0 z-40 h-14 bg-lienzo border-b border-borde px-4 sm:px-8 flex items-center">
        <div className="w-full flex items-center gap-3 max-w-[720px] mx-auto">
          <Link
            href="/"
            aria-label="Volver"
            className="min-w-[44px] min-h-[44px] rounded-control bg-lienzo border border-borde-control hover:bg-bento text-tinta flex items-center justify-center transition-colors no-underline"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <VeliLogoMark size={24} />
        </div>
      </header>

      <main className="max-w-[720px] mx-auto px-4 sm:px-8 py-8">
        {children}
        <p className="text-center text-secundario text-tinta-2 mt-8 pb-4">
          ¿Dudas o correcciones? <CorreoSoporte />
        </p>
      </main>
    </div>
  );
}
