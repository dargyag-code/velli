'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowUpDown,
  Calculator,
  CalendarCheck,
  ChevronRight,
  CircleCheck,
  Clock,
  FileUp,
  MessageCircle,
  Plus,
  Users,
  Waves,
} from 'lucide-react';
import ImportadorClientesCsv from '@/components/clienta/ImportadorClientesCsv';
import ChipAire, { type TonoChipAire } from '@/components/aire/ChipAire';
import {
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO,
  CLASE_BOTON_SECUNDARIO_COMPACTO,
  claseSegmento,
} from '@/components/aire/clases';
import {
  VelvetTopHeader,
  Btn,
  AvatarV2,
  toneFromTipoRizo,
  FilterBar,
  type OpcionFiltro,
} from '@/components/v2';
import type { AppointmentRecord } from '@/lib/agenda/disponibilidad';
import { listarAppointmentsRango } from '@/lib/agenda/cliente';
import {
  armarEnlaceReactivacionWhatsApp,
  segmentarClientasPorReactivar,
  type ClientaPorReactivar,
  type TramoInactividadDias,
} from '@/lib/clientas/reactivacion';
import {
  DIAS_VENTANA_PROXIMA_CITA,
  etiquetaProximaCita,
  proximaCitaPorClienta,
} from '@/lib/clientas/proximaCita';
import { getAllClientas, registrarContactoReactivacion } from '@/lib/db';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import { canPerformOrgAction } from '@/lib/organizations/rbac';
import { getProfile } from '@/lib/profile';
import { showToast } from '@/lib/toast';
import { Clienta } from '@/lib/types';
import { formatDate, getRizoLabel } from '@/lib/utils';
import { obtenerOrganizacionActivaPanel, type OrganizacionPanelResumen } from '@/lib/vitrina';

type SortKey = 'nombre' | 'ultima' | 'visitas';
type FilterRizo = 'todas' | '1' | '2' | '3' | '4';
type TabCRM = 'directorio' | 'reactivar';

const TRAMOS_REACTIVACION = [
  { id: '30', dias: 30, etiqueta: '30+ días sin visita' },
  { id: '45', dias: 45, etiqueta: '45+ días' },
  { id: '60', dias: 60, etiqueta: '60+ días (prioridad)' },
] as const;

const OPCIONES_ORDEN: { key: SortKey; label: string }[] = [
  { key: 'ultima', label: 'Última visita' },
  { key: 'nombre', label: 'Nombre A–Z' },
  { key: 'visitas', label: 'Más visitas' },
];

/** Tono del chip «Hace N días» según el tramo de inactividad. */
function tonoTramoInactividad(tramo: number): TonoChipAire {
  if (tramo === 60) return 'aviso';
  if (tramo === 45) return 'neutro-tinta';
  return 'neutro';
}

/** Próxima cita: por confirmar en aviso con reloj, confirmada en info. */
function ChipProximaCita({ cita }: { cita: AppointmentRecord }) {
  const porConfirmar = cita.status === 'pending';
  const etiqueta = etiquetaProximaCita(cita.startsAt);
  return (
    <ChipAire
      tono={porConfirmar ? 'aviso' : 'info'}
      icono={porConfirmar ? Clock : CalendarCheck}
      className="tabular-nums"
      title={`Próxima cita ${porConfirmar ? 'por confirmar' : 'confirmada'}: ${etiqueta}`}
    >
      <span className="sr-only">
        Próxima cita {porConfirmar ? 'por confirmar' : 'confirmada'}:{' '}
      </span>
      {etiqueta}
    </ChipAire>
  );
}

export default function ClientasPage() {
  const [clientas, setClientas] = useState<Clienta[]>([]);
  const [loading, setLoading] = useState(true);
  // `undefined` hasta leer la organización: sin filtros capilares mientras carga (#01).
  const [orgActiva, setOrgActiva] = useState<OrganizacionPanelResumen | null | undefined>(
    undefined
  );
  const [tabCrm, setTabCrm] = useState<TabCRM>('directorio');
  const [umbralDias, setUmbralDias] = useState<TramoInactividadDias>(30);
  const [salonNombre, setSalonNombre] = useState<string>('Mi estudio');
  const [vitrinaSlug, setVitrinaSlug] = useState<string | null>(null);
  const [proximasCitas, setProximasCitas] = useState<Map<string, AppointmentRecord>>(
    () => new Map()
  );

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('ultima');
  const [filterRizo, setFilterRizo] = useState<FilterRizo>('todas');
  const [showFilters, setShowFilters] = useState(false);
  const [importadorAbierto, setImportadorAbierto] = useState(false);

  const { verticalEfectiva, hairClinical } = useVerticalPacks(orgActiva);

  // Importar por CSV: solo owner / manager (#02). El endpoint vuelve a exigirlo.
  const puedeImportar = Boolean(
    orgActiva &&
      canPerformOrgAction(
        { role: orgActiva.role, active: true, organizationId: orgActiva.id },
        'clients:import'
      )
  );

  // Próxima cita de cada cliente (solo lectura con RLS). Si la agenda no
  // responde, la lista sigue igual y cada fila dice «Sin cita».
  const cargarProximasCitas = useCallback(async (organizationId: string) => {
    const ahora = new Date();
    const hasta = new Date(ahora.getTime() + DIAS_VENTANA_PROXIMA_CITA * 86_400_000);
    try {
      const citas = await listarAppointmentsRango({
        organizationId,
        desdeIso: ahora.toISOString(),
        hastaIso: hasta.toISOString(),
      });
      setProximasCitas(proximaCitaPorClienta(citas, ahora));
    } catch {
      setProximasCitas(new Map());
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const [all, prof, org] = await Promise.all([
        getAllClientas(),
        getProfile().catch(() => null),
        obtenerOrganizacionActivaPanel().catch(() => null),
      ]);
      setClientas(all);
      setOrgActiva(org);
      if (org) {
        if (org.name) setSalonNombre(org.name);
        setVitrinaSlug(org.slug || null);
        void cargarProximasCitas(org.id);
      }
      if (!org?.name) {
        if (prof?.nombreSalon?.trim()) {
          setSalonNombre(prof.nombreSalon.trim());
        } else if (prof?.nombre?.trim()) {
          setSalonNombre(prof.nombre.trim());
        }
      }
    } finally {
      setLoading(false);
    }
  }, [cargarProximasCitas]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = clientas
    .filter((c) => {
      if (search) {
        const q = search.trim().toLowerCase();
        const telDigitos = search.replace(/\D/g, '');
        const coincideNombre = c.nombre.toLowerCase().includes(q);
        const coincideTel =
          (c.telefono || '').toLowerCase().includes(q) ||
          (telDigitos.length >= 3 && (c.telefono || '').replace(/\D/g, '').includes(telDigitos));
        if (!coincideNombre && !coincideTel) return false;
      }
      if (hairClinical.packActivo && filterRizo !== 'todas') {
        if (!c.tipoRizoPrincipal?.startsWith(filterRizo)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sort === 'nombre') return a.nombre.localeCompare(b.nombre);
      if (sort === 'ultima') {
        return (b.ultimaVisita || '') > (a.ultimaVisita || '') ? 1 : -1;
      }
      if (sort === 'visitas') return b.totalVisitas - a.totalVisitas;
      return 0;
    });

  const contactosExistentes = useMemo(
    () => clientas.map((c) => ({ telefono: c.telefono, email: c.email ?? null })),
    [clientas]
  );

  const todasInactivas30 = useMemo(
    () => segmentarClientasPorReactivar(clientas, { umbralMinimoDias: 30 }),
    [clientas]
  );

  const conteosReactivacion = useMemo(
    () => ({
      30: todasInactivas30.length,
      45: todasInactivas30.filter((item) => item.diasInactiva >= 45).length,
      60: todasInactivas30.filter((item) => item.diasInactiva >= 60).length,
      pendientesHoy: todasInactivas30.filter((item) => !item.contactadaEstaSemana).length,
    }),
    [todasInactivas30]
  );

  const listaReactivacion = useMemo(
    () =>
      todasInactivas30.filter((item) => {
        if (item.diasInactiva < umbralDias) return false;
        if (
          search &&
          !item.clienta.nombre.toLowerCase().includes(search.toLowerCase())
        ) {
          return false;
        }
        return true;
      }),
    [todasInactivas30, umbralDias, search]
  );

  const enviarMensajeReactivacion = async (item: ClientaPorReactivar) => {
    if (item.contactadaEstaSemana) {
      showToast('Ya escribiste a este cliente durante los últimos 7 días', 'info');
      return;
    }

    const { whatsappUrl } = armarEnlaceReactivacionWhatsApp({
      clienta: item.clienta,
      salonNombre,
      diasInactiva: item.diasInactiva,
      vitrinaSlug,
      vertical: verticalEfectiva,
    });

    if (!whatsappUrl) {
      showToast('Este cliente no tiene un número de WhatsApp válido', 'error');
      return;
    }

    const iso = await registrarContactoReactivacion(item.clienta.id);
    setClientas((prev) =>
      prev.map((c) =>
        c.id === item.clienta.id ? { ...c, lastReactivationContactAt: iso } : c
      )
    );

    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    showToast(`Mensaje de reactivación preparado para ${item.clienta.nombre}`, 'success');
  };

  const counts = {
    todas: clientas.length,
    '1': clientas.filter((c) => c.tipoRizoPrincipal?.startsWith('1')).length,
    '2': clientas.filter((c) => c.tipoRizoPrincipal?.startsWith('2')).length,
    '3': clientas.filter((c) => c.tipoRizoPrincipal?.startsWith('3')).length,
    '4': clientas.filter((c) => c.tipoRizoPrincipal?.startsWith('4')).length,
  };

  const opcionesRizo: OpcionFiltro<FilterRizo>[] = [
    { id: 'todas', etiqueta: 'Todos', conteo: counts.todas },
    { id: '1', etiqueta: 'Liso', conteo: counts['1'] },
    { id: '2', etiqueta: 'Ondulado', conteo: counts['2'] },
    { id: '3', etiqueta: 'Rizado', conteo: counts['3'] },
    { id: '4', etiqueta: 'Afro / Crespo', conteo: counts['4'] },
  ];

  const opcionesTramo = TRAMOS_REACTIVACION.map((tramo) => ({
    id: tramo.id,
    etiqueta: tramo.etiqueta,
    conteo: conteosReactivacion[tramo.dias],
  }));
  const tramoActivo = TRAMOS_REACTIVACION.find((tramo) => tramo.dias === umbralDias)?.id;

  const filtroRizoActivo = hairClinical.packActivo && filterRizo !== 'todas';
  const ordenPersonalizado = showFilters || sort !== 'ultima';

  return (
    <div className="min-h-screen bg-lienzo text-tinta relative pb-24 lg:pb-12">
      {/* «Nuevo cliente» es la acción coral de la vista: la cabecera va en secundario. */}
      <VelvetTopHeader
        rolOrganizacion={orgActiva?.role}
        verticalOrganizacion={orgActiva?.vertical}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
        accionPrimariaEnPagina
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
          <h1 className="m-0 text-titulo-pagina text-tinta">
            Clientes{' '}
            {!loading && (
              <span className="text-tinta-2 font-medium tabular-nums">· {clientas.length}</span>
            )}
          </h1>
          <div className="flex items-center gap-2 shrink-0">
            {puedeImportar && (
              <Btn
                size="md"
                variant="outline"
                icon={<FileUp size={16} aria-hidden="true" />}
                onClick={() => setImportadorAbierto(true)}
              >
                <span className="sm:hidden">Importar</span>
                <span className="hidden sm:inline">Importar CSV</span>
              </Btn>
            )}
            <Link href="/clientas/nueva" className={CLASE_BOTON_PRIMARIO}>
              <Plus size={18} aria-hidden="true" />
              <span>Nuevo cliente</span>
            </Link>
          </div>
        </div>

        <div
          role="group"
          aria-label="Vista de clientes"
          className="inline-flex items-center gap-1 p-1 rounded-control bg-neutro mb-4 max-w-full overflow-x-auto v-noscroll"
        >
          <button
            type="button"
            aria-pressed={tabCrm === 'directorio'}
            onClick={() => setTabCrm('directorio')}
            className={`shrink-0 inline-flex items-center gap-1.5 ${claseSegmento(tabCrm === 'directorio')}`}
          >
            <Users size={16} aria-hidden="true" />
            <span className="tabular-nums">Directorio ({clientas.length})</span>
          </button>

          <button
            type="button"
            aria-pressed={tabCrm === 'reactivar'}
            onClick={() => setTabCrm('reactivar')}
            className={`shrink-0 inline-flex items-center gap-1.5 ${claseSegmento(tabCrm === 'reactivar')}`}
          >
            <Clock size={16} aria-hidden="true" />
            <span>Por reactivar</span>
            {!loading && conteosReactivacion.pendientesHoy > 0 && (
              <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-aviso-50 text-aviso text-leyenda font-semibold tabular-nums inline-flex items-center justify-center">
                <span className="sr-only">Pendientes por escribir: </span>
                {conteosReactivacion.pendientesHoy}
              </span>
            )}
          </button>
        </div>

        {tabCrm === 'directorio' ? (
          <FilterBar
            busqueda={search}
            onBusquedaChange={setSearch}
            placeholder="Buscar por nombre o teléfono"
            etiquetaBusqueda="Buscar cliente por nombre o WhatsApp"
            acciones={
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Ordenar"
                className={`shrink-0 min-h-[44px] h-11 px-3 rounded-control border-0 inline-flex items-center gap-1.5 text-secundario font-semibold transition-colors cursor-pointer ${
                  ordenPersonalizado
                    ? 'bg-neutro text-tinta'
                    : 'bg-transparent text-tinta-2 hover:bg-neutro hover:text-tinta'
                }`}
              >
                <ArrowUpDown size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Ordenar</span>
              </button>
            }
            categorias={hairClinical.packActivo ? opcionesRizo : undefined}
            categoriaActiva={filterRizo}
            onCategoriaChange={setFilterRizo}
            etiquetaCategorias="Tipo de cabello"
          />
        ) : (
          <FilterBar
            busqueda={search}
            onBusquedaChange={setSearch}
            placeholder="Buscar por nombre o teléfono"
            etiquetaBusqueda="Buscar cliente por nombre o WhatsApp"
            categorias={opcionesTramo}
            categoriaActiva={tramoActivo}
            onCategoriaChange={(id) => {
              const tramo = TRAMOS_REACTIVACION.find((t) => t.id === id);
              if (tramo) setUmbralDias(tramo.dias);
            }}
            etiquetaCategorias="Días sin visita"
          />
        )}

        {tabCrm === 'directorio' && showFilters && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-secundario text-tinta">Ordenar por</span>
            <div
              role="group"
              aria-label="Ordenar directorio por"
              className="inline-flex items-center gap-1 p-1 rounded-control bg-neutro max-w-full overflow-x-auto v-noscroll"
            >
              {OPCIONES_ORDEN.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={sort === key}
                  onClick={() => setSort(key)}
                  className={`shrink-0 whitespace-nowrap ${claseSegmento(sort === key)}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4">
        {tabCrm === 'reactivar' ? (
          loading ? (
            <div className="space-y-2" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-shimmer h-16 rounded-control" />
              ))}
            </div>
          ) : listaReactivacion.length === 0 ? (
            <section className="text-center py-12 px-5 bg-bento rounded-bento border border-borde">
              <div className="w-12 h-12 rounded-full bg-exito-50 text-exito mx-auto mb-3.5 flex items-center justify-center">
                <CircleCheck size={24} aria-hidden="true" />
              </div>
              <h2 className="m-0 text-titulo-seccion text-tinta">
                Sin clientes inactivos en el tramo de {umbralDias}+ días
              </h2>
              <p className="mt-1.5 mb-0 max-w-sm mx-auto text-secundario text-tinta-2">
                Tus clientes habituales están al día con su frecuencia de visita en este segmento.
              </p>
            </section>
          ) : (
            <ul className="m-0 p-0 list-none border-t border-borde">
              {listaReactivacion.map((item) => {
                const { clienta: c, diasInactiva, tramo, contactadaEstaSemana, tieneTelefonoValido } =
                  item;
                const tone = hairClinical.packActivo ? toneFromTipoRizo(c.tipoRizoPrincipal) : '1';

                return (
                  <li
                    key={c.id}
                    className="min-h-16 py-3 border-b border-borde flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <AvatarV2 nombre={c.nombre} tone={tone} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/clientas/${c.id}`}
                            className="text-cuerpo font-semibold text-tinta hover:underline underline-offset-[3px] truncate"
                          >
                            {c.nombre}
                          </Link>
                          <ChipAire
                            tono={tonoTramoInactividad(tramo)}
                            icono={Clock}
                            className="tabular-nums"
                          >
                            Hace {diasInactiva} días
                          </ChipAire>
                        </div>

                        <p className="m-0 mt-0.5 text-secundario text-tinta-2 tabular-nums">
                          Última visita: {c.ultimaVisita ? formatDate(c.ultimaVisita) : '—'}
                          {c.totalVisitas > 0 ? ` · ${c.totalVisitas} visitas` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 sm:pl-3">
                      {contactadaEstaSemana ? (
                        <ChipAire tono="exito" icono={CircleCheck}>
                          Contactado esta semana
                        </ChipAire>
                      ) : (
                        <button
                          type="button"
                          disabled={!tieneTelefonoValido}
                          aria-disabled={!tieneTelefonoValido}
                          onClick={() => enviarMensajeReactivacion(item)}
                          className={`w-full sm:w-auto ${CLASE_BOTON_SECUNDARIO_COMPACTO}`}
                        >
                          <MessageCircle size={16} aria-hidden="true" />
                          <span>Reactivar por WhatsApp</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          <>
            <p className="m-0 mb-2 text-secundario text-tinta-2 tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'cliente' : 'clientes'}
              {sort === 'ultima'
                ? ' · por última visita'
                : sort === 'nombre'
                  ? ' · A–Z'
                  : ' · más visitas'}
            </p>

            {loading ? (
              <div className="space-y-2" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton-shimmer h-16 rounded-control" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <section className="text-center py-12 px-5 bg-bento rounded-bento border border-borde">
                <div className="w-12 h-12 rounded-full bg-neutro text-tinta mx-auto mb-3.5 flex items-center justify-center">
                  <Users size={24} aria-hidden="true" />
                </div>
                <h2 className="m-0 text-titulo-seccion text-tinta">
                  {search || filtroRizoActivo
                    ? 'Sin resultados para este filtro'
                    : 'Aún no tienes clientes registrados'}
                </h2>
                <p className="mt-1.5 mb-5 max-w-sm mx-auto text-secundario text-tinta-2">
                  {search || filtroRizoActivo
                    ? 'Prueba ajustando el nombre buscado.'
                    : 'Cada cliente conserva sus cotizaciones, cierres, notas de servicio y confirmaciones digitales.'}
                </p>
                {!search && !filtroRizoActivo && (
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Link href="/" className={CLASE_BOTON_SECUNDARIO}>
                      <Calculator size={18} aria-hidden="true" />
                      <span>Cotizar servicio</span>
                    </Link>
                  </div>
                )}
              </section>
            ) : (
              <ul className="m-0 p-0 list-none border-t border-borde">
                {filtered.map((c) => {
                  const tone = hairClinical.packActivo
                    ? toneFromTipoRizo(c.tipoRizoPrincipal)
                    : '1';
                  const cita = proximasCitas.get(c.id);
                  return (
                    <li key={c.id} className="border-b border-borde">
                      <Link
                        href={`/clientas/${c.id}`}
                        className="min-h-16 py-3 px-1 sm:px-2 flex items-center gap-3 text-tinta no-underline hover:bg-bento transition-colors"
                      >
                        <AvatarV2 nombre={c.nombre} tone={tone} size="md" />
                        <div className="flex-1 min-w-0 sm:flex sm:items-center sm:justify-between sm:gap-3">
                          <div className="min-w-0">
                            <p className="m-0 text-cuerpo font-semibold text-tinta truncate">
                              {c.nombre}
                            </p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta-2 tabular-nums truncate">
                              {c.ultimaVisita
                                ? `Última visita: ${formatDate(c.ultimaVisita)}`
                                : 'Sin visitas registradas'}
                              {c.totalVisitas > 0
                                ? ` · ${c.totalVisitas} ${c.totalVisitas === 1 ? 'visita' : 'visitas'}`
                                : ''}
                            </p>
                          </div>
                          <div className="mt-1.5 sm:mt-0 shrink-0 flex flex-wrap items-center gap-1.5 sm:justify-end">
                            {hairClinical.packActivo && c.tipoRizoPrincipal && (
                              <ChipAire tono="neutro-tinta" icono={Waves}>
                                {getRizoLabel(c.tipoRizoPrincipal)}
                              </ChipAire>
                            )}
                            {cita ? (
                              <ChipProximaCita cita={cita} />
                            ) : (
                              <span className="text-leyenda text-tinta-2">Sin cita</span>
                            )}
                          </div>
                        </div>
                        <ChevronRight size={18} aria-hidden="true" className="text-tinta-2 shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </main>

      {puedeImportar && orgActiva && (
        <ImportadorClientesCsv
          abierto={importadorAbierto}
          onCerrar={() => setImportadorAbierto(false)}
          organizationId={orgActiva.id}
          clientesExistentes={contactosExistentes}
          onImportado={(insertados) => {
            if (insertados > 0) void load();
          }}
        />
      )}
    </div>
  );
}
