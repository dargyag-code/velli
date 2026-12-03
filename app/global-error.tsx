'use client';
import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FFFFFF',
          color: '#191919',
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          textAlign: 'center',
          padding: 24,
        }}
      >
        <main
          style={{
            background: '#F7F7F5',
            border: '1px solid #E6E5E0',
            borderRadius: 16,
            padding: '32px 24px',
            maxWidth: 380,
            width: '100%',
          }}
        >
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              background: '#191919',
              margin: '0 auto 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 20,
              color: '#FFFFFF',
            }}
          >
            V
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px', letterSpacing: '-0.025em' }}>
            Algo salió mal
          </h1>
          <p
            style={{
              fontSize: 14,
              color: '#61605B',
              margin: '0 auto 20px',
              lineHeight: 1.5,
            }}
          >
            Ya registramos el error para revisarlo. Tus datos están seguros; intenta recargar la página.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              fontWeight: 600,
              fontSize: 16,
              color: '#FFFFFF',
              background: '#CF4520',
              border: 'none',
              borderRadius: 8,
              minHeight: 44,
              padding: '10px 24px',
              cursor: 'pointer',
            }}
          >
            Recargar
          </button>
        </main>
      </body>
    </html>
  );
}
