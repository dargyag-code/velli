'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Baby,
  Calculator,
  Check,
  CircleCheck,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  MessageCircle,
  Pencil,
  Phone,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  UserCheck,
  UserPlus,
  Waves,
  X,
} from 'lucide-react';
import { Btn, VelvetTopHeader } from '@/components/v2';
import ChipAire from '@/components/aire/ChipAire';
import {
  CLASE_BENTO,
  CLASE_BOTON_DESTRUCTIVO_CONFIRMAR,
  CLASE_BOTON_FANTASMA,
  CLASE_BOTON_PRIMARIO,
  CLASE_BOTON_SECUNDARIO,
  CLASE_TARJETA,
  CLASE_TITULO_SECCION,
  claseSegmento,
  clasePestanaSubrayada,
} from '@/components/aire/clases';
import ChipEstadoCotizacion from '@/components/cotizador/ChipEstadoCotizacion';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import HistorialTimeline from '@/components/clienta/HistorialTimeline';
import SeguridadLegal from '@/components/clienta/SeguridadLegal';
import ListaPorCobrar from '@/components/cotizador/ListaPorCobrar';
import { getClientaById, getConsultasByClienta, deleteClienta, updateClienta } from '@/lib/db';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import {
  CATALOGO_VARIABLES,
  calcularTotalesNetosCotizacionConAjustes,
  formatearPrecioCop,
  listarAjustesCotizaciones,
  listarCotizacionesOperativasSilla,
  listarCotizacionesPorClienta,
  type Cotizacion,
  type CotizacionAjuste,
  type VariablesCotizacion,
} from '@/lib/cotizador';
import { ultimaFormulaDeCotizaciones } from '@/lib/cotizador/ultimaFormula';
import { canPerformOrgAction } from '@/lib/organizations';
import { Clienta, Consulta } from '@/lib/types';
import { formatDate, getRizoLabel } from '@/lib/utils';
import { showToast } from '@/lib/toast';
import { resolveFotoUrl, resolveFotoUrls } from '@/lib/storage';
import { obtenerOrganizacionActivaPanel, type OrganizacionPanelResumen } from '@/lib/vitrina';
import { enlaceWhatsApp } from '@/lib/whatsapp';

type Tab = 'info' | 'historial' | 'galeria';

const ID_PESTANA = (tab: Tab) => `ficha-pestana-${tab}`;
const ID_PANEL = (tab: Tab) => `ficha-panel-${tab}`;

function etiquetaVariable<T extends string>(
  opciones: ReadonlyArray<{ valor: T; etiqueta: string }>,
  valor?: T
): string | null {
  if (!valor) return null;
  return opciones.find((o) => o.valor === valor)?.etiqueta ?? valor;
}

function chipsVariablesCapilares(variables?: VariablesCotizacion): string[] {
  if (!variables) return [];
  const res: string[] = [];
  const largo = etiquetaVariable(CATALOGO_VARIABLES.largo, variables.largo?.valor);
  const densidad = etiquetaVariable(CATALOGO_VARIABLES.densidad, variables.densidad?.valor);
  const estado = etiquetaVariable(CATALOGO_VARIABLES.estado, variables.estado?.valor);
  const canas = etiquetaVariable(CATALOGO_VARIABLES.canas, variables.canas?.valor);

  if (largo) res.push(`Largo: ${largo}`);
  if (densidad) res.push(`Densidad: ${densidad}`);
  if (estado) res.push(`Fibra: ${estado}`);
  if (canas) res.push(`Canas: ${canas}`);
  return res;
}

/** Especialista que más veces atendió al cliente (sin contar anuladas). */
function especialistaHabitual(cotizaciones: Cotizacion[]): string | null {
  const conteo = new Map<string, number>();
  for (const cot of cotizaciones) {
    if (cot.estado === 'anulada') continue;
    const nombre = cot.estilistaNombre?.trim();
    if (nombre) conteo.set(nombre, (conteo.get(nombre) ?? 0) + 1);
  }
  let mejor: string | null = null;
  let maximo = 0;
  for (const [nombre, veces] of conteo) {
    if (veces > maximo) {
      mejor = nombre;
      maximo = veces;
    }
  }
  return mejor;
}

function SeccionCotizacionesClienta({
  cotizaciones,
  ajustesPorCotizacion,
  clientaId,
  mostrarChipsCapilares,
  etiquetaShortWorkspace,
}: {
  cotizaciones: Cotizacion[];
  ajustesPorCotizacion: Record<string, CotizacionAjuste[]>;
  clientaId: string;
  mostrarChipsCapilares: boolean;
  etiquetaShortWorkspace: string;
}) {
  if (cotizaciones.length === 0) {
    return (
      <section className="bg-bento rounded-bento border border-borde px-5 py-8 text-center">
        <div className="w-12 h-12 rounded-full bg-neutro text-tinta mx-auto mb-3 flex items-center justify-center">
          <FileText size={22} aria-hidden="true" />
        </div>
        <h2 className="m-0 text-subtitulo text-tinta">Sin cotizaciones ni cierres aún</h2>
        <p className="text-secundario text-tinta-2 mt-1 mb-4 max-w-xs mx-auto">
          Genera una cotización para registrar tarifas, insumos y cierres financieros de este cliente.
        </p>
        <Link href={`/?clientaId=${clientaId}`} className={CLASE_BOTON_SECUNDARIO}>
          <Calculator size={18} aria-hidden="true" />
          <span>Cotizar en {etiquetaShortWorkspace}</span>
        </Link>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <h2 className={`${CLASE_TITULO_SECCION} tabular-nums`}>
        Historial de cotizaciones ({cotizaciones.length})
      </h2>

      <ul className="m-0 p-0 list-none border-t border-borde">
        {cotizaciones.map((cot) => {
          const instanteCobro = cot.cobradoAt || cot.createdAt || '';
          const fechaLegible = instanteCobro ? formatDate(instanteCobro) : 'Reciente';
          const ajustesCot = ajustesPorCotizacion[cot.id] ?? [];
          const montoMostrado =
            cot.estado === 'cobrada'
              ? ajustesCot.length > 0
                ? calcularTotalesNetosCotizacionConAjustes(cot, ajustesCot).precioCobradoNeto
                : (cot.precioCobrado ?? cot.precioCotizado)
              : cot.precioCotizado;
          const consentimientoDigital = cot.perfilExtendido?.['consentimientoAceptado'] === true;
          const etiquetasVars = mostrarChipsCapilares
            ? chipsVariablesCapilares(cot.variables)
            : [];
          const especialista = cot.estilistaNombre?.trim() || 'Especialista del estudio';

          return (
            <li
              key={cot.id}
              className="min-h-16 py-3 border-b border-borde flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <h3 className="m-0 text-cuerpo font-semibold text-tinta">{cot.servicioNombre}</h3>
                <p className="m-0 mt-0.5 text-secundario text-tinta-2 tabular-nums">
                  {fechaLegible} · con {especialista}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <ChipEstadoCotizacion estado={cot.estado} />
                  {consentimientoDigital && (
                    <ChipAire tono="info" icono={ShieldCheck}>
                      Confirmación digital registrada
                    </ChipAire>
                  )}
                  {etiquetasVars.map((v) => (
                    <ChipAire key={v} tono="neutro" icono={SlidersHorizontal}>
                      {v}
                    </ChipAire>
                  ))}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-cuerpo font-semibold text-tinta tabular-nums">
                  {formatearPrecioCop(montoMostrado)}
                </div>
                <div className="text-leyenda text-tinta-2">
                  {cot.estado === 'cobrada' ? 'Valor cobrado' : 'Valor cotizado'}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function GaleriaTab({ consultas }: { consultas: Consulta[] }) {
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [lightbox]);

  const visitasConFotos = [...consultas]
    .reverse()
    .filter(
      (c) => (c.fotoAnalisis && c.fotoAnalisis.length > 0) || c.fotoAntes || c.fotoDespues
    );

  const primera =
    visitasConFotos.length >= 2 ? visitasConFotos[visitasConFotos.length - 1] : null;
  const ultima = visitasConFotos.length >= 2 ? visitasConFotos[0] : null;
  const fotoP = primera?.fotoAntes || primera?.fotoDespues || primera?.fotoAnalisis?.[0];
  const fotoU = ultima?.fotoDespues || ultima?.fotoAntes || ultima?.fotoAnalisis?.[0];

  if (visitasConFotos.length === 0) {
    return (
      <section className="bg-bento rounded-bento border border-borde text-center py-12 px-5">
        <div className="w-12 h-12 rounded-full bg-neutro text-tinta mx-auto mb-3.5 flex items-center justify-center">
          <ImageIcon size={22} aria-hidden="true" />
        </div>
        <h2 className="m-0 text-subtitulo text-tinta">Aún no hay fotografías</h2>
        <p className="text-secundario text-tinta-2 mt-1 mb-0">
          Los registros visuales de antes y después por visita aparecerán aquí.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <p className="m-0 text-secundario text-tinta-2">
        Fotos privadas de seguimiento técnico: solo se ven dentro del estudio.
      </p>

      {fotoP && fotoU && (
        <section className={CLASE_BENTO}>
          <h2 className="m-0 mb-3 text-subtitulo text-tinta">
            Evolución entre primera y última visita
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { foto: fotoP, label: 'Primera', sub: formatDate(primera!.fecha) },
              { foto: fotoU, label: 'Última', sub: formatDate(ultima!.fecha) },
            ].map(({ foto, label, sub }) => (
              <figure key={label} className="m-0">
                <button
                  type="button"
                  onClick={() => setLightbox(foto!)}
                  aria-label={`Ampliar foto · ${label} visita`}
                  className="block w-full bg-transparent border-0 p-0 cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={foto}
                    alt={`${label} visita`}
                    className="block w-full aspect-square object-cover rounded-foto"
                  />
                </button>
                <figcaption className="mt-2 text-secundario text-tinta">
                  <span className="font-semibold">{label}</span>{' '}
                  <span className="text-tinta-2 tabular-nums">· {sub}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {visitasConFotos.map((c) => {
        const fotos: { url: string; label: string }[] = [];
        if (c.fotoAntes) fotos.push({ url: c.fotoAntes, label: 'Antes' });
        if (c.fotoDespues) fotos.push({ url: c.fotoDespues, label: 'Después' });
        (c.fotoAnalisis || []).forEach((url, i) =>
          fotos.push({ url, label: `Foto ${i + 1}` })
        );

        return (
          <section key={c.id}>
            <h3 className="m-0 mb-3 text-secundario font-semibold text-tinta tabular-nums">
              Visita {c.numeroConsulta}{' '}
              <span className="font-medium text-tinta-2">· {formatDate(c.fecha)}</span>
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {fotos.map(({ url, label }, i) => (
                <figure key={i} className="m-0">
                  <button
                    type="button"
                    onClick={() => setLightbox(url)}
                    aria-label={`Ampliar foto · ${label}`}
                    className="block w-full bg-transparent border-0 p-0 cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={label}
                      className="block w-full aspect-square object-cover rounded-foto"
                    />
                  </button>
                  <figcaption className="mt-1.5 text-leyenda text-tinta-2">{label}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        );
      })}

      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto ampliada"
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-tinta flex items-center justify-center p-4 veli-fade-enter"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Cerrar"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-lienzo hover:bg-bento border border-borde text-tinta flex items-center justify-center cursor-pointer transition-colors"
          >
            <X size={18} aria-hidden="true" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt="Foto completa"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-foto"
          />
        </div>
      )}
    </div>
  );
}

export default function ClientaPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [orgActiva, setOrgActiva] = useState<OrganizacionPanelResumen | null | undefined>(
    undefined
  );
  const { hairClinical, etiquetaWorkspace } = useVerticalPacks(orgActiva);

  const [clienta, setClienta] = useState<Clienta | null>(null);
  const [consultas, setConsultas] = useState<Consulta[]>([]);
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>([]);
  const [ajustesPorCotizacion, setAjustesPorCotizacion] = useState<
    Record<string, CotizacionAjuste[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('info');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [cotizacionesRefresh, setCotizacionesRefresh] = useState(0);

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<Clienta>>({});
  const [edadTexto, setEdadTexto] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [saveOk, setSaveOk] = useState(false);

  const cargarCotizacionesSegunRol = useCallback(
    async (org: OrganizacionPanelResumen | null) => {
      if (org?.role === 'specialist') {
        const cotsSpec = await listarCotizacionesOperativasSilla(org.id, {
          soloPorCobrar: false,
          clientaId: id,
        }).catch(() => [] as Cotizacion[]);
        return { cots: cotsSpec, ajustesMap: {} as Record<string, CotizacionAjuste[]> };
      }
      const cotsAdmin = await listarCotizacionesPorClienta(id).catch(() => [] as Cotizacion[]);
      const cobradasIds = cotsAdmin.filter((x) => x.estado === 'cobrada').map((x) => x.id);
      const ajustes =
        cobradasIds.length > 0
          ? await listarAjustesCotizaciones({ cotizacionIds: cobradasIds }).catch(
              () => [] as CotizacionAjuste[]
            )
          : [];
      const ajustesMap: Record<string, CotizacionAjuste[]> = {};
      for (const aj of ajustes) {
        if (!ajustesMap[aj.cotizacionId]) ajustesMap[aj.cotizacionId] = [];
        ajustesMap[aj.cotizacionId].push(aj);
      }
      return { cots: cotsAdmin, ajustesMap };
    },
    [id]
  );

  const load = useCallback(async () => {
    try {
      const [c, cs, org] = await Promise.all([
        getClientaById(id),
        getConsultasByClienta(id),
        obtenerOrganizacionActivaPanel().catch(() => null),
      ]);
      setOrgActiva(org);
      const { cots, ajustesMap } = await cargarCotizacionesSegunRol(org);
      const withSignedPhotos = await Promise.all(
        cs.map(async (consulta) => {
          const [fotoAntes, fotoDespues, fotoAnalisis] = await Promise.all([
            resolveFotoUrl(consulta.fotoAntes),
            resolveFotoUrl(consulta.fotoDespues),
            resolveFotoUrls(consulta.fotoAnalisis),
          ]);
          return {
            ...consulta,
            fotoAntes,
            fotoDespues,
            fotoAnalisis: fotoAnalisis.length ? fotoAnalisis : undefined,
          };
        })
      );
      setClienta(c || null);
      setConsultas(withSignedPhotos);
      setCotizaciones(cots);
      setAjustesPorCotizacion(ajustesMap);
    } finally {
      setLoading(false);
    }
  }, [id, cargarCotizacionesSegunRol]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (cotizacionesRefresh === 0) return;
    cargarCotizacionesSegunRol(orgActiva ?? null)
      .then(({ cots, ajustesMap }) => {
        setCotizaciones(cots);
        setAjustesPorCotizacion(ajustesMap);
      })
      .catch(() => {});
  }, [cotizacionesRefresh, orgActiva, cargarCotizacionesSegunRol]);

  const resumenFinanciero = useMemo(() => {
    const cobradas = cotizaciones.filter((c) => c.estado === 'cobrada');
    const totalInvertido = cobradas.reduce((acc, c) => {
      const ajustes = ajustesPorCotizacion[c.id] ?? [];
      if (ajustes.length > 0) {
        return acc + calcularTotalesNetosCotizacionConAjustes(c, ajustes).precioCobradoNeto;
      }
      return acc + (c.precioCobrado ?? c.precioCotizado);
    }, 0);
    return {
      cantidadCierres: cobradas.length,
      totalInvertido,
    };
  }, [cotizaciones, ajustesPorCotizacion]);

  const ultimaFormula = useMemo(() => ultimaFormulaDeCotizaciones(cotizaciones), [cotizaciones]);
  const especialistaFrecuente = useMemo(() => especialistaHabitual(cotizaciones), [cotizaciones]);

  const startEditing = () => {
    if (!clienta) return;
    setEditData({
      nombre: clienta.nombre,
      edad: clienta.edad,
      telefono: clienta.telefono,
      email: clienta.email || '',
      alergias: clienta.alergias || '',
      condicionesMedicas: clienta.condicionesMedicas || '',
      medicamentos: clienta.medicamentos || '',
      embarazo: clienta.embarazo,
      nivelEstres: clienta.nivelEstres,
    });
    setEdadTexto(clienta.edad > 0 ? String(clienta.edad) : '');
    setEditing(true);
    setTab('info');
  };

  const cancelEditing = () => {
    setEditing(false);
    setEditData({});
    setEdadTexto('');
    setSaveOk(false);
  };

  const saveEditing = async () => {
    if (!clienta) return;
    setSaving(true);
    try {
      const edadNum = edadTexto.trim() === '' ? 0 : Math.max(0, Number(edadTexto) || 0);
      const updated: Clienta = {
        ...clienta,
        nombre: (editData.nombre ?? clienta.nombre).trim() || clienta.nombre,
        edad: edadNum,
        telefono: editData.telefono ?? clienta.telefono,
        email: editData.email || undefined,
        nivelEstres: (editData.nivelEstres as Clienta['nivelEstres']) ?? clienta.nivelEstres,
        embarazo: editData.embarazo ?? clienta.embarazo,
        alergias: editData.alergias || undefined,
        condicionesMedicas: editData.condicionesMedicas || undefined,
        medicamentos: editData.medicamentos || undefined,
      };
      await updateClienta(updated);
      setClienta(updated);
      setSaveOk(true);
      showToast('Cliente actualizado', 'success');
      setTimeout(() => {
        setEditing(false);
        setSaveOk(false);
      }, 1200);
    } catch (e) {
      console.error('[clientas.update]', e);
      showToast('No se pudieron guardar los cambios', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteClienta(id);
      showToast(`${clienta?.nombre || 'Cliente'} eliminado`, 'success');
      router.push('/clientas');
    } catch (e) {
      console.error('[clientas.delete]', e);
      showToast('No se pudo eliminar el cliente', 'error');
      setDeleting(false);
    }
  };

  const handleWhatsApp = () => {
    if (!clienta?.telefono) return;
    const url = enlaceWhatsApp(clienta.telefono);
    if (!url) {
      showToast('Ese teléfono no sirve para WhatsApp. Revisa que tenga 10 dígitos.', 'error');
      return;
    }
    window.open(url, '_blank');
  };

  const botonIcono =
    'w-11 h-11 shrink-0 rounded-control inline-flex items-center justify-center cursor-pointer transition-colors';

  if (loading) {
    return (
      <div className="min-h-screen bg-lienzo" aria-busy="true">
        <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-4">
          <div className="skeleton-shimmer h-11 w-11 rounded-control" />
          <div className="skeleton-shimmer h-9 w-64 rounded-control" />
          <div className="skeleton-shimmer h-5 w-48 rounded-control" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton-shimmer h-16 rounded-control" />
          ))}
        </main>
      </div>
    );
  }

  if (!clienta) {
    return (
      <div className="min-h-screen bg-lienzo">
        <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Volver"
            className={`${botonIcono} bg-transparent hover:bg-neutro border-0 text-tinta`}
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div className="py-12 text-center">
            <h1 className="m-0 text-titulo-pagina text-tinta">Cliente no encontrado</h1>
            <Link
              href="/clientas"
              className="inline-flex items-center min-h-[44px] mt-4 text-secundario font-semibold text-tinta underline underline-offset-[3px]"
            >
              Volver a clientes
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const ultimaConsulta = consultas.at(-1);
  const totalEventosHistorial = hairClinical.packActivo
    ? cotizaciones.length + consultas.length
    : cotizaciones.length;
  const atenciones = clienta.totalVisitas || resumenFinanciero.cantidadCierres;
  const clienteActivo = resumenFinanciero.cantidadCierres > 0 || clienta.totalVisitas > 0;
  const puedeEliminar = canPerformOrgAction(
    orgActiva ? { role: orgActiva.role, active: true } : null,
    'clients:delete'
  );
  const tabsFicha: { key: Tab; label: string }[] = [
    { key: 'info', label: 'Info' },
    { key: 'historial', label: `Historial · ${totalEventosHistorial}` },
    { key: 'galeria', label: 'Galería' },
  ];

  const datosContacto: { label: string; value: string; tabular?: boolean }[] = [
    { label: 'WhatsApp / Teléfono', value: clienta.telefono || '—', tabular: true },
    { label: 'Email', value: clienta.email || '—' },
    ...(especialistaFrecuente ? [{ label: 'Especialista habitual', value: especialistaFrecuente }] : []),
    { label: 'Edad', value: clienta.edad ? `${clienta.edad} años` : '—', tabular: true },
    ...(hairClinical.packActivo
      ? [
          {
            label: 'Nivel de estrés',
            value: clienta.nivelEstres
              ? clienta.nivelEstres.charAt(0).toUpperCase() + clienta.nivelEstres.slice(1)
              : '—',
          },
        ]
      : []),
    { label: 'Registro', value: formatDate(clienta.fechaRegistro), tabular: true },
  ];

  return (
    <div className="min-h-screen bg-lienzo text-tinta relative pb-16">
      {/* «Cotizar» es la acción coral de la ficha: la cabecera va en secundario. */}
      <VelvetTopHeader
        rolOrganizacion={orgActiva?.role ?? null}
        verticalOrganizacion={orgActiva?.vertical ?? null}
        verticalesActivasOrganizacion={orgActiva?.verticalesActivas}
        accionPrimariaEnPagina
      />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6">
        {/* Cabecera contextual */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Volver"
              className={`${botonIcono} -ml-2 bg-transparent hover:bg-neutro border-0 text-tinta`}
            >
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="m-0 text-titulo-pagina text-tinta truncate">{clienta.nombre}</h1>
              <p className="m-0 mt-1 text-secundario text-tinta-2 tabular-nums">
                Cliente desde {clienta.fechaRegistro.slice(0, 4)} · {atenciones}{' '}
                {atenciones === 1 ? 'atención' : 'atenciones'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {editing ? (
              <button
                type="button"
                onClick={cancelEditing}
                aria-label="Cancelar edición"
                className={`${botonIcono} bg-transparent hover:bg-neutro border-0 text-tinta`}
              >
                <X size={20} aria-hidden="true" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={startEditing}
                  aria-label="Editar"
                  className={`${botonIcono} bg-transparent hover:bg-neutro border-0 text-tinta`}
                >
                  <Pencil size={18} aria-hidden="true" />
                </button>
                {puedeEliminar && (
                  <button
                    type="button"
                    onClick={() => setShowDelete(true)}
                    aria-label="Eliminar cliente"
                    className={`${botonIcono} bg-lienzo hover:bg-error-50 border border-error text-error`}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {hairClinical.packActivo && clienta.tipoRizoPrincipal && (
            <ChipAire tono="neutro-tinta" icono={Waves}>
              {getRizoLabel(clienta.tipoRizoPrincipal)}
            </ChipAire>
          )}
          {clienteActivo ? (
            <ChipAire tono="neutro-tinta" icono={UserCheck}>
              Cliente activo
            </ChipAire>
          ) : (
            <ChipAire tono="neutro" icono={UserPlus}>
              Cliente nuevo
            </ChipAire>
          )}
          {resumenFinanciero.cantidadCierres > 0 && (
            <ChipAire tono="exito" icono={CircleCheck} className="tabular-nums">
              {resumenFinanciero.cantidadCierres}{' '}
              {resumenFinanciero.cantidadCierres === 1 ? 'cierre' : 'cierres'}
            </ChipAire>
          )}
        </div>

        <dl className="m-0 mt-5 grid grid-cols-3 bg-bento rounded-bento border border-borde divide-x divide-borde">
          <div className="py-3.5 px-2.5 text-center min-w-0">
            <dt className="text-secundario text-tinta-2">Servicios cobrados</dt>
            <dd className="m-0 text-cifra-kpi text-tinta tabular-nums mt-0.5 sm:text-cifra-kpi-escritorio">
              {resumenFinanciero.cantidadCierres}
            </dd>
            <dd className="m-0 text-leyenda text-tinta-2 tabular-nums">
              {cotizaciones.length} cotiz.
            </dd>
          </div>

          <div className="py-3.5 px-2.5 text-center min-w-0">
            <dt className="text-secundario text-tinta-2">Inversión total</dt>
            <dd className="m-0 text-cuerpo font-semibold text-tinta tabular-nums mt-1 truncate">
              {formatearPrecioCop(resumenFinanciero.totalInvertido)}
            </dd>
            <dd className="m-0 text-leyenda text-tinta-2">en el estudio</dd>
          </div>

          <div className="py-3.5 px-2.5 text-center min-w-0">
            <dt className="text-secundario text-tinta-2">Última visita</dt>
            <dd className="m-0 text-cuerpo font-semibold text-tinta tabular-nums mt-1 truncate">
              {clienta.ultimaVisita
                ? formatDate(clienta.ultimaVisita).split(' ').slice(0, 2).join(' ')
                : '—'}
            </dd>
            <dd className="m-0 text-leyenda text-tinta-2 tabular-nums">
              {atenciones} {atenciones === 1 ? 'atención' : 'atenciones'}
            </dd>
          </div>
        </dl>

        {!editing && (
          <div className="flex flex-wrap gap-2.5 mt-5">
            <Link
              href={`/?clientaId=${clienta.id}`}
              className={`basis-full sm:basis-auto ${CLASE_BOTON_PRIMARIO}`}
            >
              <Calculator size={18} aria-hidden="true" />
              <span>Cotizar en {etiquetaWorkspace.shortLabel}</span>
            </Link>
            {clienta.telefono && (
              <>
                <a href={`tel:${clienta.telefono}`} className={`flex-1 sm:flex-none ${CLASE_BOTON_SECUNDARIO}`}>
                  <Phone size={18} aria-hidden="true" />
                  <span>Llamar</span>
                </a>
                <button
                  type="button"
                  onClick={handleWhatsApp}
                  className={`flex-1 sm:flex-none ${CLASE_BOTON_SECUNDARIO}`}
                >
                  <MessageCircle size={18} aria-hidden="true" />
                  <span>WhatsApp</span>
                </button>
              </>
            )}
          </div>
        )}

        {editing ? (
          <section className={`${CLASE_BENTO} mt-5 space-y-4`} aria-labelledby="ficha-editar-titulo">
            <h2 id="ficha-editar-titulo" className={CLASE_TITULO_SECCION}>
              Editar cliente
            </h2>
            <Input
              label="Nombre completo *"
              value={String(editData.nombre ?? '')}
              onChange={(e) => setEditData((p) => ({ ...p, nombre: e.target.value }))}
              placeholder="Nombre del cliente"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Edad"
                type="number"
                inputMode="numeric"
                value={edadTexto}
                onChange={(e) => setEdadTexto(e.target.value)}
                placeholder="Años"
                className="tabular-nums"
              />
              <Input
                label="WhatsApp / Teléfono"
                type="tel"
                value={String(editData.telefono ?? '')}
                onChange={(e) => setEditData((p) => ({ ...p, telefono: e.target.value }))}
                placeholder="+57 300 123 4567"
                className="tabular-nums"
              />
            </div>
            <Input
              label="Email"
              type="email"
              value={String(editData.email ?? '')}
              onChange={(e) => setEditData((p) => ({ ...p, email: e.target.value }))}
              placeholder="cliente@ejemplo.co"
            />

            {hairClinical.packActivo ? (
              <>
                <div>
                  <span className="block text-secundario text-tinta mb-1.5">Nivel de estrés</span>
                  <div
                    role="group"
                    aria-label="Nivel de estrés"
                    className="grid grid-cols-3 gap-1 p-1 rounded-control bg-neutro"
                  >
                    {(['bajo', 'medio', 'alto'] as const).map((nivel) => {
                      const active = editData.nivelEstres === nivel;
                      return (
                        <button
                          key={nivel}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setEditData((p) => ({ ...p, nivelEstres: nivel }))}
                          className={claseSegmento(active)}
                        >
                          {nivel.charAt(0).toUpperCase() + nivel.slice(1)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-borde pt-4 space-y-4">
                  <h3 className="m-0 text-subtitulo text-tinta">Datos de salud capilar</h3>

                  <div>
                    <span className="block text-secundario text-tinta mb-1.5">
                      ¿Embarazo o lactancia?
                    </span>
                    <div
                      role="group"
                      aria-label="¿Embarazo o lactancia?"
                      className="grid grid-cols-2 gap-1 p-1 rounded-control bg-neutro"
                    >
                      {[
                        { v: true, label: 'Sí' },
                        { v: false, label: 'No' },
                      ].map(({ v, label }) => {
                        const active = (editData.embarazo ?? false) === v;
                        return (
                          <button
                            key={String(v)}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setEditData((p) => ({ ...p, embarazo: v }))}
                            className={claseSegmento(active)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Input
                    label="Alergias o sensibilidad química"
                    value={String(editData.alergias ?? '')}
                    onChange={(e) => setEditData((p) => ({ ...p, alergias: e.target.value }))}
                    placeholder="Opcional — ej. PPD, amoníaco…"
                  />
                  <Input
                    label="Condiciones médicas relevantes"
                    value={String(editData.condicionesMedicas ?? '')}
                    onChange={(e) =>
                      setEditData((p) => ({ ...p, condicionesMedicas: e.target.value }))
                    }
                    placeholder="Tiroides, dermatitis, etc."
                  />
                  <Input
                    label="Medicamentos o notas relevantes"
                    value={String(editData.medicamentos ?? '')}
                    onChange={(e) => setEditData((p) => ({ ...p, medicamentos: e.target.value }))}
                    placeholder="Opcional"
                  />
                </div>
              </>
            ) : (
              <div className="border-t border-borde pt-4 space-y-4">
                <h3 className="m-0 text-subtitulo text-tinta">
                  Sensibilidades, alergias y notas del servicio
                </h3>

                <Input
                  label="Sensibilidades o alergias conocidas"
                  value={String(editData.alergias ?? '')}
                  onChange={(e) => setEditData((p) => ({ ...p, alergias: e.target.value }))}
                  placeholder="Opcional — ej. acrilatos, látex, adhesivos…"
                />
                <Input
                  label="Antecedentes o cuidados especiales"
                  value={String(editData.condicionesMedicas ?? '')}
                  onChange={(e) =>
                    setEditData((p) => ({ ...p, condicionesMedicas: e.target.value }))
                  }
                  placeholder="Piel sensible, precauciones, etc."
                />
                <Input
                  label="Preferencias y notas del servicio"
                  value={String(editData.medicamentos ?? '')}
                  onChange={(e) => setEditData((p) => ({ ...p, medicamentos: e.target.value }))}
                  placeholder="Acabado preferido, tonos, observaciones…"
                />
              </div>
            )}

            <Btn
              variant="primary"
              size="lg"
              fullWidth
              onClick={saveEditing}
              disabled={saving}
              icon={saveOk ? <Check size={18} aria-hidden="true" /> : undefined}
            >
              {saveOk ? '¡Guardado!' : saving ? 'Guardando…' : 'Guardar cambios'}
            </Btn>
          </section>
        ) : (
          <>
            <div className="mt-6 mb-2">
              <ListaPorCobrar
                clientaId={clienta.id}
                clientaNombre={clienta.nombre}
                organizationId={orgActiva?.id}
                rolOrganizacion={orgActiva?.role ?? null}
                verticalOrganizacion={orgActiva?.vertical ?? null}
                refreshKey={cotizacionesRefresh}
                onCambio={() => setCotizacionesRefresh((k) => k + 1)}
              />
            </div>

            <div
              role="tablist"
              aria-label="Secciones de la ficha"
              className="flex gap-6 border-b border-borde mt-4 mb-5 overflow-x-auto v-noscroll"
            >
              {tabsFicha.map(({ key, label }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    id={ID_PESTANA(key)}
                    aria-selected={active}
                    aria-controls={ID_PANEL(key)}
                    onClick={() => setTab(key)}
                    className={`shrink-0 border-x-0 border-t-0 tabular-nums ${clasePestanaSubrayada(active)}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {tab === 'info' && (
              <div
                role="tabpanel"
                id={ID_PANEL('info')}
                aria-labelledby={ID_PESTANA('info')}
                className="space-y-4"
              >
                <section className={`${CLASE_TARJETA} p-4 sm:p-5`} aria-labelledby="ficha-contacto">
                  <h2 id="ficha-contacto" className="m-0 mb-2 text-subtitulo text-tinta">
                    Datos de contacto
                  </h2>
                  <dl className="m-0">
                    {datosContacto.map(({ label, value, tabular }) => (
                      <div
                        key={label}
                        className="min-h-12 py-2.5 flex justify-between items-center gap-3 border-b border-borde last:border-b-0"
                      >
                        <dt className="text-secundario text-tinta-2">{label}</dt>
                        <dd
                          className={`m-0 text-secundario font-semibold text-tinta text-right truncate ${
                            tabular ? 'tabular-nums' : ''
                          }`}
                        >
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {ultimaFormula && (
                  <section className={CLASE_BENTO} aria-labelledby="ficha-ultima-formula">
                    <div className="flex items-start justify-between gap-3">
                      <h2
                        id="ficha-ultima-formula"
                        className="m-0 inline-flex items-center gap-2 text-subtitulo text-tinta"
                      >
                        <FlaskConical size={18} aria-hidden="true" />
                        Última fórmula
                      </h2>
                      <span className="text-secundario text-tinta-2 tabular-nums shrink-0">
                        {ultimaFormula.fecha ? formatDate(ultimaFormula.fecha) : 'Reciente'}
                      </span>
                    </div>
                    <p className="m-0 mt-1 text-secundario text-tinta-2">
                      {ultimaFormula.servicioNombre}
                    </p>
                    <ul className="m-0 mt-3 p-0 list-none space-y-1">
                      {ultimaFormula.lineas.map((linea) => (
                        <li key={linea} className="font-mono text-codigo text-tinta tabular-nums">
                          {linea}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {ultimaConsulta?.notasEstilista && (
                  <section className={`${CLASE_TARJETA} p-4 sm:p-5`}>
                    <h2 className="m-0 text-subtitulo text-tinta">Notas de la última atención</h2>
                    <p className="m-0 mt-1.5 text-cuerpo text-tinta">
                      «{ultimaConsulta.notasEstilista}»
                    </p>
                    <p className="m-0 mt-2 text-leyenda text-tinta-2 tabular-nums">
                      {formatDate(ultimaConsulta.fecha)}
                    </p>
                  </section>
                )}

                {hairClinical.packActivo ? (
                  <>
                    {(clienta.alergias ||
                      clienta.condicionesMedicas ||
                      clienta.medicamentos ||
                      clienta.embarazo) && (
                      <section className="rounded-tarjeta bg-aviso-50 text-aviso p-4 space-y-2.5">
                        <h2 className="m-0 inline-flex items-center gap-2 text-secundario font-semibold">
                          <TriangleAlert size={16} aria-hidden="true" />
                          Salud capilar y antecedentes
                        </h2>
                        {clienta.alergias && (
                          <div>
                            <p className="m-0 text-etiqueta">Alergias</p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">{clienta.alergias}</p>
                          </div>
                        )}
                        {clienta.condicionesMedicas && (
                          <div>
                            <p className="m-0 text-etiqueta">Condiciones médicas</p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">
                              {clienta.condicionesMedicas}
                            </p>
                          </div>
                        )}
                        {clienta.medicamentos && (
                          <div>
                            <p className="m-0 text-etiqueta">Medicamentos</p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">
                              {clienta.medicamentos}
                            </p>
                          </div>
                        )}
                        {clienta.embarazo && (
                          <p className="m-0 pt-2 border-t border-aviso inline-flex items-center gap-1.5 text-secundario font-semibold">
                            <Baby size={16} aria-hidden="true" />
                            Embarazo o lactancia
                          </p>
                        )}
                      </section>
                    )}

                    <SeguridadLegal clienta={clienta} onClientaChange={setClienta} />
                  </>
                ) : (
                  <section className={`${CLASE_TARJETA} p-4 sm:p-5 space-y-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="m-0 inline-flex items-center gap-2 text-subtitulo text-tinta">
                        <FileText size={18} aria-hidden="true" />
                        Sensibilidades, alergias y notas del servicio
                      </h2>
                      <button type="button" onClick={startEditing} className={CLASE_BOTON_FANTASMA}>
                        Editar notas
                      </button>
                    </div>

                    {clienta.alergias || clienta.condicionesMedicas || clienta.medicamentos ? (
                      <div className="space-y-2.5 pt-1">
                        {clienta.alergias && (
                          <div>
                            <p className="m-0 text-etiqueta text-tinta-2">Sensibilidades o alergias</p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">{clienta.alergias}</p>
                          </div>
                        )}
                        {clienta.condicionesMedicas && (
                          <div>
                            <p className="m-0 text-etiqueta text-tinta-2">Antecedentes o cuidados</p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">
                              {clienta.condicionesMedicas}
                            </p>
                          </div>
                        )}
                        {clienta.medicamentos && (
                          <div>
                            <p className="m-0 text-etiqueta text-tinta-2">
                              Preferencias y notas del servicio
                            </p>
                            <p className="m-0 mt-0.5 text-secundario text-tinta">
                              {clienta.medicamentos}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="m-0 text-secundario text-tinta-2">
                        Sin alergias, sensibilidades ni preferencias especiales registradas aún.
                      </p>
                    )}
                  </section>
                )}
              </div>
            )}

            {tab === 'historial' && (
              <div
                role="tabpanel"
                id={ID_PANEL('historial')}
                aria-labelledby={ID_PESTANA('historial')}
                className="space-y-8"
              >
                <SeccionCotizacionesClienta
                  cotizaciones={cotizaciones}
                  ajustesPorCotizacion={ajustesPorCotizacion}
                  clientaId={clienta.id}
                  mostrarChipsCapilares={hairClinical.packActivo}
                  etiquetaShortWorkspace={etiquetaWorkspace.shortLabel}
                />

                {hairClinical.packActivo && (
                  <section className="space-y-3">
                    <h2 className={`${CLASE_TITULO_SECCION} tabular-nums`}>
                      Diagnósticos capilares ({consultas.length})
                    </h2>
                    <HistorialTimeline
                      consultas={consultas}
                      clienta={clienta}
                      onCotizacionCreada={() => setCotizacionesRefresh((k) => k + 1)}
                    />
                  </section>
                )}
              </div>
            )}

            {tab === 'galeria' && (
              <div role="tabpanel" id={ID_PANEL('galeria')} aria-labelledby={ID_PESTANA('galeria')}>
                <GaleriaTab consultas={consultas} />
              </div>
            )}
          </>
        )}
      </main>

      <Modal open={showDelete} onClose={() => setShowDelete(false)} title="Eliminar cliente">
        <p className="m-0 text-secundario text-tinta">
          Esto borrará toda la información de <strong>{clienta.nombre}</strong> y su historial.
        </p>
        <p className="mt-2.5 mb-5 text-secundario text-tinta-2">
          La acción no se puede deshacer. ¿Deseas continuar?
        </p>
        <div className="flex gap-2.5">
          <Btn variant="outline" size="md" fullWidth onClick={() => setShowDelete(false)}>
            Cancelar
          </Btn>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            aria-disabled={deleting}
            className={`flex-1 ${CLASE_BOTON_DESTRUCTIVO_CONFIRMAR}`}
          >
            <Trash2 size={16} aria-hidden="true" />
            {deleting ? 'Eliminando…' : 'Eliminar'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
