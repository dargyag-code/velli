'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Plus,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserX,
  CalendarClock,
  AlertTriangle,
  ShieldAlert,
  X,
} from 'lucide-react';
import VelvetTopHeader from '@/components/v2/VelvetTopHeader';
import VistaMensualAgenda from '@/components/agenda/VistaMensualAgenda';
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

const STATUS_BADGE: Record<
  AppointmentStatus,
  { label: string; classes: string }
> = {
  pending: {
    label: 'Por confirmar',
    classes: 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]',
  },
  confirmed: {
    label: 'Confirmada',
    classes: 'bg-[#F4F4F5] text-[#111111] border-[#E4E4E7]',
  },
  in_chair: {
    label: 'En atención',
    classes: 'bg-[#111111] text-white border-[#111111]',
  },
  completed: {
    label: 'Completada',
    classes: 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/30',
  },
  no_show: {
    label: 'No asistió',
    classes: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
  },
  cancelled: {
    label: 'Cancelada',
    classes: 'bg-[#FAFAFA] text-[#71717A] border-[#E4E4E7]',
  },
};

type VistaAgenda = 'dia' | 'semana' | 'mes';

const PESTANAS_VISTA: ReadonlyArray<{ key: VistaAgenda; label: string }> = [
  { key: 'dia', label: 'Vista diaria' },
  { key: 'semana', label: 'Vista semanal' },
  { key: 'mes', label: 'Vista mensual' },
];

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

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#111111] font-sans pb-16">
      <VelvetTopHeader
        nombreSalon={org?.name}
        ciudadSalon={org?.city ?? undefined}
        rolOrganizacion={org?.role}
        verticalOrganizacion={org?.vertical}
        verticalesActivasOrganizacion={org?.verticalesActivas}
      />

      {/* Sub-header Agenda */}
      <div className="border-b border-[#E4E4E7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="m-0 font-sans text-2xl md:text-3xl font-bold tracking-tight text-[#111111]">
              Agenda
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {esAdmin && estilistas.length > 0 && (
              <button
                type="button"
                onClick={() => setModalHorarios(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-xs font-bold text-[#111111] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal size={14} />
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
              className="min-h-[42px] px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 border-none"
            >
              <Plus size={14} />
              <span>Nueva cita</span>
            </button>
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Controles de vista (Diaria / Semanal / Mensual), Navegación de fecha y Filtro por especialista */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7]">
            {PESTANAS_VISTA.map((pestana) => (
              <button
                key={pestana.key}
                type="button"
                onClick={() => setVista(pestana.key)}
                aria-pressed={vista === pestana.key}
                className={`min-h-[40px] px-3 sm:px-4 py-1.5 rounded-xl font-sans text-xs font-bold cursor-pointer border-none ${
                  vista === pestana.key
                    ? 'bg-[#111111] text-white'
                    : 'bg-transparent text-[#52525B] hover:text-[#111111]'
                }`}
              >
                {pestana.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E4E4E7] rounded-xl p-1">
            <button
              type="button"
              onClick={() => setFechaBaseYmd(hoyBogotaYmd())}
              disabled={periodoIncluyeHoyBogota(rangoConsulta.diasPeriodo)}
              aria-label="Ir a hoy"
              className="min-h-[36px] px-3 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] border-none font-sans text-xs font-bold text-[#111111] cursor-pointer disabled:opacity-50 disabled:cursor-default transition-colors"
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => moverPeriodo(-1)}
              aria-label="Periodo anterior"
              className="w-9 h-9 rounded-xl bg-transparent hover:bg-[#FAFAFA] border-none text-[#111111] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-3 py-1.5 font-sans text-xs font-bold text-[#111111] tabular-nums">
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
              className="w-9 h-9 rounded-xl bg-transparent hover:bg-[#FAFAFA] border-none text-[#111111] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        {/* Aviso claro si una cuenta specialist aún no tiene perfil vinculado por el owner (A2) */}
        {!cargando && specialistSinVinculo && (
          <section className="rounded-xl bg-[#FFFBEB] border border-[#B45309]/30 p-4 sm:p-5 flex items-start gap-3">
            <AlertTriangle size={18} className="text-[#B45309] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="m-0 font-sans text-sm font-bold text-[#111111]">
                Cuenta de especialista pendiente de vinculación
              </h2>
              <p className="m-0 mt-1 text-xs text-[#52525B] leading-relaxed">
                Por privacidad, tu perfil solo muestra tus propias citas asignadas. Pide al titular del estudio vincular tu cuenta de usuario en Servicios y tarifas → Equipo y comisiones.
              </p>
            </div>
          </section>
        )}

        {/* Filtro por especialista (oculto para rol specialist · A2) */}
        {!esSpecialist && estilistas.length > 0 && (
          <div className="v-noscroll flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setFiltroEspecialistaId('todas')}
              className={`min-h-[38px] shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                filtroEspecialistaId === 'todas'
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
              }`}
            >
              Todo el equipo
            </button>
            {estilistas.map((est) => {
              const activa = filtroEspecialistaId === est.id;
              return (
                <button
                  key={est.id}
                  type="button"
                  onClick={() => setFiltroEspecialistaId(est.id)}
                  className={`min-h-[38px] shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                    activa
                      ? 'bg-[#111111] text-white border-[#111111]'
                      : 'bg-white text-[#52525B] border-[#E4E4E7] hover:bg-[#F4F4F5]'
                  }`}
                >
                  <UserCheck size={13} />
                  <span>{est.nombre}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Cuerpo de citas (Diaria, Semanal o Mensual) */}
        {cargando ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton-shimmer h-28 rounded-xl" />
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
          citasFiltradas.length === 0 ? (
            <section className="bg-white rounded-xl border border-[#E4E4E7] p-10 text-center">
              <CalendarIcon size={26} className="text-[#71717A] mx-auto mb-3" />
              <h2 className="m-0 font-sans text-xl font-bold text-[#111111]">
                Sin citas programadas para este día
              </h2>
              <p className="mt-1.5 mb-0 text-xs text-[#52525B] max-w-sm mx-auto leading-relaxed">
                Las citas reservadas desde tu página pública o creadas aquí aparecerán en este listado.
              </p>
            </section>
          ) : (
            <div className="space-y-3.5">
              {citasFiltradas.map((cita) => (
                <TarjetaCitaAgenda
                  key={cita.id}
                  cita={cita}
                  specialistName={cita.specialistName ?? estilistaMap[cita.specialistId] ?? 'Especialista'}
                  serviceName={
                    cita.serviceName ??
                    (cita.serviceId ? servicioMap[cita.serviceId] : undefined) ??
                    'Servicio'
                  }
                  salonName={org?.name ?? 'Mi estudio'}
                  workspaceShortLabel={etiquetaWorkspace.shortLabel}
                  onAbrirEnSilla={() => abrirEnSilla(cita)}
                  onCambiarEstado={(st) => cambiarEstado(cita, st)}
                  onReprogramar={() => abrirModalReprogramar(cita)}
                />
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-7 gap-3">
            {rangoConsulta.diasYmd.map((diaYmd) => {
              const dow = diaSemanaBogota(diaYmd);
              const [, mm, dd] = diaYmd.split('-');
              const citasDia = citasFiltradas.filter(
                (c) => formatearFechaBogotaYmd(c.startsAt) === diaYmd
              );
              const esHoy = diaYmd === formatearFechaBogotaYmd(new Date());

              return (
                <section
                  key={diaYmd}
                  className={`bg-white rounded-xl border p-3.5 flex flex-col gap-2.5 min-h-[220px] ${
                    esHoy ? 'border-[#111111]' : 'border-[#E4E4E7]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setFechaBaseYmd(diaYmd);
                      setVista('dia');
                    }}
                    className="w-full text-left bg-transparent border-none p-0 pb-2 border-b border-[#E4E4E7] flex items-baseline justify-between cursor-pointer"
                  >
                    <span className="font-sans text-xs font-bold uppercase tracking-[0.06em] text-[#52525B]">
                      {DIAS_SEMANA_CORTOS[dow]}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#111111] tabular-nums">
                      {dd}/{mm}
                    </span>
                  </button>

                  {citasDia.length === 0 ? (
                    <span className="text-[11px] text-[#71717A] py-4 text-center">Libre</span>
                  ) : (
                    <div className="space-y-2">
                      {citasDia.map((c) => (
                        <div
                          key={c.id}
                          className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-bold text-[#111111] tabular-nums">
                              {formatearHoraBogotaHm(c.startsAt)}
                            </span>
                            <span className="text-[10px] font-semibold text-[#52525B] truncate">
                              {c.specialistName ?? estilistaMap[c.specialistId] ?? ''}
                            </span>
                          </div>
                          <div className="font-sans text-xs font-bold text-[#111111] truncate">
                            {c.customerName}
                          </div>
                          {c.status !== 'cancelled' && c.status !== 'no_show' && (
                            <button
                              type="button"
                              onClick={() => abrirEnSilla(c)}
                              className="w-full py-1 px-2 rounded-xl bg-[#111111] text-white font-sans text-[10px] font-bold cursor-pointer border-none"
                            >
                              Abrir en {etiquetaWorkspace.shortLabel}
                            </button>
                          )}
                          {c.status !== 'completed' && c.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => abrirModalReprogramar(c)}
                              className="w-full py-1 px-2 rounded-xl bg-white border border-[#E4E4E7] text-[#111111] font-sans text-[10px] font-bold cursor-pointer"
                            >
                              Reprogramar
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </main>

      {/* Modal Nueva Cita */}
      {modalNueva && (
        <div
          onClick={() => !guardandoCita && cerrarModalNueva()}
          className="fixed inset-0 z-50 bg-[#111111]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-xl border border-[#E4E4E7] p-6 sm:p-7 pb-safe"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="m-0 font-sans text-xl font-bold text-[#111111]">
                Nueva cita
              </h2>
              <button
                type="button"
                onClick={cerrarModalNueva}
                aria-label="Cerrar"
                className="w-9 h-9 rounded-full bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {pedidoVitrina && (
              <p className="m-0 mb-4 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2 font-sans text-xs text-[#52525B]">
                Agendando la solicitud{' '}
                <strong className="font-mono text-[#111111] tabular-nums">
                  {pedidoVitrina.orderCode ?? 'de la vitrina'}
                </strong>
                . Al guardar, la cita queda vinculada al pedido para no agendarla dos veces.
              </p>
            )}

            <form onSubmit={crearCitaManual} className="space-y-3.5">
              {clientas.length > 0 && (
                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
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
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111]"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Nombre del cliente *
                  </span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={nuevoNombre}
                    onChange={(e) => setNuevoNombre(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111]"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Teléfono / WhatsApp *
                  </span>
                  <input
                    type="tel"
                    required
                    value={nuevoTelefono}
                    onChange={(e) => setNuevoTelefono(e.target.value)}
                    placeholder="300 123 4567"
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Especialista *
                  </span>
                  <select
                    required
                    disabled={esSpecialist}
                    value={nuevaEspecialistaId}
                    onChange={(e) => setNuevaEspecialistaId(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111] disabled:opacity-75"
                  >
                    {estilistasOperables.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Servicio
                  </span>
                  <select
                    value={nuevoServicioId}
                    onChange={(e) => {
                      setNuevoServicioId(e.target.value);
                      setDuracionOverrideNueva(null);
                    }}
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111]"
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
                      <div className="p-3 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[#111111] font-medium">
                          Sugerencia tipo 4: reservar bloque extendido de{' '}
                          <strong className="font-mono tabular-nums">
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
                          className="px-2.5 py-1 rounded-lg bg-[#111111] text-white text-[11px] font-bold cursor-pointer border-none"
                        >
                          Aplicar {guardarrailesNuevaCita.sugerenciaDuracionTipo4Minutos} min
                        </button>
                      </div>
                    )}

                    {guardarrailesNuevaCita.alertaParche48h && (
                      <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#B45309]/30 flex items-start gap-2 text-xs text-[#B45309]">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <span>{guardarrailesNuevaCita.alertaParche48h}</span>
                      </div>
                    )}

                    {guardarrailesNuevaCita.bloqueoConsentimientoDecoloracion && (
                      <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 flex items-start gap-2 text-xs text-[#DC2626]">
                        <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                        <span>
                          {guardarrailesNuevaCita.bloqueoConsentimientoDecoloracion} (se guardará por confirmar).
                        </span>
                      </div>
                    )}
                  </div>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Fecha *
                  </span>
                  <input
                    type="date"
                    required
                    value={nuevaFecha}
                    onChange={(e) => setNuevaFecha(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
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
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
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
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                    />
                  )}
                </label>
              </div>

              <label className="block">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                  Notas
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={nuevasNotas}
                  onChange={(e) => setNuevasNotas(e.target.value)}
                  placeholder="Opcional…"
                  className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111]"
                />
              </label>

              <button
                type="submit"
                disabled={guardandoCita || estilistas.length === 0}
                className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white font-sans text-sm font-bold cursor-pointer disabled:opacity-50 border-none"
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
          className="fixed inset-0 z-50 bg-[#111111]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-xl border border-[#E4E4E7] p-6 sm:p-7 pb-safe"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="m-0 font-sans text-xl font-bold text-[#111111]">
                  Reprogramar cita
                </h2>
                <p className="m-0 mt-0.5 text-xs text-[#52525B]">
                  {citaReprogramando.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCitaReprogramando(null)}
                className="w-9 h-9 rounded-full bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={confirmarReprogramacion} className="space-y-3.5">
              <label className="block">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                  Especialista *
                </span>
                <select
                  required
                  disabled={esSpecialist}
                  value={reprogEspecialistaId}
                  onChange={(e) => setReprogEspecialistaId(e.target.value)}
                  className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111] disabled:opacity-75"
                >
                  {estilistasOperables.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Nueva fecha *
                  </span>
                  <input
                    type="date"
                    required
                    value={reprogFecha}
                    onChange={(e) => setReprogFecha(e.target.value)}
                    className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                  />
                </label>

                <label className="block">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                    Nueva hora ({duracionCitaReprogramando} min) *
                  </span>
                  {slotsReprogramacion.length > 0 ? (
                    <select
                      value={sincronizarHoraConSlotsDisponibles(reprogHora, slotsReprogramacion)}
                      onChange={(e) => setReprogHora(e.target.value)}
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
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
                      className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#111111]"
                    />
                  )}
                </label>
              </div>

              <label className="block">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#52525B] mb-1">
                  Nota operativa
                </span>
                <input
                  type="text"
                  maxLength={400}
                  value={reprogNotas}
                  onChange={(e) => setReprogNotas(e.target.value)}
                  placeholder="Opcional…"
                  className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm text-[#111111]"
                />
              </label>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={guardandoReprog}
                  className="flex-1 min-h-[46px] py-2.5 px-4 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 border-none"
                >
                  {guardandoReprog ? 'Guardando cambio…' : 'Confirmar reprogramación'}
                </button>
                <button
                  type="button"
                  disabled={guardandoReprog}
                  onClick={() => setCitaReprogramando(null)}
                  className="min-h-[46px] py-2.5 px-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs font-bold text-[#52525B] cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#111111]/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-xl border border-[#E4E4E7] p-6 sm:p-7 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 font-display text-2xl font-semibold text-[#111111]">
                Horarios por especialista
              </h2>
              <button
                type="button"
                onClick={() => setModalHorarios(false)}
                className="w-9 h-9 rounded-full bg-[#FAFAFA] border border-[#E4E4E7] text-[#52525B] flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <select
              value={horarioSpecId}
              onChange={(e) => setHorarioSpecId(e.target.value)}
              className="w-full bg-[#FAFAFA] border border-[#E4E4E7] rounded-xl px-3.5 py-2.5 text-sm font-bold text-[#111111]"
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
                    className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] flex flex-wrap items-center justify-between gap-2"
                  >
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#111111] cursor-pointer min-w-[105px]">
                      <input
                        type="checkbox"
                        checked={regla.active}
                        disabled={guardandoHorarioDia === dow}
                        onChange={(e) => actualizarReglaDia(dow, { active: e.target.checked })}
                      />
                      <span>{DIAS_SEMANA_LARGOS[dow]}</span>
                    </label>

                    {regla.active ? (
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums">
                        <input
                          type="time"
                          value={regla.startTime}
                          onChange={(e) =>
                            actualizarReglaDia(dow, { startTime: e.target.value })
                          }
                          className="bg-white border border-[#E4E4E7] rounded-xl px-2 py-1 text-xs text-[#111111]"
                        />
                        <span>–</span>
                        <input
                          type="time"
                          value={regla.endTime}
                          onChange={(e) => actualizarReglaDia(dow, { endTime: e.target.value })}
                          className="bg-white border border-[#E4E4E7] rounded-xl px-2 py-1 text-xs text-[#111111]"
                        />
                      </div>
                    ) : (
                      <span className="text-xs text-[#71717A]">Día libre</span>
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

function TarjetaCitaAgenda({
  cita,
  specialistName,
  serviceName,
  salonName,
  workspaceShortLabel,
  onAbrirEnSilla,
  onCambiarEstado,
  onReprogramar,
}: {
  cita: AppointmentRecord;
  specialistName: string;
  serviceName: string;
  salonName: string;
  workspaceShortLabel: string;
  onAbrirEnSilla: () => void;
  onCambiarEstado: (st: AppointmentStatus) => void;
  onReprogramar: () => void;
}) {
  const badge = STATUS_BADGE[cita.status];
  const horaInicio = formatearHoraBogotaHm(cita.startsAt);
  const horaFin = formatearHoraBogotaHm(cita.endsAt);
  const chatUrl = enlaceWhatsApp(
    cita.customerPhone,
    `Hola ${cita.customerName}, te confirmamos tu cita de *${serviceName}* en *${salonName}* a las ${horaInicio}.`
  );
  const activaParaSilla = cita.status !== 'cancelled' && cita.status !== 'no_show';
  const puedeMarcarNoShow = cita.status === 'pending' || cita.status === 'confirmed';
  const puedeReprogramar = cita.status !== 'completed' && cita.status !== 'cancelled';

  return (
    <article className="bg-white rounded-xl border border-[#E4E4E7] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="space-y-2 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] font-mono text-xs font-bold text-[#111111] tabular-nums">
            <Clock size={13} />
            {horaInicio} – {horaFin}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.classes}`}>
            {badge.label}
          </span>
          <span className="px-2.5 py-0.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[11px] font-semibold text-[#52525B]">
            {cita.source === 'web_vitrina' ? 'Página pública' : 'Estudio'}
          </span>
        </div>

        <div>
          <h3 className="m-0 font-sans text-base sm:text-lg font-bold text-[#111111]">
            {cita.customerName}{' '}
            <span className="font-mono text-xs font-normal text-[#52525B] tabular-nums">
              · {cita.customerPhone}
            </span>
          </h3>
          <p className="m-0 mt-0.5 text-xs text-[#52525B]">
            <strong className="text-[#111111]">{serviceName}</strong> · Especialista:{' '}
            <span className="font-semibold text-[#111111]">{specialistName}</span>
          </p>
          {cita.notes && (
            <p className="m-0 mt-1 text-xs text-[#71717A] italic">“{cita.notes}”</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {activaParaSilla && (
          <button
            type="button"
            onClick={onAbrirEnSilla}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#111111] hover:bg-[#27272A] text-white font-sans text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer border-none"
          >
            <Sparkles size={14} />
            <span>Abrir en {workspaceShortLabel}</span>
            <ArrowRight size={13} />
          </button>
        )}

        {cita.status === 'pending' && (
          <button
            type="button"
            onClick={() => onCambiarEstado('confirmed')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F0FDF4] hover:opacity-95 border border-[#15803D]/30 text-[#15803D] font-sans text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Check size={14} />
            <span>Confirmar</span>
          </button>
        )}

        {(cita.status === 'confirmed' || cita.status === 'in_chair') && (
          <button
            type="button"
            onClick={() => onCambiarEstado('completed')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#F0FDF4] border border-[#15803D]/30 text-[#15803D] font-sans text-xs font-bold cursor-pointer"
          >
            Completada
          </button>
        )}

        {puedeReprogramar && (
          <button
            type="button"
            onClick={onReprogramar}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] font-sans text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarClock size={14} />
            <span>Reprogramar</span>
          </button>
        )}

        {puedeMarcarNoShow && (
          <button
            type="button"
            onClick={() => onCambiarEstado('no_show')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FFFBEB] hover:opacity-95 border border-[#B45309]/30 text-[#B45309] font-sans text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <UserX size={14} />
            <span>No asistió</span>
          </button>
        )}

        {chatUrl && (
          <a
            href={chatUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Escribir por WhatsApp"
            className="w-10 h-10 rounded-xl bg-[#FAFAFA] hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#111111] flex items-center justify-center no-underline"
          >
            <MessageCircle size={15} />
          </a>
        )}

        {activaParaSilla && cita.status !== 'completed' && (
          <button
            type="button"
            onClick={() => onCambiarEstado('cancelled')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#FEF2F2] border border-[#E4E4E7] text-[#52525B] hover:text-[#DC2626] font-sans text-xs font-bold cursor-pointer"
          >
            Cancelar
          </button>
        )}
      </div>
    </article>
  );
}
