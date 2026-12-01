import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Fredoka, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import ServiceWorkerRegistrar from '@/components/ServiceWorkerRegistrar';
import ToastHost from '@/components/ui/ToastHost';
import { APP_URL } from '@/lib/sitio';
import './globals.css';

// Veli · Estudio Pop. Las cuatro familias son fuentes variables en Google
// Fonts: se omite `weight` para pedir el eje completo en un solo archivo
// estático por subset. Con pesos sueltos Google responde URLs dinámicas
// (`/l/font?kit=…`) que rompen el parser de Turbopack en Next.js 16. El eje
// completo ya cubre los pesos del sistema:
//   - Fredoka 700 → wordmark `Veli` y micro-stickers (eje 300–700).
//   - Bricolage Grotesque 700/800 → títulos y cifras KPI en COP (eje 200–800).
//   - Plus Jakarta Sans 400–700 → interfaz, tablas y botones (eje 200–800).
const fredoka = Fredoka({
  subsets: ['latin'],
  variable: '--font-brand',
  display: 'swap',
});

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

// Complementaria: solo gramos, mililitros, horarios y códigos técnicos.
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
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
      className={`${fredoka.variable} ${bricolageGrotesque.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans bg-canvas text-ink min-h-screen antialiased">
        {children}
        <ToastHost />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
