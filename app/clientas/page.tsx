'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  Users,
  Plus,
  Filter,
  SlidersHorizontal,
  ChevronRight,
  Sparkles,
  MessageCircle,
  Check,
  Clock,
  FileUp,
} from 'lucide-react';
import ImportadorClientesCsv from '@/components/clienta/ImportadorClientesCsv';
import {
  VelvetTopHeader,
  Btn,
  AvatarV2,
  toneFromTipoRizo,
  FilterBar,
  type OpcionFiltro,
} from '@/components/v2';
import {
  armarEnlaceReactivacionWhatsApp,
  segmentarClientasPorReactivar,
  type ClientaPorReactivar,
  type TramoInactividadDias,
} from '@/lib/clientas/reactivacion';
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
  }, []);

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

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] font-sans relative pb-24 lg:pb-12">
      <VelvetTopHeader
        rolOrganizacion={orgActiva?.role}
        verticalOrganizacion={orgActiva?.vertical}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
      />

      <div className="border-b border-[#E4E4E7] pt-6 pb-4 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-end justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h1 className="m-0 font-sans text-2xl md:text-3xl font-bold tracking-tight text-[#111111] leading-tight">
                Clientes{' '}
                {!loading && (
                  <span className="text-[#52525B] font-normal tabular-nums">
                    · {clientas.length}
                  </span>
                )}
              </h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {puedeImportar && (
                <Btn
                  size="md"
                  variant="outline"
                  icon={<FileUp size={14} />}
                  onClick={() => setImportadorAbierto(true)}
                >
                  <span className="sm:hidden">Importar</span>
                  <span className="hidden sm:inline">Importar CSV</span>
                </Btn>
              )}
              <Link href="/clientas/nueva" className="no-underline">
                <Btn size="md" variant="primary" icon={<Plus size={14} />}>
                  Nuevo
                </Btn>
              </Link>
            </div>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] mb-3.5">
            <button
              type="button"
              onClick={() => setTabCrm('directorio')}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl font-sans text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border-none transition-all ${
                tabCrm === 'directorio'
                  ? 'bg-[#111111] text-white'
                  : 'bg-transparent text-[#52525B] hover:text-[#111111]'
              }`}
            >
              <Users size={14} />
              <span>Directorio ({clientas.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTabCrm('reactivar')}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl font-sans text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border-none transition-all ${
                tabCrm === 'reactivar'
                  ? 'bg-[#111111] text-white'
                  : 'bg-transparent text-[#52525B] hover:text-[#111111]'
              }`}
            >
              <Clock size={14} />
              <span>Por reactivar</span>
              {!loading && conteosReactivacion.pendientesHoy > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold tabular-nums ${
                    tabCrm === 'reactivar'
                      ? 'bg-[#B45309] text-white'
                      : 'bg-[#FFFBEB] text-[#B45309] border border-[#B45309]/30'
                  }`}
                >
                  {conteosReactivacion.pendientesHoy}
                </span>
              )}
            </button>
          </div>

          {tabCrm === 'directorio' ? (
            <FilterBar
              busqueda={search}
              onBusquedaChange={setSearch}
              placeholder="Buscar cliente por nombre o WhatsApp…"
              acciones={
                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  aria-label="Ordenar"
                  className={`min-h-[38px] px-3 rounded-lg border-none flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    showFilters || sort !== 'ultima'
                      ? 'bg-[#F4F4F5] text-[#111111]'
                      : 'bg-transparent text-[#52525B] hover:bg-[#FAFAFA] hover:text-[#111111]'
                  }`}
                >
                  <Filter size={13} />
                  Ordenar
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
              placeholder="Buscar cliente por nombre o WhatsApp…"
              categorias={opcionesTramo}
              categoriaActiva={tramoActivo}
              onCategoriaChange={(id) => {
                const tramo = TRAMOS_REACTIVACION.find((t) => t.id === id);
                if (tramo) setUmbralDias(tramo.dias);
              }}
              etiquetaCategorias="Días sin visita"
            />
          )}
        </div>
      </div>

      {tabCrm === 'directorio' && showFilters && (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-3.5">
          <section className="bg-white rounded-xl border border-[#E4E4E7] p-4">
            <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-[#52525B] block mb-2.5">
              Ordenar directorio por
            </span>
            <div className="flex gap-2 flex-wrap">
              {[
                { key: 'ultima', label: 'Última visita' },
                { key: 'nombre', label: 'Nombre A–Z' },
                { key: 'visitas', label: 'Más visitas' },
              ].map(({ key, label }) => {
                const active = sort === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSort(key as SortKey)}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]'
                        : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7] hover:border-[#E4E4E7] hover:text-[#111111]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-4">
        {tabCrm === 'reactivar' ? (
          loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton-shimmer h-24 rounded-xl" />
              ))}
            </div>
          ) : listaReactivacion.length === 0 ? (
            <section className="text-center py-12 px-5 bg-white rounded-xl border border-[#E4E4E7]">
              <div className="w-14 h-14 rounded-xl bg-[#F0FDF4] border border-[#15803D]/25 mx-auto mb-3.5 flex items-center justify-center text-[#15803D]">
                <Check size={24} />
              </div>
              <h2 className="m-0 font-display text-xl font-semibold text-[#111111]">
                Sin clientes inactivos en el tramo de {umbralDias}+ días
              </h2>
              <p className="mt-1.5 mb-0 max-w-sm mx-auto text-xs text-[#52525B] leading-relaxed">
                Tus clientes habituales están al día con su frecuencia de visita en este segmento.
              </p>
            </section>
          ) : (
            <div className="space-y-3">
              {listaReactivacion.map((item) => {
                const { clienta: c, diasInactiva, tramo, contactadaEstaSemana, tieneTelefonoValido } =
                  item;
                const tone = hairClinical.packActivo ? toneFromTipoRizo(c.tipoRizoPrincipal) : '1';

                return (
                  <article
                    key={c.id}
                    className="bg-white rounded-xl border border-[#E4E4E7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <AvatarV2 nombre={c.nombre} tone={tone} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/clientas/${c.id}`}
                            className="font-sans text-base font-bold text-[#111111] hover:underline no-underline truncate"
                          >
                            {c.nombre}
                          </Link>
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold tabular-nums border ${
                              tramo === 60
                                ? 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/35'
                                : tramo === 45
                                  ? 'bg-[#F4F4F5] text-[#27272A] border-[#E4E4E7]'
                                  : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7]'
                            }`}
                          >
                            Hace {diasInactiva} días
                          </span>
                        </div>

                        <p className="m-0 mt-1 text-xs text-[#52525B] tabular-nums">
                          Última visita: {c.ultimaVisita ? formatDate(c.ultimaVisita) : '—'}
                          {c.totalVisitas > 0 ? ` · ${c.totalVisitas} visitas` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {contactadaEstaSemana ? (
                        <span className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F0FDF4] border border-[#15803D]/25 text-[#15803D] font-sans text-xs font-bold inline-flex items-center gap-1.5">
                          <Check size={14} />
                          <span>Contactado esta semana</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!tieneTelefonoValido}
                          onClick={() => enviarMensajeReactivacion(item)}
                          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed border-none"
                        >
                          <MessageCircle size={15} />
                          <span>Reactivar por WhatsApp</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          <>
            <div className="flex justify-between items-center mb-3">
              <span className="font-mono text-xs font-semibold text-[#71717A] tabular-nums">
                {filtered.length} {filtered.length === 1 ? 'cliente' : 'clientes'}
                {sort === 'ultima'
                  ? ' · por última visita'
                  : sort === 'nombre'
                    ? ' · A–Z'
                    : ' · más visitas'}
              </span>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton-shimmer h-20 rounded-xl" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-12 px-5 bg-white rounded-xl border border-[#E4E4E7]">
                <div className="w-14 h-14 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] mx-auto mb-3.5 flex items-center justify-center">
                  <Users size={24} className="text-[#111111]" />
                </div>
                <h2 className="m-0 font-sans text-base md:text-lg font-bold tracking-tight text-[#111111]">
                  {search || filtroRizoActivo
                    ? 'Sin resultados para este filtro'
                    : 'Aún no tienes clientes registrados'}
                </h2>
                <p className="mt-1.5 mb-5 max-w-sm mx-auto text-xs text-[#52525B] leading-relaxed">
                  {search || filtroRizoActivo
                    ? 'Prueba ajustando el nombre buscado.'
                    : 'Cada cliente conserva sus cotizaciones, cierres, notas de servicio y confirmaciones digitales.'}
                </p>
                {!search && !filtroRizoActivo && (
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <Link href="/clientas/nueva" className="no-underline">
                      <Btn variant="primary" size="md" icon={<Plus size={14} />}>
                        Registrar cliente
                      </Btn>
                    </Link>
                    <Link href="/" className="no-underline">
                      <Btn variant="outline" size="md" icon={<Sparkles size={14} />}>
                        Cotizar servicio
                      </Btn>
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filtered.map((c) => {
                  const tone = hairClinical.packActivo
                    ? toneFromTipoRizo(c.tipoRizoPrincipal)
                    : '1';
                  return (
                    <Link
                      key={c.id}
                      href={`/clientas/${c.id}`}
                      className="stagger-item block no-underline"
                    >
                      <article className="bg-white rounded-xl p-4 border border-[#E4E4E7] hover:border-[#E4E4E7] transition-all flex items-center gap-3.5">
                        <AvatarV2 nombre={c.nombre} tone={tone} size="md" />
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-baseline gap-2">
                            <h3 className="m-0 font-sans text-base font-bold tracking-tight text-[#111111] truncate">
                              {c.nombre}
                            </h3>
                            {c.ultimaVisita && (
                              <span className="font-mono text-[11px] font-semibold text-[#71717A] tabular-nums shrink-0">
                                {formatDate(c.ultimaVisita)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                            {hairClinical.packActivo && c.tipoRizoPrincipal && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] text-[11px] font-bold">
                                {getRizoLabel(c.tipoRizoPrincipal)}
                              </span>
                            )}
                            {c.edad > 0 && (
                              <span className="text-xs text-[#52525B] tabular-nums">
                                {c.edad} años
                              </span>
                            )}
                            {c.totalVisitas > 0 && (
                              <span
                                className={`ml-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${
                                  c.totalVisitas >= 5
                                    ? 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/25'
                                    : 'bg-[#FAFAFA] text-[#52525B] border-[#E4E4E7]'
                                }`}
                              >
                                {c.totalVisitas}× {c.totalVisitas === 1 ? 'visita' : 'visitas'}
                              </span>
                            )}
                          </div>
                        </div>
                        <ChevronRight size={17} className="text-[#71717A] shrink-0" />
                      </article>
                    </Link>
                  );
                })}
              </div>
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
