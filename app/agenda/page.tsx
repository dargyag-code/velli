'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Calendar as CalendarIcon,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  MessageCircle,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  UserX,
  X,
} from 'lucide-react';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import VistaMensualAgenda from '@/components/agenda/VistaMensualAgenda';
import {
  ChipEstadoCita,
  STATUS_BADGE,
  obtenerColorEquipoPorIndice,
  obtenerInicialesEspecialista,
  type ColorEquipoEspecialista,
} from '@/components/agenda/ChipEstadoCita';
import {
  ALTO_HORA_AGENDA_PX,
  calcularRangoHorasDiaAgenda,
  calcularTopLineaAhoraPx,
  minutosBogotaDesdeIso,
  posicionarCitasColumnaDia,
} from '@/lib/agenda/posicionamientoDia';
import {
  actualizarEstadoAppointment,
  crearAppointmentPanel,
  guardarScheduleEspecialista,
  listarAppointmentsRango,
  listarSchedulesOrg,
  reprogramarAppointmentPanel,
} from '@/lib/agenda/cliente';
import {
  bogotaLocalToUtcDate,
  calcularSlotsDisponiblesBogota,
  construirUrlAbrirEnSilla,
  diaSemanaBogota,
  formatearFechaBogotaYmd,
  formatearHoraBogotaHm,
  haySolapamientoCitas,
  horarioPorDefectoEspecialista,
  hoyBogotaYmd,
  periodoIncluyeHoyBogota,
  sincronizarHoraConSlotsDisponibles,
  sumarDiasYmd,
  type AppointmentRecord,
  type AppointmentStatus,
  type SpecialistScheduleRule,
} from '@/lib/agenda/disponibilidad';
import {
  evaluarGuardarrailesCitaAppointments,
  type PruebaSensibilidad,
} from '@/lib/agenda/guardarrailesCapilares';
import {
  construirGrillaMensual,
  rangoGrillaMensual,
  sumarMesesYmd,
  tituloMes,
} from '@/lib/agenda/vistaMensual';
import {
  listarConsentimientos,
  listarPruebasSensibilidad,
  type ConsentimientoClienta,
} from '@/lib/consentimientos';
import { useVerticalPacks } from '@/lib/flags/useVerticalPacks';
import { createClient } from '@/lib/supabase/client';
import {
  listarEstilistas,
  listarServiciosSalon,
  type EstilistaSalon,
  type ServicioSalon,
} from '@/lib/cotizador';
import { getAllClientas } from '@/lib/db';
import { showToast } from '@/lib/toast';
import type { Clienta } from '@/lib/types';
import {
  obtenerOrganizacionActivaPanel,
  vincularPedidoVitrina,
  type OrganizacionPanelResumen,
} from '@/lib/vitrina';
import {
  leerPrefillPedidoVitrina,
  notaCitaDesdePedido,
  type PrefillPedidoVitrina,
} from '@/lib/vitrina/puente';
import { enlaceWhatsApp, numeroWhatsApp } from '@/lib/whatsapp';

const DIAS_SEMANA_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;
const DIAS_SEMANA_LARGOS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

type VistaAgenda = 'dia' | 'semana' | 'mes';

const PESTANAS_VISTA: ReadonlyArray<{ key: VistaAgenda; label: string }> = [
  { key: 'dia', label: 'Vista diaria' },
  { key: 'semana', label: 'Vista semanal' },
  { key: 'mes', label: 'Vista mensual' },
];

const ETIQUETA_SEGMENTO_VISTA: Record<VistaAgenda, string> = {
  dia: 'Día',
  semana: 'Semana',
  mes: 'Mes',
};

const CLASE_CAMPO_AGENDA =
  'w-full h-11 min-h-[44px] bg-lienzo border border-borde-control rounded-control px-3.5 text-cuerpo text-tinta focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-tinta disabled:bg-neutro disabled:border-borde disabled:text-tinta-2';

function inicioSemanaLunesYmd(fechaYmd: string): string {
  const dow = diaSemanaBogota(fechaYmd);
  const retroceso = dow === 0 ? -6 : 1 - dow;
  return sumarDiasYmd(fechaYmd, retroceso);
}

function formatearTituloDia(fechaYmd: string): string {
  const [yyyy, mm, dd] = fechaYmd.split('-');
  const dow = diaSemanaBogota(fechaYmd);
  return `${DIAS_SEMANA_LARGOS[dow]} ${dd}/${mm}/${yyyy}`;
}

export default function AgendaPage() {
  const router = useRouter();

  const [cargando, setCargando] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  // `undefined` hasta leer la organización: la especialidad sale de la caché de sesión (#01).
  const [org, setOrg] = useState<OrganizacionPanelResumen | null | undefined>(undefined);
  const [vista, setVista] = useState<VistaAgenda>('dia');
  const [fechaBaseYmd, setFechaBaseYmd] = useState<string>(() =>
    formatearFechaBogotaYmd(new Date())
  );
  const [filtroEspecialistaId, setFiltroEspecialistaId] = useState<string>('todas');

  const [estilistas, setEstilistas] = useState<EstilistaSalon[]>([]);
  const [servicios, setServicios] = useState<ServicioSalon[]>([]);
  const [clientas, setClientas] = useState<Clienta[]>([]);
  const [schedules, setSchedules] = useState<SpecialistScheduleRule[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);

  // Modal Nueva Cita
  const [modalNueva, setModalNueva] = useState(false);
  const [nuevaClientaId, setNuevaClientaId] = useState<string>('');
  const [nuevoNombre, setNuevoNombre] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [nuevoServicioId, setNuevoServicioId] = useState<string>('');
  const [nuevaEspecialistaId, setNuevaEspecialistaId] = useState<string>('');
  const [nuevaFecha, setNuevaFecha] = useState<string>(() =>
    formatearFechaBogotaYmd(new Date())
  );
  const [nuevaHora, setNuevaHora] = useState<string>('10:00');
  const [duracionOverrideNueva, setDuracionOverrideNueva] = useState<number | null>(null);
  const [pruebasClienteNueva, setPruebasClienteNueva] = useState<PruebaSensibilidad[]>([]);
  const [consentimientosClienteNueva, setConsentimientosClienteNueva] = useState<
    ConsentimientoClienta[]
  >([]);
  const [nuevasNotas, setNuevasNotas] = useState('');
  const [guardandoCita, setGuardandoCita] = useState(false);
  // Solicitud de la vitrina que se está agendando (#16): llega por la URL
  // desde /vitrina y se vincula al pedido al crear la cita.
  const [pedidoVitrina, setPedidoVitrina] = useState<PrefillPedidoVitrina | null>(null);
  const [prefillPedidoAplicado, setPrefillPedidoAplicado] = useState(false);
  const [citasExtraModalNueva, setCitasExtraModalNueva] = useState<AppointmentRecord[] | null>(
    null
  );

  // Modal Reprogramar Cita (M5)
  const [citaReprogramando, setCitaReprogramando] = useState<AppointmentRecord | null>(null);
  const [reprogEspecialistaId, setReprogEspecialistaId] = useState<string>('');
  const [reprogFecha, setReprogFecha] = useState<string>('');
  const [reprogHora, setReprogHora] = useState<string>('10:00');
  const [reprogNotas, setReprogNotas] = useState<string>('');
  const [citasExtraReprog, setCitasExtraReprog] = useState<AppointmentRecord[] | null>(null);
  const [guardandoReprog, setGuardandoReprog] = useState(false);

  // Modal Horarios por Especialista
  const [modalHorarios, setModalHorarios] = useState(false);
  const [horarioSpecId, setHorarioSpecId] = useState<string>('');
  const [guardandoHorarioDia, setGuardandoHorarioDia] = useState<number | null>(null);

  const esAdmin = org?.role === 'owner' || org?.role === 'manager';
  const esSpecialist = org?.role === 'specialist';
  const { hairClinical, etiquetaWorkspace } = useVerticalPacks(org);

  const miEspecialistaVinculada = useMemo(() => {
    if (!esSpecialist || !currentUserId) return null;
    return estilistas.find((e) => e.memberId === currentUserId) ?? null;
  }, [esSpecialist, currentUserId, estilistas]);

  const specialistSinVinculo = esSpecialist && !miEspecialistaVinculada;
  const estilistasOperables = useMemo(
    () =>
      esSpecialist
        ? miEspecialistaVinculada
          ? [miEspecialistaVinculada]
          : []
        : estilistas,
    [esSpecialist, miEspecialistaVinculada, estilistas]
  );

  // `diasYmd`: días con citas cargadas. `diasPeriodo`: días del periodo visible
  // (en la vista mensual, solo los del mes; la grilla trae además los días
  // vecinos que completan la primera y la última semana).
  const rangoConsulta = useMemo(() => {
    if (vista === 'dia') {
      const desde = bogotaLocalToUtcDate(fechaBaseYmd, '00:00').toISOString();
      const hasta = bogotaLocalToUtcDate(sumarDiasYmd(fechaBaseYmd, 1), '00:00').toISOString();
      return { desde, hasta, diasYmd: [fechaBaseYmd], diasPeriodo: [fechaBaseYmd] };
    }
    if (vista === 'mes') {
      const grilla = rangoGrillaMensual(fechaBaseYmd);
      const desde = bogotaLocalToUtcDate(grilla.inicioYmd, '00:00').toISOString();
      const hasta = bogotaLocalToUtcDate(grilla.finExclusivoYmd, '00:00').toISOString();
      return { desde, hasta, diasYmd: grilla.diasYmd, diasPeriodo: grilla.diasMesYmd };
    }
    const lunes = inicioSemanaLunesYmd(fechaBaseYmd);
    const diasYmd = Array.from({ length: 7 }, (_, idx) => sumarDiasYmd(lunes, idx));
    const desde = bogotaLocalToUtcDate(lunes, '00:00').toISOString();
    const hasta = bogotaLocalToUtcDate(sumarDiasYmd(lunes, 7), '00:00').toISOString();
    return { desde, hasta, diasYmd, diasPeriodo: diasYmd };
  }, [vista, fechaBaseYmd]);

  const cargarAgenda = useCallback(async () => {
    setCargando(true);
    try {
      const supabase = createClient();
      const [authRes, orgActiva, ests, svcs, clis] = await Promise.all([
        supabase.auth.getUser().catch(() => ({ data: { user: null } })),
        obtenerOrganizacionActivaPanel().catch(() => null),
        listarEstilistas({ soloActivas: true }).catch(() => [] as EstilistaSalon[]),
        listarServiciosSalon({ soloActivos: true }).catch(() => [] as ServicioSalon[]),
        getAllClientas().catch(() => [] as Clienta[]),
      ]);

      const uidActual = authRes.data.user?.id ?? null;
      setCurrentUserId(uidActual);
      setOrg(orgActiva);
      setEstilistas(ests);
      setServicios(svcs);
      setClientas(clis);

      if (orgActiva?.role === 'specialist') {
        const propia = uidActual ? ests.find((e) => e.memberId === uidActual) ?? null : null;
        setNuevaEspecialistaId(propia?.id ?? '');
        setFiltroEspecialistaId(propia?.id ?? 'sin_vinculo');
      } else if (ests[0]) {
        setNuevaEspecialistaId((prev) => prev || ests[0].id);
        setHorarioSpecId((prev) => prev || ests[0].id);
      }
      if (svcs[0]) {
        setNuevoServicioId((prev) => prev || svcs[0].id);
      }

      if (orgActiva) {
        if (orgActiva.role === 'specialist' && (!uidActual || !ests.some((e) => e.memberId === uidActual))) {
          setAppointments([]);
          setSchedules([]);
        } else {
          const [citasRango, reglasHorario] = await Promise.all([
            listarAppointmentsRango({
              organizationId: orgActiva.id,
              desdeIso: rangoConsulta.desde,
              hastaIso: rangoConsulta.hasta,
            }),
            listarSchedulesOrg(orgActiva.id),
          ]);
          setAppointments(citasRango);
          setSchedules(reglasHorario);
        }
      }
    } finally {
      setCargando(false);
    }
  }, [rangoConsulta.desde, rangoConsulta.hasta]);

  useEffect(() => {
    cargarAgenda();
  }, [cargarAgenda]);

  // Solicitud de la vitrina (#16): `/vitrina` abre la agenda con el pedido en
  // la URL. Se lee una vez y, con el estudio cargado, abre la nueva cita con
  // el cliente, su WhatsApp y el servicio pedido.
  useEffect(() => {
    setPedidoVitrina(leerPrefillPedidoVitrina(window.location.search));
  }, []);

  useEffect(() => {
    if (!pedidoVitrina || prefillPedidoAplicado || cargando || !org) return;
    setPrefillPedidoAplicado(true);

    const telefonoPedido = pedidoVitrina.customerPhone
      ? numeroWhatsApp(pedidoVitrina.customerPhone)
      : null;
    const clienteRegistrado = telefonoPedido
      ? clientas.find((c) => numeroWhatsApp(c.telefono) === telefonoPedido)
      : undefined;

    setNuevaClientaId(clienteRegistrado?.id ?? '');
    setNuevoNombre(clienteRegistrado?.nombre ?? pedidoVitrina.customerName);
    setNuevoTelefono(clienteRegistrado?.telefono || pedidoVitrina.customerPhone);
    if (pedidoVitrina.servicioId && servicios.some((s) => s.id === pedidoVitrina.servicioId)) {
      setNuevoServicioId(pedidoVitrina.servicioId);
    }
    setNuevasNotas(notaCitaDesdePedido(pedidoVitrina));
    setNuevaFecha(fechaBaseYmd);
    setDuracionOverrideNueva(null);
    if (esSpecialist && miEspecialistaVinculada) {
      setNuevaEspecialistaId(miEspecialistaVinculada.id);
    }
    setModalNueva(true);
  }, [
    pedidoVitrina,
    prefillPedidoAplicado,
    cargando,
    org,
    clientas,
    servicios,
    fechaBaseYmd,
    esSpecialist,
    miEspecialistaVinculada,
  ]);

  /** Cerrar sin guardar descarta la solicitud: otra cita no debe quedar vinculada a ella. */
  const cerrarModalNueva = () => {
    setModalNueva(false);
    if (pedidoVitrina) {
      setPedidoVitrina(null);
      router.replace('/agenda', { scroll: false });
    }
  };

  // Carga prerrequisitos clínicos solo en `hair_studio` (`hairClinical.packActivo === true`)
  useEffect(() => {
    if (!modalNueva || !hairClinical.packActivo || !nuevaClientaId) {
      setPruebasClienteNueva([]);
      setConsentimientosClienteNueva([]);
      return;
    }
    let activo = true;
    Promise.all([
      listarPruebasSensibilidad(nuevaClientaId).catch(() => [] as PruebaSensibilidad[]),
      listarConsentimientos(nuevaClientaId).catch(() => [] as ConsentimientoClienta[]),
    ]).then(([pruebas, firmas]) => {
      if (!activo) return;
      setPruebasClienteNueva(pruebas);
      setConsentimientosClienteNueva(firmas);
    });
    return () => {
      activo = false;
    };
  }, [modalNueva, hairClinical.packActivo, nuevaClientaId]);

  const citasFiltradas = useMemo(() => {
    if (esSpecialist) {
      if (!miEspecialistaVinculada) return [];
      return appointments.filter((c) => c.specialistId === miEspecialistaVinculada.id);
    }
    return filtroEspecialistaId === 'todas'
      ? appointments
      : appointments.filter((c) => c.specialistId === filtroEspecialistaId);
  }, [appointments, esSpecialist, miEspecialistaVinculada, filtroEspecialistaId]);

  // La grilla usa las citas ya filtradas: respeta el filtro de especialista y
  // el aislamiento del rol `specialist` (solo sus propias citas).
  const grillaMensual = useMemo(
    () =>
      vista === 'mes'
        ? construirGrillaMensual({ fechaYmd: fechaBaseYmd, citas: citasFiltradas })
        : null,
    [vista, fechaBaseYmd, citasFiltradas]
  );

  const moverPeriodo = (direccion: -1 | 1) => {
    if (vista === 'mes') {
      setFechaBaseYmd((prev) => sumarMesesYmd(prev, direccion));
      return;
    }
    const salto = vista === 'dia' ? direccion : direccion * 7;
    setFechaBaseYmd((prev) => sumarDiasYmd(prev, salto));
  };

  const abrirEnSilla = async (cita: AppointmentRecord) => {
    if (cita.status === 'pending' && hairClinical.packActivo && cita.clientaId) {
      const cli = clientas.find((c) => c.id === cita.clientaId);
      const srv = cita.serviceId ? servicios.find((s) => s.id === cita.serviceId) : undefined;
      if (cli) {
        const [pruebas, firmas] = await Promise.all([
          listarPruebasSensibilidad(cli.id).catch(() => [] as PruebaSensibilidad[]),
          listarConsentimientos(cli.id).catch(() => [] as ConsentimientoClienta[]),
        ]);
        const evalGuard = evaluarGuardarrailesCitaAppointments({
          hairClinicalPackActivo: hairClinical.packActivo,
          servicioNombre: cita.serviceName ?? srv?.nombre ?? null,
          servicioCategoria: srv?.categoria ?? null,
          fechaCita: new Date(cita.startsAt),
          cliente: {
            id: cli.id,
            nuevaEnColor: cli.nuevaEnColor,
            cambioMarcaQuimica: cli.cambioMarcaQuimica,
            tipoCabelloPrincipal: cli.tipoRizoPrincipal,
          },
          pruebas,
          consentimientos: firmas,
        });
        if (evalGuard.bloqueosConfirmacion.length > 0) {
          showToast(evalGuard.bloqueosConfirmacion[0].mensaje, 'error');
          return;
        }
      }
    }

    if (cita.status === 'pending' || cita.status === 'confirmed') {
      await actualizarEstadoAppointment(cita.id, 'in_chair').catch(() => {});
    }
    router.push(construirUrlAbrirEnSilla(cita));
  };

  const cambiarEstado = async (cita: AppointmentRecord, next: AppointmentStatus) => {
    if (esSpecialist && (!miEspecialistaVinculada || cita.specialistId !== miEspecialistaVinculada.id)) {
      showToast('Solo puedes gestionar tus propias citas asignadas.', 'error');
      return;
    }

    // Guardarraíl clínico capilar al confirmar cita en `hair_studio` (A13)
    if (next === 'confirmed' && hairClinical.packActivo && cita.clientaId) {
      const cli = clientas.find((c) => c.id === cita.clientaId);
      const srv = cita.serviceId ? servicios.find((s) => s.id === cita.serviceId) : undefined;
      if (cli) {
        const [pruebas, firmas] = await Promise.all([
          listarPruebasSensibilidad(cli.id).catch(() => [] as PruebaSensibilidad[]),
          listarConsentimientos(cli.id).catch(() => [] as ConsentimientoClienta[]),
        ]);
        const evalGuard = evaluarGuardarrailesCitaAppointments({
          hairClinicalPackActivo: hairClinical.packActivo,
          servicioNombre: cita.serviceName ?? srv?.nombre ?? null,
          servicioCategoria: srv?.categoria ?? null,
          fechaCita: new Date(cita.startsAt),
          cliente: {
            id: cli.id,
            nuevaEnColor: cli.nuevaEnColor,
            cambioMarcaQuimica: cli.cambioMarcaQuimica,
            tipoCabelloPrincipal: cli.tipoRizoPrincipal,
          },
          pruebas,
          consentimientos: firmas,
        });
        if (evalGuard.bloqueosConfirmacion.length > 0) {
          showToast(evalGuard.bloqueosConfirmacion[0].mensaje, 'error');
          return;
        }
      }
    }

    try {
      const actualizada = await actualizarEstadoAppointment(cita.id, next);
      setAppointments((prev) => prev.map((a) => (a.id === actualizada.id ? actualizada : a)));
      showToast('Estado de cita actualizado', 'success');
    } catch {
      showToast('No se pudo actualizar la cita', 'error');
    }
  };

  useEffect(() => {
    if (!modalNueva || !org) {
      setCitasExtraModalNueva(null);
      return;
    }
    if (rangoConsulta.diasYmd.includes(nuevaFecha)) {
      setCitasExtraModalNueva(null);
      return;
    }
    let activo = true;
    const desde = bogotaLocalToUtcDate(nuevaFecha, '00:00').toISOString();
    const hasta = bogotaLocalToUtcDate(sumarDiasYmd(nuevaFecha, 1), '00:00').toISOString();
    listarAppointmentsRango({ organizationId: org.id, desdeIso: desde, hastaIso: hasta })
      .then((res) => {
        if (activo) setCitasExtraModalNueva(res);
      })
      .catch(() => {
        if (activo) setCitasExtraModalNueva([]);
      });
    return () => {
      activo = false;
    };
  }, [modalNueva, org, nuevaFecha, rangoConsulta.diasYmd]);

  const busyModalNueva = citasExtraModalNueva ?? appointments;

  const srvModalNueva = useMemo(
    () => servicios.find((s) => s.id === nuevoServicioId) ?? null,
    [servicios, nuevoServicioId]
  );
  const duracionModalNueva = duracionOverrideNueva ?? srvModalNueva?.duracionMinutos ?? 60;

  const slotsModalNueva = useMemo(() => {
    if (!nuevaEspecialistaId) return [];
    return calcularSlotsDisponiblesBogota({
      fechaYmd: nuevaFecha,
      specialistId: nuevaEspecialistaId,
      durationMinutes: duracionModalNueva,
      schedules,
      busyIntervals: busyModalNueva,
    });
  }, [nuevaFecha, nuevaEspecialistaId, duracionModalNueva, schedules, busyModalNueva]);

  const guardarrailesNuevaCita = useMemo(() => {
    const horaRef = sincronizarHoraConSlotsDisponibles(nuevaHora, slotsModalNueva);
    let fechaRef: Date;
    try {
      fechaRef = bogotaLocalToUtcDate(nuevaFecha, horaRef);
    } catch {
      fechaRef = new Date();
    }
    const cli = nuevaClientaId ? clientas.find((c) => c.id === nuevaClientaId) : null;
    return evaluarGuardarrailesCitaAppointments({
      hairClinicalPackActivo: hairClinical.packActivo,
      servicioNombre: srvModalNueva?.nombre ?? null,
      servicioCategoria: srvModalNueva?.categoria ?? null,
      duracionActualMinutos: duracionModalNueva,
      fechaCita: fechaRef,
      cliente: cli
        ? {
            id: cli.id,
            nuevaEnColor: cli.nuevaEnColor,
            cambioMarcaQuimica: cli.cambioMarcaQuimica,
            tipoCabelloPrincipal: cli.tipoRizoPrincipal,
          }
        : null,
      pruebas: pruebasClienteNueva,
      consentimientos: consentimientosClienteNueva,
    });
  }, [
    hairClinical.packActivo,
    srvModalNueva,
    duracionModalNueva,
    nuevaFecha,
    nuevaHora,
    slotsModalNueva,
    nuevaClientaId,
    clientas,
    pruebasClienteNueva,
    consentimientosClienteNueva,
  ]);

  // Sincronización automática de hora inicial/seleccionada con el primer slot libre real (M4)
  useEffect(() => {
    if (!modalNueva) return;
    setNuevaHora((prev) => sincronizarHoraConSlotsDisponibles(prev, slotsModalNueva));
  }, [modalNueva, slotsModalNueva]);

  const crearCitaManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org || !nuevaEspecialistaId || guardandoCita) return;

    if (esSpecialist && (!miEspecialistaVinculada || nuevaEspecialistaId !== miEspecialistaVinculada.id)) {
      showToast('Solo puedes agendar citas en tu propia agenda asignada.', 'error');
      return;
    }

    const horaEfectiva = sincronizarHoraConSlotsDisponibles(nuevaHora, slotsModalNueva);
    const duracion = duracionModalNueva;
    const startUtc = bogotaLocalToUtcDate(nuevaFecha, horaEfectiva);
    const endUtc = new Date(startUtc.getTime() + duracion * 60_000);

    if (haySolapamientoCitas(startUtc, endUtc, busyModalNueva, nuevaEspecialistaId)) {
      showToast('El especialista ya tiene una cita en ese horario', 'error');
      return;
    }

    const tieneBloqueoConfirmacionCapilar =
      hairClinical.packActivo && guardarrailesNuevaCita.bloqueosConfirmacion.length > 0;
    const estadoInicialCita: AppointmentStatus = tieneBloqueoConfirmacionCapilar
      ? 'pending'
      : 'confirmed';

    const digitosTelefono = nuevoTelefono.replace(/\D/g, '');
    if (digitosTelefono.length < 7 || digitosTelefono.length > 24) {
      showToast('Ingresa un número de teléfono o WhatsApp válido para el cliente.', 'error');
      return;
    }

    setGuardandoCita(true);
    try {
      const creada = await crearAppointmentPanel({
        organizationId: org.id,
        clientaId: nuevaClientaId || null,
        specialistId: nuevaEspecialistaId,
        serviceId: nuevoServicioId || null,
        customerName: nuevoNombre,
        customerPhone: nuevoTelefono,
        startsAtIso: startUtc.toISOString(),
        endsAtIso: endUtc.toISOString(),
        notes: nuevasNotas,
        status: estadoInicialCita,
      });
      if (rangoConsulta.diasYmd.includes(formatearFechaBogotaYmd(creada.startsAt))) {
        setAppointments((prev) =>
          [...prev, creada].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        );
      } else {
        setFechaBaseYmd(formatearFechaBogotaYmd(creada.startsAt));
      }
      setModalNueva(false);
      setNuevaClientaId('');
      setNuevoNombre('');
      setNuevoTelefono('');
      setDuracionOverrideNueva(null);
      setNuevasNotas('');

      // Solicitud de la vitrina (#16): la cita queda vinculada al pedido para
      // que no se agende dos veces. La cita ya quedó guardada aunque falle.
      let avisoVinculo: string | null = null;
      let solicitudVinculada: string | null = null;
      if (pedidoVitrina) {
        const pedido = pedidoVitrina;
        setPedidoVitrina(null);
        router.replace('/agenda', { scroll: false });
        const vinculo = await vincularPedidoVitrina({
          pedidoId: pedido.pedidoId,
          appointmentId: creada.id,
        });
        if (vinculo.ok) {
          solicitudVinculada = pedido.orderCode ?? 'de la vitrina';
        } else if (vinculo.motivo !== 'sin_migracion') {
          avisoVinculo = vinculo.mensaje ?? 'no se pudo vincular a la solicitud de la vitrina';
        }
      }

      if (avisoVinculo) {
        showToast(`La cita quedó agendada, pero ${avisoVinculo}`, 'error');
      } else {
        showToast(
          tieneBloqueoConfirmacionCapilar
            ? 'Cita registrada como pendiente hasta completar parche/consentimiento químico'
            : solicitudVinculada
              ? `Cita agendada y vinculada a la solicitud ${solicitudVinculada}`
              : 'Cita agendada correctamente',
          'success'
        );
      }
    } catch (err) {
      console.error('[agenda.crear]', err);
      showToast('No se pudo guardar la cita (verifica horario o solapamiento)', 'error');
    } finally {
      setGuardandoCita(false);
    }
  };

  const abrirModalReprogramar = (cita: AppointmentRecord) => {
    if (esSpecialist && (!miEspecialistaVinculada || cita.specialistId !== miEspecialistaVinculada.id)) {
      showToast('Solo puedes reprogramar tus propias citas asignadas.', 'error');
      return;
    }
    setCitaReprogramando(cita);
    setReprogEspecialistaId(esSpecialist && miEspecialistaVinculada ? miEspecialistaVinculada.id : cita.specialistId);
    setReprogFecha(formatearFechaBogotaYmd(cita.startsAt));
    setReprogHora(formatearHoraBogotaHm(cita.startsAt));
    setReprogNotas(cita.notes ?? '');
    setCitasExtraReprog(null);
  };

  useEffect(() => {
    if (!citaReprogramando || !org || !reprogFecha) {
      setCitasExtraReprog(null);
      return;
    }
    if (rangoConsulta.diasYmd.includes(reprogFecha)) {
      setCitasExtraReprog(null);
      return;
    }
    let activo = true;
    const desde = bogotaLocalToUtcDate(reprogFecha, '00:00').toISOString();
    const hasta = bogotaLocalToUtcDate(sumarDiasYmd(reprogFecha, 1), '00:00').toISOString();
    listarAppointmentsRango({ organizationId: org.id, desdeIso: desde, hastaIso: hasta })
      .then((res) => {
        if (activo) setCitasExtraReprog(res);
      })
      .catch(() => {
        if (activo) setCitasExtraReprog([]);
      });
    return () => {
      activo = false;
    };
  }, [citaReprogramando, org, reprogFecha, rangoConsulta.diasYmd]);

  const duracionCitaReprogramando = useMemo(() => {
    if (!citaReprogramando) return 60;
    const diffMin = Math.round(
      (new Date(citaReprogramando.endsAt).getTime() -
        new Date(citaReprogramando.startsAt).getTime()) /
        60_000
    );
    if (Number.isFinite(diffMin) && diffMin >= 15) return diffMin;
    const srv = citaReprogramando.serviceId
      ? servicios.find((s) => s.id === citaReprogramando.serviceId)
      : undefined;
    return srv?.duracionMinutos ?? 60;
  }, [citaReprogramando, servicios]);

  const busyReprog = citasExtraReprog ?? appointments;

  const slotsReprogramacion = useMemo(() => {
    if (!citaReprogramando || !reprogEspecialistaId || !reprogFecha) return [];
    return calcularSlotsDisponiblesBogota({
      fechaYmd: reprogFecha,
      specialistId: reprogEspecialistaId,
      durationMinutes: duracionCitaReprogramando,
      schedules,
      busyIntervals: busyReprog,
      excludeAppointmentId: citaReprogramando.id,
    });
  }, [
    citaReprogramando,
    reprogFecha,
    reprogEspecialistaId,
    duracionCitaReprogramando,
    schedules,
    busyReprog,
  ]);

  useEffect(() => {
    if (!citaReprogramando) return;
    setReprogHora((prev) => sincronizarHoraConSlotsDisponibles(prev, slotsReprogramacion));
  }, [citaReprogramando, slotsReprogramacion]);

  const confirmarReprogramacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!citaReprogramando || !reprogEspecialistaId || !reprogFecha || guardandoReprog) return;

    const horaEfectiva = sincronizarHoraConSlotsDisponibles(reprogHora, slotsReprogramacion);
    const startUtc = bogotaLocalToUtcDate(reprogFecha, horaEfectiva);
    const endUtc = new Date(startUtc.getTime() + duracionCitaReprogramando * 60_000);

    if (
      haySolapamientoCitas(
        startUtc,
        endUtc,
        busyReprog,
        reprogEspecialistaId,
        citaReprogramando.id
      )
    ) {
      showToast('El especialista ya tiene otra cita asignada en ese horario', 'error');
      return;
    }

    setGuardandoReprog(true);
    try {
      const siguienteStatus: AppointmentStatus =
        citaReprogramando.status === 'no_show' ? 'confirmed' : citaReprogramando.status;
      const actualizada = await reprogramarAppointmentPanel(citaReprogramando.id, {
        specialistId: reprogEspecialistaId,
        startsAtIso: startUtc.toISOString(),
        endsAtIso: endUtc.toISOString(),
        status: siguienteStatus,
        notes: reprogNotas,
      });

      const sigueEnRangoActual = rangoConsulta.diasYmd.includes(
        formatearFechaBogotaYmd(actualizada.startsAt)
      );
      if (sigueEnRangoActual) {
        setAppointments((prev) =>
          prev
            .map((a) => (a.id === actualizada.id ? actualizada : a))
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        );
      } else {
        setAppointments((prev) => prev.filter((a) => a.id !== actualizada.id));
        setFechaBaseYmd(formatearFechaBogotaYmd(actualizada.startsAt));
      }

      setCitaReprogramando(null);
      showToast('Cita reprogramada correctamente', 'success');
    } catch (err) {
      console.error('[agenda.reprogramar]', err);
      showToast('No se pudo reprogramar la cita (verifica horario activo o solapamiento)', 'error');
    } finally {
      setGuardandoReprog(false);
    }
  };

  const obtenerReglaDia = (specialistId: string, dow: number): SpecialistScheduleRule => {
    return (
      schedules.find((s) => s.specialistId === specialistId && s.dayOfWeek === dow) ??
      horarioPorDefectoEspecialista(specialistId, dow)
    );
  };

  const actualizarReglaDia = async (
    dow: number,
    patch: Partial<Pick<SpecialistScheduleRule, 'startTime' | 'endTime' | 'active'>>
  ) => {
    if (!org || !horarioSpecId || !esAdmin) return;
    const actual = obtenerReglaDia(horarioSpecId, dow);
    const siguiente: SpecialistScheduleRule = {
      ...actual,
      ...patch,
      specialistId: horarioSpecId,
      dayOfWeek: dow,
    };
    setGuardandoHorarioDia(dow);
    try {
      await guardarScheduleEspecialista({
        organizationId: org.id,
        specialistId: horarioSpecId,
        dayOfWeek: dow,
        startTime: siguiente.startTime,
        endTime: siguiente.endTime,
        active: siguiente.active,
      });
      setSchedules((prev) => {
        const resto = prev.filter(
          (s) => !(s.specialistId === horarioSpecId && s.dayOfWeek === dow)
        );
        return [...resto, siguiente];
      });
      showToast('Horario actualizado', 'success');
    } catch {
      showToast('Verifica que la hora final sea mayor a la inicial', 'error');
    } finally {
      setGuardandoHorarioDia(null);
    }
  };

  const estilistaMap = useMemo(
    () => Object.fromEntries(estilistas.map((e) => [e.id, e.nombre])),
    [estilistas]
  );
  const servicioMap = useMemo(
    () => Object.fromEntries(servicios.map((s) => [s.id, s.nombre])),
    [servicios]
  );

  // Reloj vivo cada 60s para el indicador «Ahora» en hora Bogotá (`DESIGN.md` §5.6)
  const [ahoraReloj, setAhoraReloj] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setAhoraReloj(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Cita seleccionada desde la grilla de escritorio para gestionar acciones
  const [citaDetalleId, setCitaDetalleId] = useState<string | null>(null);
  const citaDetalle = useMemo(
    () => (citaDetalleId ? appointments.find((a) => a.id === citaDetalleId) ?? null : null),
    [citaDetalleId, appointments]
  );

  const indiceEspecialistaMap = useMemo(
    () => Object.fromEntries(estilistas.map((e, idx) => [e.id, idx])),
    [estilistas]
  );

  const obtenerColorEspecialista = useCallback(
    (specialistId: string): ColorEquipoEspecialista =>
      obtenerColorEquipoPorIndice(indiceEspecialistaMap[specialistId] ?? 0),
    [indiceEspecialistaMap]
  );

  const columnasDiaEscritorio = useMemo(() => {
    const base = esSpecialist
      ? miEspecialistaVinculada
        ? [miEspecialistaVinculada]
        : []
      : filtroEspecialistaId === 'todas'
        ? estilistas
        : estilistas.filter((e) => e.id === filtroEspecialistaId);

    const columnas = base.map((est) => ({
      id: est.id,
      nombre: est.nombre,
      numeroEstacion: (indiceEspecialistaMap[est.id] ?? 0) + 1,
      color: obtenerColorEquipoPorIndice(indiceEspecialistaMap[est.id] ?? 0),
    }));

    const idsPresentes = new Set(columnas.map((c) => c.id));
    for (const cita of citasFiltradas) {
      if (!idsPresentes.has(cita.specialistId)) {
        const idxExtra = columnas.length;
        idsPresentes.add(cita.specialistId);
        columnas.push({
          id: cita.specialistId,
          nombre: cita.specialistName ?? estilistaMap[cita.specialistId] ?? 'Especialista',
          numeroEstacion: idxExtra + 1,
          color: obtenerColorEquipoPorIndice(idxExtra),
        });
      }
    }

    return columnas;
  }, [
    esSpecialist,
    miEspecialistaVinculada,
    filtroEspecialistaId,
    estilistas,
    indiceEspecialistaMap,
    citasFiltradas,
    estilistaMap,
  ]);

  const dowFechaBase = useMemo(() => diaSemanaBogota(fechaBaseYmd), [fechaBaseYmd]);
  const schedulesDiaBase = useMemo(
    () => schedules.filter((s) => s.dayOfWeek === dowFechaBase),
    [schedules, dowFechaBase]
  );
  const rangoHorasDia = useMemo(
    () => calcularRangoHorasDiaAgenda(citasFiltradas, schedulesDiaBase),
    [citasFiltradas, schedulesDiaBase]
  );

  const esDiaHoy = fechaBaseYmd === hoyBogotaYmd(ahoraReloj);
  const horaAhoraBogota = formatearHoraBogotaHm(ahoraReloj);
  const minutosAhoraBogota = minutosBogotaDesdeIso(ahoraReloj.toISOString());
  const topLineaAhoraPx = esDiaHoy
    ? calcularTopLineaAhoraPx(horaAhoraBogota, rangoHorasDia)
    : null;

  const citasDiaOrdenadas = useMemo(
    () => [...citasFiltradas].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [citasFiltradas]
  );

  const indiceInsercionAhoraMovil = useMemo(() => {
    if (!esDiaHoy) return -1;
    const idx = citasDiaOrdenadas.findIndex(
      (c) => minutosBogotaDesdeIso(c.startsAt) > minutosAhoraBogota
    );
    return idx === -1 ? citasDiaOrdenadas.length : idx;
  }, [esDiaHoy, citasDiaOrdenadas, minutosAhoraBogota]);

  return (
    <div className="min-h-screen bg-lienzo text-tinta font-sans pb-24 lg:pb-16">
      <VelvetTopHeader
        nombreSalon={org?.name}
        ciudadSalon={org?.city ?? undefined}
        rolOrganizacion={org?.role}
        verticalOrganizacion={org?.vertical}
        verticalesActivasOrganizacion={org?.verticalesActivas}
        accionPrimariaEnPagina
      />

      {/* Cabecera de Agenda */}
      <div className="border-b border-borde bg-lienzo">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="m-0 font-sans text-titulo-pagina text-tinta">
              Agenda
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {esAdmin && estilistas.length > 0 && (
              <button
                type="button"
                onClick={() => setModalHorarios(true)}
                className="h-11 min-h-[44px] px-3.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-secundario font-semibold text-tinta inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <SlidersHorizontal size={16} aria-hidden="true" />
                <span>Horarios equipo</span>
              </button>
            )}

            <button
              type="button"
              disabled={specialistSinVinculo}
              onClick={() => {
                setNuevaFecha(fechaBaseYmd);
                setDuracionOverrideNueva(null);
                if (esSpecialist && miEspecialistaVinculada) {
                  setNuevaEspecialistaId(miEspecialistaVinculada.id);
                }
                setModalNueva(true);
              }}
              className="h-11 min-h-[44px] px-4 rounded-control bg-coral-600 hover:bg-coral-700 text-white text-boton inline-flex items-center gap-2 cursor-pointer border-0 transition-colors disabled:bg-neutro disabled:text-tinta-2 disabled:cursor-not-allowed"
            >
              <Plus size={16} strokeWidth={2.25} aria-hidden="true" />
              <span>Nueva cita</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 space-y-5">
        {/* Controles: segmentado Día|Semana|Mes (≥44px) + navegador de fecha (≥44px) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Vista de la agenda"
            className="inline-flex items-center gap-1 p-1 rounded-control bg-neutro"
          >
            {PESTANAS_VISTA.map((pestana) => {
              const activa = vista === pestana.key;
              return (
                <button
                  key={pestana.key}
                  type="button"
                  onClick={() => setVista(pestana.key)}
                  aria-pressed={activa}
                  aria-label={pestana.label}
                  className={`min-h-[44px] h-11 px-3.5 sm:px-4 rounded-control font-sans text-secundario cursor-pointer transition-colors ${
                    activa
                      ? 'bg-lienzo border border-borde-control text-tinta font-semibold'
                      : 'bg-transparent border border-transparent text-tinta-2 hover:text-tinta font-medium'
                  }`}
                >
                  {ETIQUETA_SEGMENTO_VISTA[pestana.key]}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setFechaBaseYmd(hoyBogotaYmd())}
              disabled={periodoIncluyeHoyBogota(rangoConsulta.diasPeriodo)}
              aria-label="Ir a hoy"
              className="min-h-[44px] h-11 px-3.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control font-sans text-secundario font-semibold text-tinta cursor-pointer transition-colors disabled:bg-neutro disabled:border-borde disabled:text-tinta-2 disabled:cursor-default"
            >
              Hoy
            </button>

            <div className="inline-flex items-center bg-lienzo border border-borde-control rounded-control">
              <button
                type="button"
                onClick={() => moverPeriodo(-1)}
                aria-label="Periodo anterior"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-l-control bg-transparent hover:bg-bento border-0 text-tinta flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className="px-3 font-sans text-secundario font-semibold text-tinta tabular-nums select-none">
                {vista === 'dia'
                  ? formatearTituloDia(fechaBaseYmd)
                  : vista === 'mes'
                    ? tituloMes(fechaBaseYmd)
                    : `Semana ${rangoConsulta.diasYmd[0]} → ${rangoConsulta.diasYmd[6]}`}
              </span>
              <button
                type="button"
                onClick={() => moverPeriodo(1)}
                aria-label="Periodo siguiente"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-r-control bg-transparent hover:bg-bento border-0 text-tinta flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Aviso si una cuenta specialist aún no tiene perfil vinculado (A2) */}
        {!cargando && specialistSinVinculo && (
          <section className="rounded-tarjeta bg-aviso-50 border border-borde p-4 sm:p-5 flex items-start gap-3">
            <AlertTriangle size={18} className="text-aviso shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="m-0 font-sans text-titulo-tarjeta text-tinta">
                Cuenta de especialista pendiente de vinculación
              </h2>
              <p className="m-0 mt-1 text-secundario text-tinta-2 leading-relaxed">
                Por privacidad, tu perfil solo muestra tus propias citas asignadas. Pide al titular del estudio vincular tu cuenta de usuario en Catálogo y equipo → Equipo y comisiones.
              </p>
            </div>
          </section>
        )}

        {/* Filtro por especialista con anillo de serie 1..8 (oculto para rol specialist · A2) */}
        {!esSpecialist && estilistas.length > 0 && (
          <div className="v-noscroll flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFiltroEspecialistaId('todas')}
              className={`min-h-[44px] h-11 shrink-0 px-4 rounded-full text-secundario border cursor-pointer transition-colors ${
                filtroEspecialistaId === 'todas'
                  ? 'bg-tinta text-white border-tinta font-semibold'
                  : 'bg-lienzo text-tinta border-borde-control hover:bg-bento font-medium'
              }`}
            >
              Todo el equipo
            </button>
            {estilistas.map((est, idx) => {
              const activa = filtroEspecialistaId === est.id;
              const colorEquipo = obtenerColorEquipoPorIndice(idx);
              return (
                <button
                  key={est.id}
                  type="button"
                  onClick={() => setFiltroEspecialistaId(est.id)}
                  className={`min-h-[44px] h-11 shrink-0 pl-2 pr-3.5 rounded-full text-secundario border inline-flex items-center gap-2 cursor-pointer transition-colors ${
                    activa
                      ? 'bg-neutro text-tinta border-tinta font-semibold'
                      : 'bg-lienzo text-tinta border-borde-control hover:bg-bento font-medium'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-6 h-6 rounded-full bg-lienzo text-leyenda font-bold text-tinta inline-flex items-center justify-center ring-2 ${colorEquipo.anilloClass} shrink-0`}
                  >
                    {obtenerInicialesEspecialista(est.nombre)}
                  </span>
                  <span>{est.nombre}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Cuerpo de citas (Día, Semana o Mes) */}
        {cargando ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-shimmer h-24 rounded-tarjeta" />
            ))}
          </div>
        ) : vista === 'mes' && grillaMensual ? (
          <VistaMensualAgenda
            grilla={grillaMensual}
            onSeleccionarDia={(diaYmd) => {
              setFechaBaseYmd(diaYmd);
              setVista('dia');
            }}
          />
        ) : vista === 'dia' ? (
          <>
            {/* ── MÓVIL (< lg): Lista limpia agrupada por hora + línea «Ahora» ── */}
            <div className="lg:hidden">
              {citasDiaOrdenadas.length === 0 ? (
                <section className="bg-lienzo rounded-tarjeta border border-borde p-8 text-center">
                  <CalendarIcon size={24} className="text-tinta-2 mx-auto mb-3" />
                  <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                    Sin citas programadas para este día
                  </h2>
                  <p className="mt-1.5 mb-0 text-secundario text-tinta-2 max-w-sm mx-auto leading-relaxed">
                    Las citas reservadas desde tu vitrina pública o creadas aquí aparecerán ordenadas por hora.
                  </p>
                </section>
              ) : (
                <div className="bg-lienzo rounded-tarjeta border border-borde overflow-hidden">
                  {citasDiaOrdenadas.map((cita, idx) => {
                    const specialistName =
                      cita.specialistName ?? estilistaMap[cita.specialistId] ?? 'Especialista';
                    const serviceName =
                      cita.serviceName ??
                      (cita.serviceId ? servicioMap[cita.serviceId] : undefined) ??
                      'Servicio';
                    const colorEquipo = obtenerColorEspecialista(cita.specialistId);
                    return (
                      <React.Fragment key={cita.id}>
                        {indiceInsercionAhoraMovil === idx && (
                          <SeparadorAhoraMovil horaHm={horaAhoraBogota} />
                        )}
                        <FilaCitaMovilAgenda
                          cita={cita}
                          specialistName={specialistName}
                          serviceName={serviceName}
                          salonName={org?.name ?? 'Mi estudio'}
                          workspaceShortLabel={etiquetaWorkspace.shortLabel}
                          colorEquipo={colorEquipo}
                          esUltima={
                            idx === citasDiaOrdenadas.length - 1 &&
                            indiceInsercionAhoraMovil !== citasDiaOrdenadas.length
                          }
                          onAbrirEnSilla={() => abrirEnSilla(cita)}
                          onCambiarEstado={(st) => cambiarEstado(cita, st)}
                          onReprogramar={() => abrirModalReprogramar(cita)}
                        />
                      </React.Fragment>
                    );
                  })}
                  {indiceInsercionAhoraMovil === citasDiaOrdenadas.length && (
                    <SeparadorAhoraMovil horaHm={horaAhoraBogota} />
                  )}
                </div>
              )}
            </div>

            {/* ── ESCRITORIO (≥ lg): Columnas por especialista + canal fijo 56px (`1h = 96px`) ── */}
            <div className="hidden lg:block">
              {columnasDiaEscritorio.length === 0 && citasDiaOrdenadas.length === 0 ? (
                <section className="bg-lienzo rounded-tarjeta border border-borde p-10 text-center">
                  <CalendarIcon size={26} className="text-tinta-2 mx-auto mb-3" />
                  <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                    Sin citas programadas para este día
                  </h2>
                  <p className="mt-1.5 mb-0 text-secundario text-tinta-2 max-w-sm mx-auto leading-relaxed">
                    Las citas reservadas desde tu vitrina pública o creadas aquí aparecerán en el tablero horario.
                  </p>
                </section>
              ) : (
                <section
                  aria-label="Tablero horario del día por especialista"
                  className="bg-lienzo rounded-tarjeta border border-borde overflow-hidden"
                >
                  <div className="overflow-x-auto">
                    <div
                      className="min-w-full"
                      style={{
                        minWidth: `${56 + Math.max(1, columnasDiaEscritorio.length) * 220}px`,
                      }}
                    >
                      {/* Cabecera de columnas por especialista */}
                      <div className="flex items-stretch bg-bento border-b border-borde">
                        <div
                          className="w-14 shrink-0 border-r border-borde flex items-center justify-center text-leyenda text-tinta-2"
                          aria-hidden="true"
                        >
                          Hora
                        </div>
                        {columnasDiaEscritorio.map((col, idx) => (
                          <div
                            key={col.id}
                            className={`flex-1 min-w-[220px] px-3.5 py-3 flex items-center gap-2.5 ${
                              idx < columnasDiaEscritorio.length - 1 ? 'border-r border-borde' : ''
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-7 h-7 rounded-full bg-lienzo text-leyenda font-bold text-tinta inline-flex items-center justify-center ring-2 ${col.color.anilloClass} shrink-0`}
                            >
                              {obtenerInicialesEspecialista(col.nombre)}
                            </span>
                            <div className="min-w-0">
                              <span className="block text-secundario font-semibold text-tinta truncate">
                                {col.nombre}
                              </span>
                              <span className="block text-leyenda text-tinta-2 truncate">
                                {etiquetaWorkspace.shortLabel} {col.numeroEstacion}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Cuerpo horario: canal izquierdo fijo de 56px + columnas con altura proporcional */}
                      <div
                        className="relative flex"
                        style={{ height: `${rangoHorasDia.altoTotalPx}px` }}
                      >
                        {/* Canal de horas fijo de 56px (`w-14 shrink-0`) */}
                        <div className="w-14 shrink-0 border-r border-borde bg-lienzo select-none">
                          {rangoHorasDia.horas.map((hora, idx) => (
                            <div
                              key={hora}
                              style={{ height: `${ALTO_HORA_AGENDA_PX}px` }}
                              className={`pr-2 pt-1.5 text-right font-sans text-leyenda text-tinta-2 tabular-nums ${
                                idx < rangoHorasDia.horas.length - 1 ? 'border-b border-borde' : ''
                              }`}
                            >
                              {`${String(hora).padStart(2, '0')}:00`}
                            </div>
                          ))}
                        </div>

                        {/* Área de columnas de especialistas */}
                        <div className="flex-1 flex relative min-w-0">
                          {/* Líneas de hora enteras `1px border-borde` (sin medias horas punteadas) */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 flex flex-col"
                          >
                            {rangoHorasDia.horas.map((hora, idx) => (
                              <div
                                key={`grid-${hora}`}
                                style={{ height: `${ALTO_HORA_AGENDA_PX}px` }}
                                className={
                                  idx < rangoHorasDia.horas.length - 1
                                    ? 'border-b border-borde'
                                    : ''
                                }
                              />
                            ))}
                          </div>

                          {/* Indicador «Ahora» en vivo: línea coral de 2px + punto 8px + píldora blanca en tinta */}
                          {topLineaAhoraPx !== null && (
                            <div
                              aria-label={`Hora actual ${horaAhoraBogota}`}
                              style={{ top: `${topLineaAhoraPx}px` }}
                              className="pointer-events-none absolute inset-x-0 z-20 -translate-y-1/2 flex items-center"
                            >
                              <span className="w-2 h-2 rounded-full bg-coral -ml-1 shrink-0" />
                              <span className="ml-1.5 px-2 py-0.5 rounded-full bg-lienzo border border-borde font-sans text-leyenda font-semibold text-tinta tabular-nums shrink-0">
                                {horaAhoraBogota}
                              </span>
                              <span className="flex-1 h-0.5 bg-coral" />
                            </div>
                          )}

                          {/* Columnas individuales con citas posicionadas proporcionalmente */}
                          {columnasDiaEscritorio.map((col, colIdx) => {
                            const citasCol = citasDiaOrdenadas.filter(
                              (c) => c.specialistId === col.id
                            );
                            const posicionadas = posicionarCitasColumnaDia(
                              citasCol,
                              rangoHorasDia.horaInicio,
                              ALTO_HORA_AGENDA_PX
                            );

                            return (
                              <div
                                key={col.id}
                                className={`flex-1 min-w-[220px] relative ${
                                  colIdx < columnasDiaEscritorio.length - 1
                                    ? 'border-r border-borde'
                                    : ''
                                }`}
                              >
                                {posicionadas.map((item) => {
                                  const { cita } = item;
                                  const cfgEstado = STATUS_BADGE[cita.status];
                                  const horaIni = formatearHoraBogotaHm(cita.startsAt);
                                  const horaFin = formatearHoraBogotaHm(cita.endsAt);
                                  const serviceName =
                                    cita.serviceName ??
                                    (cita.serviceId ? servicioMap[cita.serviceId] : undefined) ??
                                    'Servicio';
                                  const anchoPct = 100 / item.totalColumnasSolape;
                                  const leftPct = item.columnaSolape * anchoPct;
                                  const activaParaSilla =
                                    cita.status !== 'cancelled' && cita.status !== 'no_show';

                                  return (
                                    <div
                                      key={cita.id}
                                      style={{
                                        top: `${item.topPx + 1}px`,
                                        height: `${Math.max(26, item.heightPx - 2)}px`,
                                        left: `calc(${leftPct}% + 4px)`,
                                        width: `calc(${anchoPct}% - 8px)`,
                                      }}
                                      onClick={() => setCitaDetalleId(cita.id)}
                                      role="button"
                                      tabIndex={0}
                                      onKeyDown={(ev) => {
                                        if (ev.key === 'Enter' || ev.key === ' ') {
                                          ev.preventDefault();
                                          setCitaDetalleId(cita.id);
                                        }
                                      }}
                                      className={`absolute z-10 rounded-control border border-borde overflow-hidden flex text-left cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-tinta ${
                                        cita.status === 'cancelled'
                                          ? 'bg-bento hover:bg-neutro'
                                          : `${cfgEstado.cardSurfaceClass} hover:bg-bento`
                                      }`}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={`w-[3px] shrink-0 ${col.color.barraClass}`}
                                      />
                                      <div className="min-w-0 flex-1 px-2.5 py-1.5 flex flex-col justify-between gap-1 overflow-hidden">
                                        {item.esCompacta ? (
                                          <div className="flex items-center justify-between gap-1.5 min-w-0">
                                            <span className="font-sans text-leyenda font-semibold text-tinta tabular-nums truncate">
                                              {horaIni} · {cita.customerName}
                                            </span>
                                            <ChipEstadoCita status={cita.status} compacto />
                                          </div>
                                        ) : (
                                          <>
                                            <div className="min-w-0 space-y-0.5">
                                              <div className="flex items-start justify-between gap-1.5">
                                                <span className="font-sans text-leyenda font-semibold text-tinta-2 tabular-nums">
                                                  {horaIni} – {horaFin}
                                                </span>
                                                <ChipEstadoCita status={cita.status} compacto />
                                              </div>
                                              <div className="font-sans text-secundario font-semibold text-tinta truncate">
                                                {cita.customerName}
                                              </div>
                                              {item.heightPx >= 72 && (
                                                <div className="font-sans text-leyenda text-tinta-2 truncate">
                                                  {serviceName} · {col.nombre}
                                                </div>
                                              )}
                                            </div>

                                            {item.heightPx >= 112 && activaParaSilla && (
                                              <div className="pt-1 flex items-center gap-1.5">
                                                <button
                                                  type="button"
                                                  onClick={(ev) => {
                                                    ev.stopPropagation();
                                                    void abrirEnSilla(cita);
                                                  }}
                                                  className="h-7 px-2.5 rounded-control bg-lienzo hover:bg-neutro border border-borde-control font-sans text-leyenda font-semibold text-tinta inline-flex items-center gap-1 cursor-pointer transition-colors"
                                                >
                                                  <span>Abrir en {etiquetaWorkspace.shortLabel}</span>
                                                  <ArrowRight size={12} aria-hidden="true" />
                                                </button>
                                              </div>
                                            )}
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          </>
        ) : (
          /* ── VISTA SEMANAL (7 columnas limpias en Aire) ─────────────────── */
          <div className="grid grid-cols-1 lg:grid-cols-7 gap-3">
            {rangoConsulta.diasYmd.map((diaYmd) => {
              const dow = diaSemanaBogota(diaYmd);
              const [, mm, dd] = diaYmd.split('-');
              const citasDia = citasFiltradas.filter(
                (c) => formatearFechaBogotaYmd(c.startsAt) === diaYmd
              );
              const esHoy = diaYmd === hoyBogotaYmd(ahoraReloj);

              return (
                <section
                  key={diaYmd}
                  className={`bg-lienzo rounded-tarjeta border p-3.5 flex flex-col gap-2.5 min-h-[220px] ${
                    esHoy ? 'border-tinta' : 'border-borde'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFechaBaseYmd(diaYmd);
                      setVista('dia');
                    }}
                    className="w-full min-h-[44px] text-left bg-transparent border-0 p-0 pb-2 border-b border-borde flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-sans text-etiqueta text-tinta-2">
                      {DIAS_SEMANA_CORTOS[dow]}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center px-2 h-7 rounded-full font-sans text-etiqueta tabular-nums ${
                        esHoy ? 'bg-tinta text-white' : 'text-tinta'
                      }`}
                    >
                      {dd}/{mm}
                    </span>
                  </button>

                  {citasDia.length === 0 ? (
                    <span className="text-leyenda text-tinta-2 py-4 text-center">Libre</span>
                  ) : (
                    <div className="space-y-2">
                      {citasDia.map((c) => {
                        const colorEq = obtenerColorEspecialista(c.specialistId);
                        const nombreEsp =
                          c.specialistName ?? estilistaMap[c.specialistId] ?? 'Especialista';
                        return (
                          <div
                            key={c.id}
                            className={`rounded-control border border-borde overflow-hidden flex ${
                              c.status === 'cancelled' ? 'bg-bento' : 'bg-lienzo'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-[3px] shrink-0 ${colorEq.barraClass}`}
                            />
                            <div className="p-2.5 min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-sans text-leyenda font-semibold text-tinta tabular-nums">
                                  {formatearHoraBogotaHm(c.startsAt)}
                                </span>
                                <span className="text-leyenda text-tinta-2 truncate">
                                  {nombreEsp}
                                </span>
                              </div>
                              <div className="font-sans text-secundario font-semibold text-tinta truncate">
                                {c.customerName}
                              </div>
                              <ChipEstadoCita status={c.status} compacto />
                              {c.status !== 'cancelled' && c.status !== 'no_show' && (
                                <button
                                  type="button"
                                  onClick={() => abrirEnSilla(c)}
                                  className="w-full min-h-[36px] py-1.5 px-2.5 rounded-control bg-tinta hover:bg-tinta text-white font-sans text-leyenda font-semibold cursor-pointer border-0"
                                >
                                  Abrir en {etiquetaWorkspace.shortLabel}
                                </button>
                              )}
                              {c.status !== 'completed' && c.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => abrirModalReprogramar(c)}
                                  className="w-full min-h-[36px] py-1.5 px-2.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta font-sans text-leyenda font-semibold cursor-pointer transition-colors"
                                >
                                  Reprogramar
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Diálogo de detalle / gestión rápida de cita (escritorio Día) */}
      {citaDetalle && (
        <div
          onClick={() => setCitaDetalleId(null)}
          className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Cita de ${citaDetalle.customerName}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-sans text-secundario font-semibold text-tinta tabular-nums">
                    {formatearHoraBogotaHm(citaDetalle.startsAt)} –{' '}
                    {formatearHoraBogotaHm(citaDetalle.endsAt)}
                  </span>
                  <ChipEstadoCita status={citaDetalle.status} />
                  <span className="px-2 py-0.5 rounded-full bg-neutro text-leyenda text-tinta-2">
                    {citaDetalle.source === 'web_vitrina' ? 'Página pública' : 'Estudio'}
                  </span>
                </div>
                <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                  {citaDetalle.customerName}
                </h2>
                <p className="m-0 text-secundario text-tinta-2 tabular-nums">
                  {citaDetalle.serviceName ??
                    (citaDetalle.serviceId ? servicioMap[citaDetalle.serviceId] : undefined) ??
                    'Servicio'}{' '}
                  ·{' '}
                  {citaDetalle.specialistName ??
                    estilistaMap[citaDetalle.specialistId] ??
                    'Especialista'}{' '}
                  · {citaDetalle.customerPhone}
                </p>
                {citaDetalle.notes && (
                  <p className="m-0 pt-1 text-secundario text-tinta-2">“{citaDetalle.notes}”</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCitaDetalleId(null)}
                aria-label="Cerrar detalle de cita"
                className="w-11 h-11 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <AccionesCitaAgenda
              cita={citaDetalle}
              serviceName={
                citaDetalle.serviceName ??
                (citaDetalle.serviceId ? servicioMap[citaDetalle.serviceId] : undefined) ??
                'Servicio'
              }
              salonName={org?.name ?? 'Mi estudio'}
              workspaceShortLabel={etiquetaWorkspace.shortLabel}
              onAbrirEnSilla={() => {
                setCitaDetalleId(null);
                void abrirEnSilla(citaDetalle);
              }}
              onCambiarEstado={(st) => {
                void cambiarEstado(citaDetalle, st);
                setCitaDetalleId(null);
              }}
              onReprogramar={() => {
                const objetivo = citaDetalle;
                setCitaDetalleId(null);
                abrirModalReprogramar(objetivo);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal Nueva Cita */}
      {modalNueva && (
        <div
          onClick={() => !guardandoCita && cerrarModalNueva()}
          className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Nueva cita"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante p-6 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                Nueva cita
              </h2>
              <button
                type="button"
                onClick={cerrarModalNueva}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {pedidoVitrina && (
              <p className="m-0 mb-4 rounded-control border border-borde bg-bento px-3.5 py-2.5 font-sans text-secundario text-tinta-2">
                Agendando la solicitud{' '}
                <strong className="font-mono text-codigo text-tinta tabular-nums">
                  {pedidoVitrina.orderCode ?? 'de la vitrina'}
                </strong>
                . Al guardar, la cita queda vinculada al pedido para no agendarla dos veces.
              </p>
            )}

            <form onSubmit={crearCitaManual} className="space-y-4">
              {clientas.length > 0 && (
                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Cliente registrado (opcional)
                  </span>
                  <select
                    value={nuevaClientaId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setNuevaClientaId(id);
                      const cli = clientas.find((c) => c.id === id);
                      if (cli) {
                        setNuevoNombre(cli.nombre);
                        setNuevoTelefono(cli.telefono);
                      }
                    }}
                    className={CLASE_CAMPO_AGENDA}
                  >
                    <option value="">— Nuevo / ingreso rápido —</option>
                    {clientas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} {c.telefono ? `· ${c.telefono}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Nombre del cliente *
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={nuevoNombre}
                    onChange={(e) => setNuevoNombre(e.target.value)}
                    placeholder="Nombre completo"
                    className={CLASE_CAMPO_AGENDA}
                  />
                </label>

                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Teléfono / WhatsApp *
                  </span>
                  <input
                    type="tel"
                    required
                    value={nuevoTelefono}
                    onChange={(e) => setNuevoTelefono(e.target.value)}
                    placeholder="300 123 4567"
                    className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Especialista *
                  </span>
                  <select
                    required
                    disabled={esSpecialist}
                    value={nuevaEspecialistaId}
                    onChange={(e) => setNuevaEspecialistaId(e.target.value)}
                    className={CLASE_CAMPO_AGENDA}
                  >
                    {estilistasOperables.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Servicio
                  </span>
                  <select
                    value={nuevoServicioId}
                    onChange={(e) => {
                      setNuevoServicioId(e.target.value);
                      setDuracionOverrideNueva(null);
                    }}
                    className={CLASE_CAMPO_AGENDA}
                  >
                    {servicios.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Guardarraíles clínicos capilares exclusivos de hair_studio (A13) */}
              {hairClinical.packActivo &&
                (guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos ||
                  guardarrailesNuevaCita.alertaParche48h ||
                  guardarrailesNuevaCita.bloqueoConsentimientoDecoloracion) && (
                  <div className="space-y-2">
                    {guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos && (
                      <div className="p-3 rounded-control bg-bento border border-borde flex flex-wrap items-center justify-between gap-2 text-secundario">
                        <span className="text-tinta">
                          Sugerencia tipo 4: reservar bloque extendido de{' '}
                          <strong className="tabular-nums">
                            {guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos} min
                          </strong>
                          .
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDuracionOverrideNueva(
                              guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos
                            )
                          }
                          className="h-9 px-3 rounded-control bg-lienzo hover:bg-neutro border border-borde-control text-etiqueta text-tinta cursor-pointer transition-colors"
                        >
                          Aplicar {guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos} min
                        </button>
                      </div>
                    )}

                    {guardarrailesNuevaCita.alertaParche48h && (
                      <div className="p-3 rounded-control bg-aviso-50 border border-aviso flex items-start gap-2 text-secundario text-aviso">
                        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                        <span>{guardarrailesNuevaCita.alertaParche48h}</span>
                      </div>
                    )}

                    {guardarrailesNuevaCita.bloqueoConsentimientoDecoloracion && (
                      <div className="p-3 rounded-control bg-error-50 border border-error flex items-start gap-2 text-secundario text-error">
                        <ShieldAlert size={16} className="shrink-0 mt-0.5" />
                        <span>
                          {guardarrailesNuevaCita.bloqueoConsentimientoDecoloracion} (se guardará por confirmar).
                        </span>
                      </div>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Fecha *
                  </span>
                  <input
                    type="date"
                    required
                    value={nuevaFecha}
                    onChange={(e) => setNuevaFecha(e.target.value)}
                    className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                  />
                </label>

                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Hora disponible *
                  </span>
                  {slotsModalNueva.length > 0 ? (
                    <select
                      value={
                        slotsModalNueva.some((s) => s.label === nuevaHora)
                          ? nuevaHora
                          : slotsModalNueva[0].label
                      }
                      onChange={(e) => setNuevaHora(e.target.value)}
                      className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                    >
                      {slotsModalNueva.map((slot) => (
                        <option key={slot.label} value={slot.label}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="time"
                      required
                      value={nuevaHora}
                      onChange={(e) => setNuevaHora(e.target.value)}
                      className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                    />
                  )}
                </label>
              </div>

              <label className="block">
                <span className="block text-etiqueta text-tinta mb-1.5">
                  Notas
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={nuevasNotas}
                  onChange={(e) => setNuevasNotas(e.target.value)}
                  placeholder="Opcional…"
                  className={CLASE_CAMPO_AGENDA}
                />
              </label>

              <button
                type="submit"
                disabled={guardandoCita || estilistas.length === 0}
                className="w-full h-11 min-h-[44px] px-5 rounded-control bg-coral-600 hover:bg-coral-700 text-white text-boton cursor-pointer border-0 transition-colors disabled:bg-neutro disabled:text-tinta-2 disabled:cursor-not-allowed"
              >
                {guardandoCita ? 'Guardando cita…' : 'Guardar cita'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reprogramar Cita (M5) */}
      {citaReprogramando && (
        <div
          onClick={() => !guardandoReprog && setCitaReprogramando(null)}
          className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reprogramar cita"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante p-6 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                  Reprogramar cita
                </h2>
                <p className="m-0 mt-0.5 text-secundario text-tinta-2">
                  {citaReprogramando.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCitaReprogramando(null)}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={confirmarReprogramacion} className="space-y-4">
              <label className="block">
                <span className="block text-etiqueta text-tinta mb-1.5">
                  Especialista *
                </span>
                <select
                  required
                  disabled={esSpecialist}
                  value={reprogEspecialistaId}
                  onChange={(e) => setReprogEspecialistaId(e.target.value)}
                  className={CLASE_CAMPO_AGENDA}
                >
                  {estilistasOperables.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Nueva fecha *
                  </span>
                  <input
                    type="date"
                    required
                    value={reprogFecha}
                    onChange={(e) => setReprogFecha(e.target.value)}
                    className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                  />
                </label>

                <label className="block">
                  <span className="block text-etiqueta text-tinta mb-1.5">
                    Nueva hora ({duracionCitaReprogramando} min) *
                  </span>
                  {slotsReprogramacion.length > 0 ? (
                    <select
                      value={sincronizarHoraConSlotsDisponibles(reprogHora, slotsReprogramacion)}
                      onChange={(e) => setReprogHora(e.target.value)}
                      className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                    >
                      {slotsReprogramacion.map((slot) => (
                        <option key={slot.label} value={slot.label}>
                          {slot.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="time"
                      required
                      value={reprogHora}
                      onChange={(e) => setReprogHora(e.target.value)}
                      className={`${CLASE_CAMPO_AGENDA} tabular-nums`}
                    />
                  )}
                </label>
              </div>

              <label className="block">
                <span className="block text-etiqueta text-tinta mb-1.5">
                  Nota operativa
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={reprogNotas}
                  onChange={(e) => setReprogNotas(e.target.value)}
                  placeholder="Opcional…"
                  className={CLASE_CAMPO_AGENDA}
                />
              </label>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={guardandoReprog}
                  className="flex-1 h-11 min-h-[44px] px-4 rounded-control bg-coral-600 hover:bg-coral-700 text-white text-boton cursor-pointer border-0 transition-colors disabled:bg-neutro disabled:text-tinta-2 disabled:cursor-not-allowed"
                >
                  {guardandoReprog ? 'Guardando cambio…' : 'Confirmar reprogramación'}
                </button>
                <button
                  type="button"
                  disabled={guardandoReprog}
                  onClick={() => setCitaReprogramando(null)}
                  className="h-11 min-h-[44px] px-4 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-secundario font-semibold text-tinta cursor-pointer transition-colors disabled:bg-neutro disabled:border-borde disabled:text-tinta-2"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Horarios por Especialista */}
      {modalHorarios && esAdmin && (
        <div
          onClick={() => setModalHorarios(false)}
          className="fixed inset-0 z-50 bg-tinta/40 flex items-end sm:items-center justify-center p-0 sm:p-4 veli-fade-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Horarios por especialista"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-lienzo rounded-t-hoja sm:rounded-bento border border-borde shadow-flotante p-6 sm:p-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 font-sans text-titulo-seccion text-tinta">
                Horarios por especialista
              </h2>
              <button
                type="button"
                onClick={() => setModalHorarios(false)}
                aria-label="Cerrar"
                className="w-11 h-11 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <select
              value={horarioSpecId}
              onChange={(e) => setHorarioSpecId(e.target.value)}
              className={`${CLASE_CAMPO_AGENDA} font-semibold`}
            >
              {estilistas.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>

            <div className="space-y-2">
              {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                const regla = obtenerReglaDia(horarioSpecId, dow);
                return (
                  <div
                    key={dow}
                    className="p-3 rounded-control bg-bento border border-borde flex flex-wrap items-center justify-between gap-2"
                  >
                    <label className="inline-flex items-center gap-2.5 text-secundario font-semibold text-tinta cursor-pointer min-w-[115px] min-h-[36px]">
                      <input
                        type="checkbox"
                        checked={regla.active}
                        disabled={guardandoHorarioDia === dow}
                        onChange={(e) => actualizarReglaDia(dow, { active: e.target.checked })}
                        className="w-4 h-4 accent-tinta"
                      />
                      <span>{DIAS_SEMANA_LARGOS[dow]}</span>
                    </label>

                    {regla.active ? (
                      <div className="inline-flex items-center gap-1.5 font-sans text-secundario tabular-nums">
                        <input
                          type="time"
                          value={regla.startTime}
                          onChange={(e) =>
                            actualizarReglaDia(dow, { startTime: e.target.value })
                          }
                          className="h-10 bg-lienzo border border-borde-control rounded-control px-2.5 text-secundario text-tinta tabular-nums"
                        />
                        <span className="text-tinta-2">–</span>
                        <input
                          type="time"
                          value={regla.endTime}
                          onChange={(e) => actualizarReglaDia(dow, { endTime: e.target.value })}
                          className="h-10 bg-lienzo border border-borde-control rounded-control px-2.5 text-secundario text-tinta tabular-nums"
                        />
                      </div>
                    ) : (
                      <span className="text-secundario text-tinta-2">Día libre</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Separador «Ahora» en la lista móvil (`DESIGN.md` §2.2 y §5.6): línea coral 2px + punto 8px + hora en tinta. */
function SeparadorAhoraMovil({ horaHm }: { horaHm: string }) {
  return (
    <div
      aria-label={`Hora actual ${horaHm}`}
      className="px-4 py-2 bg-lienzo border-b border-borde flex items-center gap-2"
    >
      <span aria-hidden="true" className="w-2 h-2 rounded-full bg-coral shrink-0" />
      <span className="px-2 py-0.5 rounded-full bg-lienzo border border-borde font-sans text-leyenda font-semibold text-tinta tabular-nums shrink-0">
        Ahora · {horaHm}
      </span>
      <span aria-hidden="true" className="flex-1 h-0.5 bg-coral" />
    </div>
  );
}

/** Botonera de gestión reutilizada en la lista móvil y el diálogo de cita en escritorio. */
function AccionesCitaAgenda({
  cita,
  serviceName,
  salonName,
  workspaceShortLabel,
  onAbrirEnSilla,
  onCambiarEstado,
  onReprogramar,
}: {
  cita: AppointmentRecord;
  serviceName: string;
  salonName: string;
  workspaceShortLabel: string;
  onAbrirEnSilla: () => void;
  onCambiarEstado: (st: AppointmentStatus) => void;
  onReprogramar: () => void;
}) {
  const horaInicio = formatearHoraBogotaHm(cita.startsAt);
  const chatUrl = enlaceWhatsApp(
    cita.customerPhone,
    `Hola ${cita.customerName}, te confirmamos tu cita de *${serviceName}* en *${salonName}* a las ${horaInicio}.`
  );
  const activaParaSilla = cita.status !== 'cancelled' && cita.status !== 'no_show';
  const puedeMarcarNoShow = cita.status === 'pending' || cita.status === 'confirmed';
  const puedeReprogramar = cita.status !== 'completed' && cita.status !== 'cancelled';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {activaParaSilla && (
        <button
          type="button"
          onClick={onAbrirEnSilla}
          className="min-h-[44px] h-11 px-4 rounded-control bg-tinta hover:bg-tinta text-white font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer border-0 transition-colors"
        >
          <Sparkles size={15} aria-hidden="true" />
          <span>Abrir en {workspaceShortLabel}</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}

      {cita.status === 'pending' && (
        <button
          type="button"
          onClick={() => onCambiarEstado('confirmed')}
          className="min-h-[44px] h-11 px-3.5 rounded-control bg-info-50 hover:bg-neutro border border-info text-info font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Check size={15} aria-hidden="true" />
          <span>Confirmar</span>
        </button>
      )}

      {(cita.status === 'confirmed' || cita.status === 'in_chair') && (
        <button
          type="button"
          onClick={() => onCambiarEstado('completed')}
          className="min-h-[44px] h-11 px-3.5 rounded-control bg-exito-50 hover:bg-neutro border border-exito text-exito font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <CircleCheck size={15} aria-hidden="true" />
          <span>Completada</span>
        </button>
      )}

      {puedeReprogramar && (
        <button
          type="button"
          onClick={onReprogramar}
          className="min-h-[44px] h-11 px-3.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <CalendarClock size={15} aria-hidden="true" />
          <span>Reprogramar</span>
        </button>
      )}

      {puedeMarcarNoShow && (
        <button
          type="button"
          onClick={() => onCambiarEstado('no_show')}
          className="min-h-[44px] h-11 px-3.5 rounded-control bg-lienzo hover:bg-error-50 border border-borde-control text-error font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <UserX size={15} aria-hidden="true" />
          <span>No asistió</span>
        </button>
      )}

      {chatUrl && (
        <a
          href={chatUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Escribir por WhatsApp"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta inline-flex items-center justify-center no-underline transition-colors"
        >
          <MessageCircle size={16} aria-hidden="true" />
        </a>
      )}

      {activaParaSilla && cita.status !== 'completed' && (
        <button
          type="button"
          onClick={() => onCambiarEstado('cancelled')}
          className="min-h-[44px] h-11 px-3.5 rounded-control bg-lienzo hover:bg-bento border border-borde-control text-tinta-2 hover:text-tinta font-sans text-secundario font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Ban size={14} aria-hidden="true" />
          <span>Cancelar</span>
        </button>
      )}
    </div>
  );
}

/** Fila limpia de Agenda móvil (`DESIGN.md` §5.6): `min-h-16`, `border-b border-borde`, barra izquierda de 3px con color de equipo + nombre. */
function FilaCitaMovilAgenda({
  cita,
  specialistName,
  serviceName,
  salonName,
  workspaceShortLabel,
  colorEquipo,
  esUltima,
  onAbrirEnSilla,
  onCambiarEstado,
  onReprogramar,
}: {
  cita: AppointmentRecord;
  specialistName: string;
  serviceName: string;
  salonName: string;
  workspaceShortLabel: string;
  colorEquipo: ColorEquipoEspecialista;
  esUltima: boolean;
  onAbrirEnSilla: () => void;
  onCambiarEstado: (st: AppointmentStatus) => void;
  onReprogramar: () => void;
}) {
  const [expandida, setExpandida] = useState(false);
  const horaInicio = formatearHoraBogotaHm(cita.startsAt);
  const horaFin = formatearHoraBogotaHm(cita.endsAt);

  return (
    <article
      className={`flex items-stretch ${esUltima ? '' : 'border-b border-borde'} ${
        cita.status === 'cancelled' ? 'bg-bento' : 'bg-lienzo'
      }`}
    >
      <span aria-hidden="true" className={`w-[3px] shrink-0 ${colorEquipo.barraClass}`} />

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setExpandida((prev) => !prev)}
          aria-expanded={expandida}
          className="w-full min-h-16 px-3.5 py-3 bg-transparent border-0 text-left flex items-start justify-between gap-3 cursor-pointer hover:bg-bento transition-colors"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-14 shrink-0 font-sans tabular-nums">
              <span className="block text-secundario font-semibold text-tinta leading-tight">
                {horaInicio}
              </span>
              <span className="block text-leyenda text-tinta-2 leading-tight mt-0.5">
                {horaFin}
              </span>
            </div>

            <div className="min-w-0">
              <h3 className="m-0 font-sans text-titulo-tarjeta text-tinta truncate">
                {cita.customerName}
              </h3>
              <p className="m-0 mt-0.5 font-sans text-secundario text-tinta-2 truncate">
                {serviceName} · {specialistName} ({obtenerInicialesEspecialista(specialistName)})
              </p>
              {cita.notes && (
                <p className="m-0 mt-1 text-leyenda text-tinta-2 truncate">“{cita.notes}”</p>
              )}
            </div>
          </div>

          <div className="shrink-0 pt-0.5">
            <ChipEstadoCita status={cita.status} />
          </div>
        </button>

        {expandida && (
          <div className="px-3.5 pb-3.5 pt-1 border-t border-borde bg-bento">
            <AccionesCitaAgenda
              cita={cita}
              serviceName={serviceName}
              salonName={salonName}
              workspaceShortLabel={workspaceShortLabel}
              onAbrirEnSilla={onAbrirEnSilla}
              onCambiarEstado={onCambiarEstado}
              onReprogramar={onReprogramar}
            />
          </div>
        )}
      </div>
    </article>
  );
}
