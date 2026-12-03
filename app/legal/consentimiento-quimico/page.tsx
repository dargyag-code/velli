import BannerPlaceholder from '@/components/legal/BannerPlaceholder';
import { ContenidoConsentimientoQuimico } from '@/components/legal/ConsentimientoContenido';
import { CONSENTIMIENTO_VERSIONES } from '@/lib/legal';

export const metadata = {
  title: 'Consentimiento informado de servicios químicos — Veli',
};

export default function ConsentimientoQuimicoPage() {
  return (
    <article className="bg-lienzo rounded-bento border border-borde p-6 sm:p-8">
      <h1 className="m-0 text-titulo-pagina text-tinta mb-1.5">
        Consentimiento informado · Servicios químicos
      </h1>
      <p className="m-0 text-secundario text-tinta-2 mb-6">
        Se firma en la ficha del cliente (nombre completo + aceptación). Sin esta firma vigente no
        se confirman procedimientos de decoloración.
      </p>

      <BannerPlaceholder version={CONSENTIMIENTO_VERSIONES.consentimiento_quimico} />

      <ContenidoConsentimientoQuimico />
    </article>
  );
}
