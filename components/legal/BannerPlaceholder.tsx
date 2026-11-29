import { LEGAL_VERSION } from '@/lib/legal';

export default function BannerPlaceholder({ version }: { version?: string }) {
  return (
    <div
      role="note"
      className="mb-6 rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] p-4"
    >
      <p className="text-sm font-bold text-[#B45309] mb-1">
        Documento provisional en revisión jurídica
      </p>
      <p className="text-xs text-[#52525B] leading-relaxed">
        Este modelo de referencia puede ajustarse según las políticas particulares de cada estudio. Versión:{' '}
        <code className="font-mono">{version ?? LEGAL_VERSION}</code>
      </p>
    </div>
  );
}
