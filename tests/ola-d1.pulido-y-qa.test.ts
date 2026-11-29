import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';

const mockRequireUser = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockAdminSlugQuery = vi.fn();

vi.mock('@/lib/api/auth', () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

vi.mock('@/lib/api/rateLimit', () => ({
  validateLimiter: () => null,
  checkRateLimit: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === 'organizations') {
        return {
          select: (cols: string) => ({
            eq: (_col: string, slug: string) => ({
              limit: (n: number) => mockAdminSlugQuery({ cols, slug, limit: n }),
            }),
          }),
        };
      }
      throw new Error(`Tabla inesperada en admin client: ${table}`);
    },
  }),
}));

import { GET as getSlugDisponible } from '@/app/api/organizations/slug-disponible/route';
import {
  obtenerMembresiaActiva,
  ordenarMembresiasPorJerarquiaSql,
  verificarDisponibilidadSlugOrganizacion,
} from '@/lib/organizations';
import {
  actualizarCacheOrganizacionHeader,
  leerCacheOrganizacionHeader,
  limpiarCacheOrganizacionHeader,
} from '@/lib/organizations/headerCache';
import { obtenerNombreIconoWorkspacePorVertical } from '@/components/v2/VelvetTopHeader';
import { enviarAceptacionCotizacionPublica } from '@/components/cotizador/ConfirmacionPublicaCotizacion';
import {
  crearCotizacionOperativaSilla,
  ejecutarCierreOperativoCobro,
  obtenerAppointmentIdDeCotizacion,
} from '@/lib/cotizador';
import { limpiarMensajeUsuario } from '@/lib/errors';

afterEach(() => {
  vi.clearAllMocks();
  limpiarCacheOrganizacionHeader();
});

function listarArchivosTsRecursivo(dirAbs: string): string[] {
  const salida: string[] = [];
  for (const entrada of readdirSync(dirAbs)) {
    const ruta = path.join(dirAbs, entrada);
    const st = statSync(ruta);
    if (st.isDirectory()) {
      salida.push(...listarArchivosTsRecursivo(ruta));
    } else if (ruta.endsWith('.ts') || ruta.endsWith('.tsx')) {
      salida.push(ruta);
    }
  }
  return salida;
}

function quitarComentariosCodigo(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

describe('Ola D1 · QA-01: Validación global de slug sin ceguera por RLS ni fuga de terceros', () => {
  it('bloquea solicitudes no autenticadas con 401', async () => {
    mockRequireUser.mockResolvedValueOnce({
      user: null,
      supabase: null,
      response: Response.json({ error: 'No autenticado' }, { status: 401 }),
    });

    const res = await getSlugDisponible(
      new Request('https://veli.local/api/organizations/slug-disponible?slug=estudio-norte')
    );
    expect(res.status).toBe(401);
    expect(mockAdminSlugQuery).not.toHaveBeenCalled();
  });

  it('detecta colisión con otra organización seleccionando solo id y sin exponer datos de terceros', async () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const ownOrgId = '22222222-2222-4222-8222-222222222222';
    const otherOrgId = '33333333-3333-4333-8333-333333333333';

    mockRequireUser.mockResolvedValue({
      user: { id: userId },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: (_col: string, orgParam: string) => ({
                eq: () => ({
                  limit: async () => ({
                    data: orgParam === ownOrgId ? [{ organization_id: ownOrgId }] : [],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      },
      response: null,
    });
    mockCheckRateLimit.mockResolvedValue({ ok: true });
    mockAdminSlugQuery.mockResolvedValue({
      data: [{ id: otherOrgId }],
      error: null,
    });

    const resOcupado = await getSlugDisponible(
      new Request(
        `https://veli.local/api/organizations/slug-disponible?slug=Estudio%20Ajeno&excludeOrgId=${ownOrgId}`
      )
    );
    expect(resOcupado.status).toBe(200);
    expect(resOcupado.headers.get('Cache-Control')).toContain('no-store');
    expect(mockAdminSlugQuery).toHaveBeenCalledWith({
      cols: 'id',
      slug: 'estudio-ajeno',
      limit: 2,
    });

    const bodyOcupado = (await resOcupado.json()) as Record<string, unknown>;
    expect(bodyOcupado).toEqual({
      valido: true,
      disponible: false,
      slugNormalizado: 'estudio-ajeno',
    });
    expect(JSON.stringify(bodyOcupado)).not.toContain(otherOrgId);

    // Intento de suplantar excludeOrgId de un tercero del que el usuario NO es miembro activo
    const resSuplantacion = await getSlugDisponible(
      new Request(
        `https://veli.local/api/organizations/slug-disponible?slug=estudio-ajeno&excludeOrgId=${otherOrgId}`
      )
    );
    const bodySuplantacion = (await resSuplantacion.json()) as Record<string, unknown>;
    expect(bodySuplantacion.disponible).toBe(false);
  });

  it('marca disponible cuando el slug pertenece únicamente a la propia organización activa y conecta fetcher en cliente', async () => {
    const ownOrgId = '22222222-2222-4222-8222-222222222222';
    mockRequireUser.mockResolvedValueOnce({
      user: { id: '11111111-1111-4111-8111-111111111111' },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  limit: async () => ({
                    data: [{ organization_id: ownOrgId }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      },
      response: null,
    });
    mockCheckRateLimit.mockResolvedValueOnce({ ok: true });
    mockAdminSlugQuery.mockResolvedValueOnce({
      data: [{ id: ownOrgId }],
      error: null,
    });

    const resPropio = await getSlugDisponible(
      new Request(
        `https://veli.local/api/organizations/slug-disponible?slug=mi-estudio&excludeOrgId=${ownOrgId}`
      )
    );
    expect(await resPropio.json()).toEqual({
      valido: true,
      disponible: true,
      slugNormalizado: 'mi-estudio',
    });

    const fetcherMock = vi.fn(async () =>
      Response.json({ valido: true, disponible: false, slugNormalizado: 'ocupado-real' })
    );
    const supabaseCiegoRls = {
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const verificado = await verificarDisponibilidadSlugOrganizacion(
      supabaseCiegoRls,
      'Ocupado Real',
      ownOrgId,
      { fetcher: fetcherMock as unknown as typeof fetch }
    );
    expect(fetcherMock).toHaveBeenCalledTimes(1);
    expect(verificado.disponible).toBe(false);
    expect(verificado.slugNormalizado).toBe('ocupado-real');
  });
});

describe('Ola D1 · QA-02: Orden determinístico de membresía activa alineado a SQL', () => {
  it('prioriza owner > manager > specialist aunque specialist tenga created_at más antiguo', async () => {
    const filas = [
      {
        id: 'mem-spec',
        organization_id: 'org-ajena',
        user_id: 'user-1',
        role: 'specialist',
        active: true,
        created_at: '2026-01-01T10:00:00Z',
      },
      {
        id: 'mem-mgr',
        organization_id: 'org-sede-2',
        user_id: 'user-1',
        role: 'manager',
        active: true,
        created_at: '2026-02-01T10:00:00Z',
      },
      {
        id: 'mem-owner',
        organization_id: 'org-propia',
        user_id: 'user-1',
        role: 'owner',
        active: true,
        created_at: '2026-03-01T10:00:00Z',
      },
    ];

    const ordenadas = ordenarMembresiasPorJerarquiaSql(filas);
    expect(ordenadas.map((f) => f.role)).toEqual(['owner', 'manager', 'specialist']);

    const supabaseMock = {
      from: () => ({
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: async () => ({ data: filas, error: null }),
              }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    const activa = await obtenerMembresiaActiva(supabaseMock, 'user-1');
    expect(activa?.organizationId).toBe('org-propia');
    expect(activa?.role).toBe('owner');
  });
});

describe('Ola D1 · QA-03: Puente Agenda → Silla → Cobro cuando cotiza specialist', () => {
  it('persiste __appointmentId en p_variables vía RPC y completa la cita al cobrar desde otra sesión sin localStorage', async () => {
    const orgId = '44444444-4444-4444-8444-444444444444';
    const appointmentId = '55555555-5555-4555-8555-555555555555';
    const cotizacionId = '66666666-6666-4666-8666-666666666666';
    const clientaId = '77777777-7777-4777-8777-777777777777';

    let rpcArgsRecibidos: Record<string, unknown> | null = null;
    const supabaseSpecialist = {
      rpc: async (_fn: string, args: Record<string, unknown>) => {
        rpcArgsRecibidos = args;
        return {
          data: [
            {
              id: cotizacionId,
              clienta_id: clientaId,
              servicio_nombre: 'Manicura rusa',
              variables: args.p_variables,
              precio_calculado: 65000,
              precio_cotizado: 65000,
              estado: 'enviada',
              vigencia_hasta: '2026-12-15',
              token_publico: '88888888-8888-4888-8888-888888888888',
              created_at: '2026-11-29T14:00:00Z',
            },
          ],
          error: null,
        };
      },
    } as unknown as SupabaseClient;

    const creadaPorSpec = await crearCotizacionOperativaSilla(
      orgId,
      {
        clientaId,
        servicioNombre: 'Manicura rusa',
        variables: {},
        precioCalculado: 65000,
        precioCotizado: 65000,
        vigenciaHasta: '2026-12-15',
        appointmentId,
      },
      supabaseSpecialist
    );

    expect(
      (rpcArgsRecibidos as { p_variables?: Record<string, unknown> } | null)?.p_variables?.[
        '__appointmentId'
      ]
    ).toBe(appointmentId);
    expect(creadaPorSpec.perfilExtendido?.['appointmentId']).toBe(appointmentId);

    // Simula lectura posterior por owner/manager en otro dispositivo (sin perfilExtendido ni localStorage)
    const cotizacionEnCaja = {
      id: cotizacionId,
      clientaId,
      formula: undefined,
      perfilExtendido: {},
      variables: { __appointmentId: appointmentId },
    };
    expect(obtenerAppointmentIdDeCotizacion(cotizacionEnCaja)).toBe(appointmentId);

    let patchAppointmentRecibido: Record<string, unknown> | null = null;
    const supabaseOwner = {
      from: (table: string) => {
        if (table === 'cotizaciones') {
          return {
            update: (patch: Record<string, unknown>) => ({
              eq: () => ({
                select: () => ({
                  single: async () => ({
                    data: {
                      id: cotizacionId,
                      user_id: orgId,
                      clienta_id: clientaId,
                      servicio_nombre: 'Manicura rusa',
                      variables: { __appointmentId: appointmentId },
                      precio_calculado: 65000,
                      precio_cotizado: 65000,
                      precio_cobrado: patch.precio_cobrado,
                      estado: 'cobrada',
                      cobrado_at: patch.cobrado_at,
                      vigencia_hasta: '2026-12-15',
                      token_publico: '88888888-8888-4888-8888-888888888888',
                      created_at: '2026-11-29T14:00:00Z',
                      updated_at: patch.cobrado_at,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'appointments') {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { id: appointmentId, status: 'in_chair', clienta_id: clientaId },
                  error: null,
                }),
              }),
            }),
            update: (patch: Record<string, unknown>) => {
              patchAppointmentRecibido = patch;
              return {
                eq: async () => ({ error: null }),
              };
            },
          };
        }
        throw new Error(`Tabla inesperada: ${table}`);
      },
    } as unknown as SupabaseClient;

    const cierre = await ejecutarCierreOperativoCobro(
      cotizacionEnCaja,
      { precioCobrado: 65000 },
      supabaseOwner
    );

    expect(cierre.appointmentCompleted).toBe(true);
    expect(patchAppointmentRecibido).toEqual({ status: 'completed' });
  });
});

describe('Ola D1 · QA-05, QA-06 y QA-29: Confirmación pública real, caché de sesión e íconos por vertical', () => {
  it('enviarAceptacionCotizacionPublica falla explícitamente ante 409, 429, 500 o caída de red', async () => {
    const res409 = await enviarAceptacionCotizacionPublica('tok-1', async () =>
      Response.json({ error: 'Cotización vencida' }, { status: 409 })
    );
    expect(res409.ok).toBe(false);
    if (!res409.ok) expect(res409.mensaje).toContain('Cotización vencida');

    const res429 = await enviarAceptacionCotizacionPublica('tok-1', async () =>
      Response.json({}, { status: 429 })
    );
    expect(res429.ok).toBe(false);

    const resRed = await enviarAceptacionCotizacionPublica('tok-1', async () => {
      throw new Error('Failed to fetch');
    });
    expect(resRed.ok).toBe(false);

    const resOk = await enviarAceptacionCotizacionPublica('tok-1', async () =>
      Response.json({ ok: true }, { status: 200 })
    );
    expect(resOk).toEqual({ ok: true });
  });

  it('limpia el caché en memoria del header al cerrar sesión y asigna ícono coherente a cada vertical', () => {
    actualizarCacheOrganizacionHeader({
      rol: 'owner',
      slug: 'estudio-anterior',
      vertical: 'nail_bar',
    });
    expect(leerCacheOrganizacionHeader()).toEqual({
      rol: 'owner',
      slug: 'estudio-anterior',
      vertical: 'nail_bar',
    });

    limpiarCacheOrganizacionHeader();
    expect(leerCacheOrganizacionHeader()).toEqual({
      rol: undefined,
      slug: undefined,
      vertical: undefined,
    });

    expect(obtenerNombreIconoWorkspacePorVertical('hair_studio')).toBe('Scissors');
    expect(obtenerNombreIconoWorkspacePorVertical('barber_studio')).toBe('Scissors');
    expect(obtenerNombreIconoWorkspacePorVertical('nail_bar')).toBe('Gem');
    expect(obtenerNombreIconoWorkspacePorVertical('spa_estetica')).toBe('Flower2');
    expect(obtenerNombreIconoWorkspacePorVertical('beauty_lounge')).toBe('Wand2');
  });

  it('limpiarMensajeUsuario remueve códigos técnicos internos antes de mostrarlos en UI', () => {
    expect(
      limpiarMensajeUsuario('MOTIVO_REQUERIDO: Indica el motivo de la corrección.')
    ).toBe('Indica el motivo de la corrección.');
    expect(
      limpiarMensajeUsuario('LIQUIDACION_DUPLICADA: Este servicio ya fue liquidado.')
    ).toBe('Este servicio ya fue liquidado.');
    expect(limpiarMensajeUsuario('Cambios guardados correctamente')).toBe(
      'Cambios guardados correctamente'
    );
  });
});

describe('Ola D1 · Guardarraíles estáticos Anti-IA, Base Neutra y cero fugas técnicas', () => {
  const rootDir = process.cwd();

  it('elimina fugas de rutas internas, SQL, colores retirados y clases capitalize en app/ y components/', () => {
    const archivosUi = [
      ...listarArchivosTsRecursivo(path.join(rootDir, 'app')),
      ...listarArchivosTsRecursivo(path.join(rootDir, 'components')),
    ];

    const patronesProhibidos: ReadonlyArray<{ etiqueta: string; regex: RegExp }> = [
      { etiqueta: 'fuga /c/token', regex: /\/c\/token|\/c\/\[token\]/ },
      { etiqueta: 'fuga /s/slug', regex: /\/s\/slug|\/s\/\[slug\]/ },
      { etiqueta: 'fuga nombre archivo SQL', regex: /migration-multitenant-rbac\.sql/ },
      { etiqueta: 'fuga jerga Base Neutra Veli en UI', regex: /\(Base Neutra Veli\)/ },
      { etiqueta: 'fuga jerga multi-tenant en UI', regex: /multi-tenant/i },
      { etiqueta: 'color retirado #3B0D1E', regex: /#3B0D1E/i },
      { etiqueta: 'sombra borgoña rgba(59, 13, 30)', regex: /rgba\(\s*59\s*,\s*13\s*,\s*30/ },
      { etiqueta: 'clase CSS capitalize', regex: /\bcapitalize\b/ },
    ];

    for (const ruta of archivosUi) {
      const limpio = quitarComentariosCodigo(readFileSync(ruta, 'utf8'));
      const rel = path.relative(rootDir, ruta);
      for (const p of patronesProhibidos) {
        expect(limpio, `${rel} contiene ${p.etiqueta}`).not.toMatch(p.regex);
      }
    }
  });

  it('mantiene iconos públicos, manifest y página offline 100% libres de #3B0D1E, #FAF7F5 y marca heredada Velli', () => {
    const activosPublicos = [
      'app/icon.svg',
      'public/icons/favicon.svg',
      'public/icons/icon-master.svg',
      'public/manifest.json',
      'public/offline.html',
    ];

    for (const rel of activosPublicos) {
      const contenido = readFileSync(path.join(rootDir, rel), 'utf8');
      expect(contenido, `${rel} no debe tener #3B0D1E`).not.toMatch(/#3B0D1E/i);
      expect(contenido, `${rel} no debe tener #FAF7F5`).not.toMatch(/#FAF7F5/i);
      expect(contenido, `${rel} no debe tener Fraunces/Comfortaa`).not.toMatch(
        /Fraunces|Comfortaa/i
      );
      expect(contenido, `${rel} no debe usar marca antigua Velli`).not.toMatch(/\bVelli\b/);
    }
  });

  it('incluye buscador completo de clientes (sin tope slice(0, 6)) y filtro de servicios en app/page.tsx', () => {
    const workspaceSrc = readFileSync(path.join(rootDir, 'app/page.tsx'), 'utf8');
    expect(workspaceSrc).not.toContain('todasClientas.slice(0, 6)');
    expect(workspaceSrc).toContain('busquedaCliente');
    expect(workspaceSrc).toContain('clientasFiltradas');
    expect(workspaceSrc).toContain('busquedaServicio');
    expect(workspaceSrc).toContain('categoriaServicioFiltro');
  });
});
