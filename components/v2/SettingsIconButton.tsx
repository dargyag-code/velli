'use client';
import Link from 'next/link';
import { Settings } from 'lucide-react';

export default function SettingsIconButton() {
  return (
    <Link
      href="/configuracion"
      aria-label="Configuración"
      className="min-w-[44px] min-h-[44px] rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta flex items-center justify-center no-underline shrink-0 transition-colors"
    >
      <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
    </Link>
  );
}
