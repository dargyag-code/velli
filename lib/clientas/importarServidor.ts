// ══════════════════════════════════════════════════════════════════════════
// Acceso a datos del importador de clientes (#02), solo para el servidor.
//
// Recibe el cliente Supabase de la sesión del usuario (`requireOrgAccess`):
// la RLS de `clientas` sigue aplicando. Nunca usa `service_role`.
// ══════════════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import type { ContactoExistente, FilaNuevaClienteImportado } from './importarCsv';

// Supabase entrega como máximo 1.000 filas por consulta.
const TAMANO_PAGINA = 1000;
const MAX_PAGINAS = 50;

/** WhatsApp y correo de los clientes de la organización, para detectar duplicados. */
export async function leerContactosClientesOrganizacion(
  supabase: SupabaseClient,
  organizationId: string
): Promise<ContactoExistente[]> {
  const contactos: ContactoExistente[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina += 1) {
    const desde = pagina * TAMANO_PAGINA;
    const { data, error } = await supabase
      .from('clientas')
      .select('telefono, email')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(desde, desde + TAMANO_PAGINA - 1);

    if (error) throw error;
    const filas = (data ?? []) as Array<{ telefono?: unknown; email?: unknown }>;
    for (const fila of filas) {
      contactos.push({
        telefono: typeof fila.telefono === 'string' ? fila.telefono : null,
        email: typeof fila.email === 'string' ? fila.email : null,
      });
    }
    if (filas.length < TAMANO_PAGINA) break;
  }
  return contactos;
}

/** Inserta los clientes nuevos en una sola sentencia: entran todos o ninguno. */
export async function insertarClientesImportados(
  supabase: SupabaseClient,
  filas: readonly FilaNuevaClienteImportado[]
): Promise<number> {
  if (filas.length === 0) return 0;
  const { data, error } = await supabase.from('clientas').insert([...filas]).select('id');
  if (error) throw error;
  return Array.isArray(data) ? data.length : filas.length;
}
