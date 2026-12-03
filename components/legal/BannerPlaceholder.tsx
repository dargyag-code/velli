import { TriangleAlert } from 'lucide-react';
import { LEGAL_VERSION } from '@/lib/legal';

export default function BannerPlaceholder({ version }: { version?: string }) {
  return (
    <div
      role="note"
      className="mb-6 rounded-tarjeta bg-aviso-50 p-4 flex items-start gap-2.5"
    >
      <TriangleAlert size={18} aria-hidden="true" className="text-aviso shrink-0 mt-0.5" />
      <div className="space-y-1 min-w-0">
        <p className="m-0 text-secundario font-semibold text-aviso">
          Documento provisional en revisión jurídica
        </p>
        <p className="m-0 text-secundario text-tinta-2">
          Este modelo de referencia puede ajustarse según las políticas particulares de cada estudio. Versión:{' '}
          <code className="font-mono text-codigo text-tinta">{version ?? LEGAL_VERSION}</code>
        </p>
      </div>
    </div>
  );
}
