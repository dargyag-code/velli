import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Veli',
    short_name: 'Veli',
    description:
      'Agenda en línea, cotizaciones, control de insumos y liquidación de comisiones para estudios de belleza.',
    start_url: '/',
    display: 'standalone',
    background_color: '#FFFFFF',
    theme_color: '#FFFFFF',
    orientation: 'portrait',
    lang: 'es-CO',
    categories: ['business', 'finance', 'productivity'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Nueva cotización',
        short_name: 'Cotizar',
        description: 'Registrar atención y calcular servicio',
        url: '/',
      },
      {
        name: 'Por cobrar',
        short_name: 'Por cobrar',
        description: 'Revisar cuentas pendientes de cobro',
        url: '/?tab=cierre',
      },
      {
        name: 'Agenda',
        short_name: 'Agenda',
        description: 'Ver citas programadas del día',
        url: '/agenda',
      },
    ],
  };
}
