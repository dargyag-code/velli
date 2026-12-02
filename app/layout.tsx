import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import ServiceWorkerRegistrar from '@/components/ServiceWorkerRegistrar';
import ToastHost from '@/components/ui/ToastHost';
import { APP_URL } from '@/lib/sitio';
import './globals.css';

// Veli · Dirección «Aire» (DESIGN.md §3.1 y §10.4).
// Ambas familias son fuentes variables en Google Fonts: se omite `weight` para
// pedir el eje completo en un archivo estático por subset (con pesos sueltos
// Google responde URLs dinámicas `/l/font?kit=…` que rompen Turbopack en Next 16).
//   - Inter (`opsz` 14–32, `wght` 100–900) → títulos, interfaz, tablas, cifras y horas.
//   - JetBrains Mono (`--font-jetbrains`, expuesta en `@theme inline` como `--font-mono`
//     sin referencia circular) → solo códigos y fórmulas químicas.
const inter = Inter({
  subsets: ['latin'],
  axes: ['opsz'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: 'Veli · Gestión y rentabilidad para estudios de belleza',
  description:
    'Agenda en línea, cotizaciones claras, control de insumos y liquidación de comisiones para estudios de belleza.',
  applicationName: 'Veli',
  icons: {
    apple: '/icons/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Veli',
  },
  openGraph: {
    type: 'website',
    siteName: 'Veli',
    title: 'Veli · Gestión y rentabilidad para estudios de belleza',
    description:
      'Agenda conectada a WhatsApp, control de insumos y ganancia neta por servicio.',
    locale: 'es_CO',
    images: [
      {
        url: '/icons/icon-512.png',
        width: 512,
        height: 512,
        alt: 'Veli',
      },
    ],
  },
  twitter: {
    card: 'summary',
    title: 'Veli · Gestión y rentabilidad para estudios de belleza',
    description: 'Agenda, cotizaciones y rentabilidad por servicio para estudios de belleza.',
    images: ['/icons/icon-512.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans bg-lienzo text-tinta min-h-screen antialiased">
        {children}
        <ToastHost />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
