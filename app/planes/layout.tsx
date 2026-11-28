import type { ReactNode } from 'react';
import { protegerRutaSoloOwnerEnServidor } from '@/lib/organizations/servidor';

export default async function PlanesProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  await protegerRutaSoloOwnerEnServidor();
  return <>{children}</>;
}
