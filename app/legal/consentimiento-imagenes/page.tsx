import BannerPlaceholder from '@/components/legal/BannerPlaceholder';
import { ContenidoConsentimientoImagenes } from '@/components/legal/ConsentimientoContenido';
import { CONSENTIMIENTO_VERSIONES } from '@/lib/legal';

export const metadata = {
  title: 'Consentimiento de imágenes y datos de salud — Veli',
};

export default function ConsentimientoImagenesPage() {
  return (
    <article className="bg-lienzo rounded-bento border border-borde p-6 sm:p-8">
      <h1 className="m-0 text-titulo-pagina text-tinta mb-1.5">
        Consentimiento de imágenes · Datos de salud
      </h1>
      <p className="m-0 text-secundario text-tinta-2 mb-6">
        Se firma en la ficha del cliente antes de adjuntar fotografías de evolución o registrar datos sensibles de atención.
      </p>

      <BannerPlaceholder version={CONSENTIMIENTO_VERSIONES.consentimiento_imagenes} />

      <ContenidoConsentimientoImagenes />
    </article>
  );
}
