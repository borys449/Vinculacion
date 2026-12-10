'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { isAxiosError } from 'axios';
import { useAuth } from '@/context/AuthContext';
import { useForm, useWatch, SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Table from '@/components/ui/Table';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Input, { Select, TextArea } from '@/components/ui/Input';
import { ganadoSchema, GanadoSchemaInput, GanadoSchemaType } from '@/schemas/ganadoSchema';
import {
  ganadoService,
  Ganado,
  GanadoFormData,
  CrearGanadoFormData,
  ProduccionLecheraStats,
  RegistroLechero,
  ResumenControlLechero,
} from '@/services/ganado.service';
import { fincaService, Lote } from '@/services/finca.service';
import {
  PROPOSITOS_BOVINO,
  RAZAS_POR_PROPOSITO,
  TODAS_LAS_RAZAS_BOVINAS,
  validarPesoEdadBovino,
  PropositoBovino,
} from '@/constants/bovinos';
import {
  PROPOSITOS_PORCINO,
  RAZAS_POR_PROPOSITO_PORCINO,
  TODAS_LAS_RAZAS_PORCINAS,
  validarPesoEdadPorcino,
  PropositoPorcino,
} from '@/constants/porcinos';
import {
  PROPOSITOS_CAPRINO,
  RAZAS_POR_PROPOSITO_CAPRINO,
  validarPesoEdadCaprino,
  PropositoCaprino,
} from '@/constants/caprinos';
import {
  PROPOSITOS_OVINO,
  RAZAS_POR_PROPOSITO_OVINO,
  validarPesoEdadOvino,
  PropositoOvino,
} from '@/constants/ovinos';
import {
  ESPECIES_AVICOLAS,
  PROPOSITOS_POR_ESPECIE,
  RAZAS_POR_ESPECIE_Y_PROPOSITO,
  validarPesoEdadAvicola,
  EspecieAvicola,
  PropositoAvicola,
} from '@/constants/avicolas';
import {
  FiPlus,
  FiEdit,
  FiTrash2,
  FiSearch,
  FiFilter,
  FiAlertTriangle,
  FiDroplet,
  FiCalendar,
  FiCheckCircle,
  FiInfo,
  FiEye,
} from 'react-icons/fi';
import { GiCow, GiMilkCarton } from 'react-icons/gi';
import { format, isValid } from 'date-fns';
import toast from 'react-hot-toast';

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message || error.message;
  }
  return error instanceof Error ? error.message : 'Error desconocido';
}

function esTipoAvicola(tipo: Ganado['tipo']): boolean {
  return tipo === 'avicola' || tipo === 'oviparo';
}

export default function GanadoPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // Redirección de seguridad según rol y área
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push('/login');
        return;
      }

      const isAdmin = user.tipo === 'administrador';
      const isGanaderia = user.area === 'ganaderia';

      if (!isAdmin && !isGanaderia) {
        router.push('/dashboard');
      }
    }
  }, [user, authLoading, router]);

  // Pestañas principales
  const [activeTab, setActiveTab] = useState<'inventario' | 'leche'>('inventario');

  // Estados de datos
  const [ganado, setGanado] = useState<Ganado[]>([]);
  const [lotesGanaderos, setLotesGanaderos] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnimal, setEditingAnimal] = useState<Ganado | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [animalDetail, setAnimalDetail] = useState<Ganado | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailPhotoUrl, setDetailPhotoUrl] = useState<string | null>(null);
  const [editingPhotoUrl, setEditingPhotoUrl] = useState<string | null>(null);
  const [detailPhotoLoading, setDetailPhotoLoading] = useState(false);
  const photoPreviewUrl = useMemo(
    () => (selectedPhoto ? URL.createObjectURL(selectedPhoto) : null),
    [selectedPhoto]
  );

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  useEffect(() => {
    if (!modalOpen || !editingAnimal?.foto) {
      return;
    }

    let active = true;
    let objectUrl: string | null = null;
    ganadoService.getPhoto(editingAnimal.id)
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setEditingPhotoUrl(objectUrl);
        }
      })
      .catch((error: unknown) => {
        console.error('Error loading animal photo for editing:', error);
        if (active) setEditingPhotoUrl(null);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [modalOpen, editingAnimal?.id, editingAnimal?.foto]);

  useEffect(() => {
    if (!detailModalOpen || !animalDetail?.foto) {
      return;
    }

    let active = true;
    let objectUrl: string | null = null;
    ganadoService.getPhoto(animalDetail.id)
      .then((blob) => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setDetailPhotoUrl(objectUrl);
        }
      })
      .catch((error: unknown) => {
        console.error('Error loading animal photo:', error);
        if (active) setDetailPhotoUrl(null);
      })
      .finally(() => {
        if (active) setDetailPhotoLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [detailModalOpen, animalDetail?.id, animalDetail?.foto]);

  // Estados para búsqueda y filtrado de inventario
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [propositoFilter, setPropositoFilter] = useState('todos');
  const [loteFilter, setLoteFilter] = useState('todos');

  // Estados para Control Lechero
  const [resumenLechero, setResumenLechero] = useState<ResumenControlLechero | null>(null);
  const [selectedBovinoId, setSelectedBovinoId] = useState<number | null>(null);
  const [perfilLecheroVacaRaw, setPerfilLecheroVacaRaw] = useState<ProduccionLecheraStats | null>(null);
  const [ordenioModalOpen, setOrdenioModalOpen] = useState(false);
  const [ordenioBovinoId, setOrdenioBovinoId] = useState<number | ''>('');
  const [ordenioCantidad, setOrdenioCantidad] = useState<string>('');
  const [ordenioFecha, setOrdenioFecha] = useState<string>(new Date().toISOString().split('T')[0]);
  const [ordenioSesion, setOrdenioSesion] = useState<'mañana' | 'tarde' | 'completa'>('completa');
  const [ordenioObservaciones, setOrdenioObservaciones] = useState<string>('');
  const [guardandoOrdenio, setGuardandoOrdenio] = useState(false);

  // Formulario de Ganado
  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors },
  } = useForm<GanadoSchemaInput, unknown, GanadoSchemaType>({
    resolver: zodResolver(ganadoSchema),
    defaultValues: {
      identificacion: '',
      cantidad: 1,
      tipo: 'bovino',
      especie: '',
      raza: '',
      proposito: 'leche',
      produccionEstimadaDiaria: 0,
      fechaNacimiento: '',
      sexo: '',
      estadoSalud: 'sano',
      estado: 'activo',
      pesoInicial: 0,
      pesoActual: 0,
      observaciones: '',
      activo: true,
      loteId: undefined,
    },
  });

  // Watchers para lógica reactiva del formulario
  const watchTipo = useWatch({ control, name: 'tipo' });
  const watchEspecie = useWatch({ control, name: 'especie' });
  const watchProposito = useWatch({ control, name: 'proposito' });
  const watchRaza = useWatch({ control, name: 'raza' });
  const watchFechaNacimiento = useWatch({ control, name: 'fechaNacimiento' });
  const watchSexo = useWatch({ control, name: 'sexo' });
  const watchCantidad = useWatch({ control, name: 'cantidad' });
  const watchPesoActual = useWatch({ control, name: 'pesoActual' });
  const watchPesoInicial = useWatch({ control, name: 'pesoInicial' });
  const sexoConocido = watchSexo === 'macho' || watchSexo === 'hembra';
  const sexoParaValidar = watchSexo === 'macho' ? 'macho' : 'hembra';
  const cantidadVisible = typeof watchCantidad === 'number' ? watchCantidad : 0;

  // Opciones de raza dinámicas filtradas por propósito
  const opcionesRaza = useMemo(() => {
    if (watchTipo === 'bovino') {
      if (watchProposito && RAZAS_POR_PROPOSITO[watchProposito as PropositoBovino]) {
        return RAZAS_POR_PROPOSITO[watchProposito as PropositoBovino];
      }
      return TODAS_LAS_RAZAS_BOVINAS;
    }
    if (watchTipo === 'porcino') {
      if (watchProposito && RAZAS_POR_PROPOSITO_PORCINO[watchProposito as PropositoPorcino]) {
        return RAZAS_POR_PROPOSITO_PORCINO[watchProposito as PropositoPorcino];
      }
      return TODAS_LAS_RAZAS_PORCINAS;
    }
    if (watchTipo === 'caprino') {
      if (watchProposito && RAZAS_POR_PROPOSITO_CAPRINO[watchProposito as PropositoCaprino]) {
        const razas = RAZAS_POR_PROPOSITO_CAPRINO[watchProposito as PropositoCaprino];
        const razaCaprinaExistente = editingAnimal?.tipo === 'caprino'
          && editingAnimal.raza === watchRaza
          && watchRaza
          && !razas.includes(watchRaza)
          ? [watchRaza]
          : [];
        return [...razas, ...razaCaprinaExistente];
      }
      return [];
    }
    if (watchTipo === 'ovino') {
      if (watchProposito && RAZAS_POR_PROPOSITO_OVINO[watchProposito as PropositoOvino]) {
        const razas = RAZAS_POR_PROPOSITO_OVINO[watchProposito as PropositoOvino];
        const razaOvinaExistente = editingAnimal?.tipo === 'ovino'
          && editingAnimal.raza === watchRaza
          && watchRaza
          && !razas.includes(watchRaza)
          ? [watchRaza]
          : [];
        return [...razas, ...razaOvinaExistente];
      }
      return [];
    }
    if (esTipoAvicola(watchTipo) && watchEspecie && watchProposito) {
      const razas = RAZAS_POR_ESPECIE_Y_PROPOSITO[watchEspecie as EspecieAvicola][
        watchProposito as PropositoAvicola
      ] || [];
      const razaAvicolaExistente = editingAnimal
        && esTipoAvicola(editingAnimal.tipo)
        && editingAnimal.raza === watchRaza
        && watchRaza
        && !razas.includes(watchRaza)
        ? [watchRaza]
        : [];
      return [...razas, ...razaAvicolaExistente];
    }
    return [];
  }, [watchTipo, watchEspecie, watchProposito, watchRaza, editingAnimal]);

  // Validación biológica en tiempo real (Edad vs. Peso)
  const evaluacionBiologicaForm = useMemo(() => {
    if (!watchFechaNacimiento) {
      return { edadMeses: null, etapa: '', alertas: [] };
    }
    let pesoAValidar: number | null = null;
    if (typeof watchPesoActual === 'number' && watchPesoActual > 0) {
      pesoAValidar = watchPesoActual;
    } else if (typeof watchPesoInicial === 'number' && watchPesoInicial > 0) {
      pesoAValidar = watchPesoInicial;
    }

    if (watchTipo === 'bovino') {
      const res = validarPesoEdadBovino(watchFechaNacimiento, pesoAValidar);
      return { edadMeses: res.edadMeses, etapa: 'Bovino', alertas: res.alertas };
    }

    if (watchTipo === 'porcino') {
      const res = validarPesoEdadPorcino(watchFechaNacimiento, pesoAValidar);
      return { edadMeses: res.edadMeses, etapa: res.etapa, alertas: res.alertas };
    }

    if (watchTipo === 'caprino') {
      const res = validarPesoEdadCaprino({
        fechaNacimiento: watchFechaNacimiento,
        sexo: sexoParaValidar,
        peso: pesoAValidar,
        proposito: watchProposito as PropositoCaprino,
      });
      return { edadMeses: res.edadMeses, etapa: res.etapa, alertas: sexoConocido ? res.alertas : [] };
    }

    if (watchTipo === 'ovino') {
      const res = validarPesoEdadOvino({
        fechaNacimiento: watchFechaNacimiento,
        sexo: sexoParaValidar,
        peso: pesoAValidar,
        proposito: watchProposito as PropositoOvino,
        raza: watchRaza,
      });
      return { edadMeses: res.edadMeses, etapa: res.etapa, alertas: sexoConocido ? res.alertas : [] };
    }

    if (esTipoAvicola(watchTipo) && watchEspecie) {
      const res = validarPesoEdadAvicola({
        especie: watchEspecie as EspecieAvicola,
        fechaNacimiento: watchFechaNacimiento,
        sexo: sexoParaValidar,
        peso: pesoAValidar,
        proposito: watchProposito as PropositoAvicola,
        raza: watchRaza,
      });
      return {
        edadMeses: res.edadMeses,
        etapa: res.etapa,
        postura: sexoConocido ? res.postura : undefined,
        alertas: sexoConocido ? res.alertas : [],
      };
    }

    return { edadMeses: null, etapa: '', alertas: [] };
  }, [watchTipo, watchEspecie, watchProposito, watchRaza, sexoConocido, sexoParaValidar, watchFechaNacimiento, watchPesoActual, watchPesoInicial]);

  // Cargar inventario de ganado
  const fetchGanado = async () => {
    try {
      const response = await ganadoService.getAll();
      if (response.success) {
        setGanado(response.data);
      }
    } catch (error) {
      console.error('Error fetching ganado:', error);
      toast.error('Error al cargar inventario de ganado');
    } finally {
      setLoading(false);
    }
  };

  // Cargar resumen de control lechero
  const fetchControlLechero = async () => {
    try {
      const response = await ganadoService.getResumenControlLechero();
      if (response.success) {
        setResumenLechero(response.data);
      }
    } catch (error) {
      console.error('Error fetching resumen lechero:', error);
    }
  };

  // Cargar perfil lechero de la vaca seleccionada
  const fetchPerfilVaca = async (id: number) => {
    try {
      const response = await ganadoService.getControlLechero(id);
      if (response.success) {
        setPerfilLecheroVacaRaw(response.data);
      }
    } catch (error) {
      console.error('Error fetching perfil vaca:', error);
    }
  };

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'ganaderia')) {
      fincaService.getLotes().then((res) => {
        if (res.success) {
          setLotesGanaderos(res.data.filter((l: any) => l.tipo === 'ganaderia'));
        }
      }).catch(console.error);
      // These effects fetch remote data; their state updates occur after the requests resolve.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void fetchGanado();
      void fetchControlLechero();
    }
  }, [authLoading, user]);

  useEffect(() => {
    // The profile state is updated asynchronously when the API request completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (selectedBovinoId) void fetchPerfilVaca(selectedBovinoId);
  }, [selectedBovinoId]);

  // Lista de solo bovinos para el control lechero
  const bovinosList = useMemo(() => {
    return ganado.filter((g) => g.tipo === 'bovino');
  }, [ganado]);

  const perfilLecheroVaca =
    perfilLecheroVacaRaw?.ganadoId === selectedBovinoId ? perfilLecheroVacaRaw : null;

  const abrirPestanaLechera = () => {
    setActiveTab('leche');
    if (!selectedBovinoId && bovinosList.length > 0) {
      setSelectedBovinoId(bovinosList[0].id);
    }
  };

  // Filtrado de inventario
  const filteredGanado = ganado.filter((animal) => {
    const matchesSearch =
      (animal.identificacion?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
      (animal.raza?.toLowerCase() || '').includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'todos' || animal.estado === statusFilter;
    const matchesProposito =
      propositoFilter === 'todos' || animal.proposito === propositoFilter;
    const animalLoteId = animal.loteId ?? animal.lote?.id;
    const matchesLote = loteFilter === 'todos' || String(animalLoteId) === loteFilter;

    return matchesSearch && matchesStatus && matchesProposito && matchesLote;
  });

  const onSubmit: SubmitHandler<GanadoSchemaType> = async (data) => {
    try {
      const {
        cantidad,
        ...datosFormulario
      } = data;
      const payload: GanadoFormData = {
        ...datosFormulario,
        identificacion: data.identificacion.trim(),
        raza: data.raza?.trim() || '',
        observaciones: data.observaciones?.trim() || '',
        sexo: data.sexo || null,
        pesoInicial: editingAnimal ? data.pesoInicial || null : null,
        pesoActual: editingAnimal ? data.pesoActual || null : null,
        tipo: esTipoAvicola(data.tipo) ? 'avicola' : data.tipo,
        especie: esTipoAvicola(data.tipo) ? data.especie || null : null,
        proposito: (data.tipo === 'bovino' || data.tipo === 'porcino' || data.tipo === 'caprino' || data.tipo === 'ovino' || esTipoAvicola(data.tipo))
          ? data.proposito || null
          : null,
        produccionEstimadaDiaria:
          data.tipo === 'bovino' ? Number(data.produccionEstimadaDiaria || 0) : 0,
      };

      if (editingAnimal) {
        const res = await ganadoService.update(editingAnimal.id, payload, selectedPhoto);
        toast.success('Animal actualizado exitosamente');
        if (res.advertenciasBiologicas?.length) {
          toast(res.advertenciasBiologicas[0], { icon: '⚠️', duration: 5000 });
        }
      } else {
        const datosLote: CrearGanadoFormData = {
          ...payload,
          cantidad,
          sexo: null,
          pesoInicial: null,
          pesoActual: null,
          estado: 'activo',
          activo: true,
        };
        const fotoIndividual = cantidad === 1 ? selectedPhoto : null;
        const res = await ganadoService.create(datosLote, fotoIndividual);
        toast.success(cantidad === 1 ? 'Animal registrado exitosamente' : `${cantidad} animales registrados exitosamente`);
        if (res.advertenciasBiologicas?.length) {
          toast(res.advertenciasBiologicas[0], { icon: '⚠️', duration: 5000 });
        }
      }
      await fetchGanado();
      await fetchControlLechero();
      if (selectedBovinoId) {
        await fetchPerfilVaca(selectedBovinoId);
      }
      handleCloseModal();
    } catch (error: unknown) {
      console.error('Error saving ganado:', error);
      toast.error(`Error al guardar: ${getErrorMessage(error)}`);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Está seguro de eliminar este animal?')) {
      try {
        await ganadoService.delete(id);
        toast.success('Animal eliminado');
        void fetchGanado();
        void fetchControlLechero();
      } catch (error: unknown) {
        console.error('Error deleting ganado:', error);
        toast.error(`Error al eliminar: ${getErrorMessage(error)}`);
      }
    }
  };

  const handleEdit = (animal: Ganado) => {
    setEditingAnimal(animal);
    setSelectedPhoto(null);
    setEditingPhotoUrl(null);
    let proposito: GanadoSchemaType['proposito'] = animal.proposito || '';
    if (!proposito && animal.tipo === 'bovino') {
      proposito = 'leche';
    } else if (!proposito && animal.tipo === 'porcino') {
      proposito = 'carne';
    } else if (!proposito && animal.tipo === 'caprino') {
      proposito = PROPOSITOS_CAPRINO.find(({ value }) =>
        RAZAS_POR_PROPOSITO_CAPRINO[value].includes(animal.raza || '')
      )?.value || 'reproduccion';
    } else if (!proposito && animal.tipo === 'ovino') {
      proposito = PROPOSITOS_OVINO.find(({ value }) =>
        RAZAS_POR_PROPOSITO_OVINO[value].includes(animal.raza || '')
      )?.value || 'reproduccion';
    }
    reset({
      identificacion: animal.identificacion,
      cantidad: 1,
      tipo: esTipoAvicola(animal.tipo) ? 'avicola' : animal.tipo,
      especie: animal.especie || '',
      raza: animal.raza || '',
      proposito,
      produccionEstimadaDiaria: animal.produccionEstimadaDiaria || 0,
      fechaNacimiento: animal.fechaNacimiento ? animal.fechaNacimiento.split('T')[0] : '',
      sexo: animal.sexo || '',
      pesoInicial: animal.pesoInicial || 0,
      pesoActual: animal.pesoActual || 0,
      estadoSalud: animal.estadoSalud,
      estado: animal.estado,
      observaciones: animal.observaciones || '',
      activo: animal.activo,
      loteId: (animal as any).loteId || undefined,
    });
    setModalOpen(true);
  };

  const handleOpenNewModal = () => {
    setEditingAnimal(null);
    setSelectedPhoto(null);
    setEditingPhotoUrl(null);
    reset({
      identificacion: `GAN-${Math.floor(100000 + Math.random() * 900000)}`,
      cantidad: 1,
      tipo: 'bovino',
      especie: '',
      raza: 'Holstein Friesian',
      proposito: 'leche',
      produccionEstimadaDiaria: 0,
      fechaNacimiento: '',
      sexo: '',
      estadoSalud: 'sano',
      estado: 'activo',
      pesoInicial: 0,
      pesoActual: 0,
      observaciones: '',
      activo: true,
      loteId: undefined,
    });
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingAnimal(null);
    setSelectedPhoto(null);
    setEditingPhotoUrl(null);
  };

  const handleViewDetails = async (animal: Ganado) => {
    try {
      const response = await ganadoService.getById(animal.id);
      setAnimalDetail(response.data);
      setDetailPhotoUrl(null);
      setDetailPhotoLoading(Boolean(response.data.foto));
      setDetailModalOpen(true);
    } catch (error: unknown) {
      console.error('Error loading animal details:', error);
      toast.error(`No se pudo cargar el detalle: ${getErrorMessage(error)}`);
    }
  };

  const handleCloseDetails = () => {
    setDetailModalOpen(false);
    setDetailPhotoUrl(null);
    setDetailPhotoLoading(false);
  };

  // Guardar Ordeño Diario
  const handleGuardarOrdenio = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ordenioBovinoId) {
      toast.error('Seleccione un bovino para registrar el ordeño');
      return;
    }
    const litrosNum = Number.parseFloat(ordenioCantidad);
    if (Number.isNaN(litrosNum) || litrosNum <= 0) {
      toast.error('Ingrese una cantidad válida de litros mayor a cero');
      return;
    }

    setGuardandoOrdenio(true);
    try {
      await ganadoService.registrarOrdenio(Number(ordenioBovinoId), {
        cantidad: litrosNum,
        fecha: ordenioFecha,
        sesion: ordenioSesion,
        observaciones: ordenioObservaciones,
      });

      toast.success(`Ordeño de ${litrosNum} L registrado con éxito`);
      setOrdenioModalOpen(false);
      setOrdenioCantidad('');
      setOrdenioObservaciones('');

      // Refrescar datos
      await fetchControlLechero();
      if (selectedBovinoId) {
        await fetchPerfilVaca(selectedBovinoId);
      }
    } catch (error: unknown) {
      console.error('Error registrando ordeño:', error);
      toast.error(`Error al registrar ordeño: ${getErrorMessage(error)}`);
    } finally {
      setGuardandoOrdenio(false);
    }
  };

  const abrirModalOrdenio = (bovinoId?: number) => {
    if (bovinoId) {
      setOrdenioBovinoId(bovinoId);
    } else if (selectedBovinoId) {
      setOrdenioBovinoId(selectedBovinoId);
    } else if (bovinosList.length > 0) {
      setOrdenioBovinoId(bovinosList[0].id);
    }
    setOrdenioFecha(new Date().toISOString().split('T')[0]);
    setOrdenioCantidad('');
    setOrdenioObservaciones('');
    setOrdenioModalOpen(true);
  };

  const irAControlLecheroVaca = (bovinoId: number) => {
    setSelectedBovinoId(bovinoId);
    setActiveTab('leche');
  };

  // Mapeo estético de badges
  const estadoColors: Record<string, string> = {
    activo: 'bg-green-100 text-green-800',
    inactivo: 'bg-gray-100 text-gray-800',
    vendido: 'bg-blue-100 text-blue-800',
    gestacion: 'bg-purple-100 text-purple-800',
    fallecido: 'bg-red-100 text-red-800',
  };

  const propositoBadges: Record<string, { label: string; class: string }> = {
    leche: { label: 'Leche', class: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
    huevos: { label: 'Huevos', class: 'bg-yellow-100 text-yellow-800 border-yellow-200' },
    carne: { label: 'Carne', class: 'bg-amber-100 text-amber-800 border-amber-200' },
    lana: { label: 'Lana', class: 'bg-orange-100 text-orange-800 border-orange-200' },
    doble_proposito: {
      label: 'Doble Propósito',
      class: 'bg-purple-100 text-purple-800 border-purple-200',
    },
    reproduccion: {
      label: 'Reproducción',
      class: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
  };

  const columns = [
    { key: 'identificacion', label: 'Identificación' },
    {
      key: 'tipo',
      label: 'Tipo de animal',
      render: (value: string, row: Ganado) => {
        if (esTipoAvicola(value as Ganado['tipo'])) return 'Avícola';
        const tipos: Record<Ganado['tipo'], string> = {
          bovino: 'Bovino',
          porcino: 'Porcino',
          ovino: 'Ovino',
          caprino: 'Caprino',
          avicola: 'Avícola',
          oviparo: 'Avícola',
          otro: 'Otro',
        };
        return tipos[value as Ganado['tipo']] || row.tipo;
      },
    },
    {
      key: 'especie',
      label: 'Especie',
      render: (value?: string) =>
        ESPECIES_AVICOLAS.find((especie) => especie.value === value)?.label || '-',
    },
    {
      key: 'proposito',
      label: 'Propósito',
      render: (value: string, row: Ganado) => {
        if (
          (!esTipoAvicola(row.tipo) &&
            row.tipo !== 'bovino' &&
            row.tipo !== 'porcino' &&
            row.tipo !== 'caprino' &&
            row.tipo !== 'ovino') ||
          !value
        ) return <span className="text-gray-400 text-xs">-</span>;
        const config = propositoBadges[value] || { label: value, class: 'bg-gray-100 text-gray-800' };
        return (
          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${config.class}`}>
            {config.label}
          </span>
        );
      },
    },
    { key: 'raza', label: 'Raza' },
    {
      key: 'loteId',
      label: 'Lote',
      render: (value: number | null | undefined, row: Ganado) =>
        row.lote?.nombre ||
        lotesGanaderos.find((lote) => lote.id === (value ?? row.loteId))?.nombre ||
        'Sin lote',
    },
    {
      key: 'sexo',
      label: 'Sexo',
      render: (value: Ganado['sexo']) =>
        value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Sin especificar',
    },
    {
      key: 'pesoActual',
      label: 'Peso (kg)',
      render: (value?: number) => (value ? `${value} kg` : 'N/A'),
    },
    {
      key: 'estadoSalud',
      label: 'Salud',
      render: (value: string) => {
        let badgeStyles = 'bg-gray-100 text-gray-800';
        if (value === 'sano') badgeStyles = 'bg-green-100 text-green-800';
        if (value === 'en_recuperacion') badgeStyles = 'bg-yellow-100 text-yellow-800';
        if (value === 'enfermo') badgeStyles = 'bg-red-100 text-red-800';

        const labels: Record<string, string> = {
          sano: 'Sano',
          en_recuperacion: 'En recuperación',
          enfermo: 'Enfermo',
        };

        return (
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${badgeStyles}`}>
            {labels[value] || value}
          </span>
        );
      },
    },
    {
      key: 'estado',
      label: 'Estado',
      render: (value: string) => (
        <span
          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
            estadoColors[value] || 'bg-gray-100 text-gray-800'
          }`}
        >
          {value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Activo'}
        </span>
      ),
    },
    {
      key: 'fechaNacimiento',
      label: 'Nacimiento',
      render: (value: string) => {
        if (!value) return 'N/A';
        const fechaSegura = new Date(value.replace(/-/g, '/'));
        return isValid(fechaSegura) ? format(fechaSegura, 'dd/MM/yyyy') : value;
      },
    },
    {
      key: 'acciones',
      label: 'Acciones',
      render: (_value: unknown, row: Ganado) => (
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleViewDetails(row)}
            className="p-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors"
            title="Ver detalle"
            aria-label={`Ver detalle de ${row.identificacion}`}
          >
            <FiEye className="h-4 w-4" />
          </button>
          {row.tipo === 'bovino' && (
            <button
              onClick={() => irAControlLecheroVaca(row.id)}
              className="p-1.5 text-cyan-700 bg-cyan-50 hover:bg-cyan-100 rounded-md transition-colors"
              title="Ver Control Lechero"
            >
              <FiDroplet className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={() => handleEdit(row)}
            className="p-1.5 text-blue-600 hover:text-blue-800 rounded-md hover:bg-blue-50 transition-colors"
            title="Editar Animal"
          >
            <FiEdit className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleDelete(row.id)}
            className="p-1.5 text-red-600 hover:text-red-800 rounded-md hover:bg-red-50 transition-colors"
            title="Eliminar Animal"
          >
            <FiTrash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  let detailPhotoContent;
  if (detailPhotoLoading) {
    detailPhotoContent = (
      <div className="flex h-40 items-center justify-center rounded-xl bg-gray-50 text-gray-500">
        Cargando foto...
      </div>
    );
  } else if (detailPhotoUrl && animalDetail) {
    detailPhotoContent = (
      <Image
        unoptimized
        width={800}
        height={512}
        src={detailPhotoUrl}
        alt={`Foto de ${animalDetail.identificacion}`}
        className="h-64 w-full rounded-xl bg-gray-50 object-contain"
      />
    );
  } else if (animalDetail?.foto) {
    detailPhotoContent = (
      <div className="flex h-40 items-center justify-center rounded-xl bg-gray-50 text-gray-500">
        No se pudo cargar la foto del animal.
      </div>
    );
  } else {
    detailPhotoContent = (
      <div className="flex h-40 items-center justify-center rounded-xl bg-gray-50 text-gray-500">
        Este animal todavía no tiene foto.
      </div>
    );
  }

  // Pantalla de carga mientras valida permisos
  if (authLoading || (!user || (user.tipo !== 'administrador' && user.area !== 'ganaderia'))) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          {/* Barra de Pestañas Superior */}
          <div className="flex flex-wrap items-center justify-between border-b border-gray-200 gap-4 pb-2">
            <div className="flex space-x-2">
              <button
                onClick={() => setActiveTab('inventario')}
                className={`flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all ${
                  activeTab === 'inventario'
                    ? 'bg-green-600 text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <GiCow className="mr-2 h-5 w-5" />
                Inventario de Ganado ({ganado.length})
              </button>

              <button
                onClick={abrirPestanaLechera}
                className={`flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all ${
                  activeTab === 'leche'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <GiMilkCarton className="mr-2 h-5 w-5" />
                Control Lechero (Bovinos)
              </button>
            </div>

            <div className="flex items-center space-x-3">
              {activeTab === 'leche' && (
                <Button
                  onClick={() => abrirModalOrdenio()}
                  variant="primary"
                  className="!bg-cyan-600 hover:!bg-cyan-700"
                  icon={<FiPlus />}
                >
                  + Registrar Ordeño Diario
                </Button>
              )}
              {activeTab === 'inventario' && (
                <Button onClick={handleOpenNewModal} icon={<FiPlus />}>
                  Nuevo Animal
                </Button>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* PESTAÑA 1: INVENTARIO DE GANADO */}
          {/* ========================================================================= */}
          {activeTab === 'inventario' && (
            <Card
              title="Gestión de Ganado"
              subtitle="Administra bovinos, porcinos y demás especies de la finca"
            >
              {/* Barra de búsqueda y filtros */}
              <div className="flex flex-col md:flex-row gap-4 mb-6 items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-100">
                <div className="relative w-full md:w-72">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                    <FiSearch />
                  </span>
                  <input
                    type="text"
                    placeholder="Buscar por ID o Raza..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
                  <span className="text-gray-600 text-sm flex items-center gap-1 font-medium">
                    <FiFilter /> Filtros:
                  </span>
                  <select
                    value={loteFilter}
                    onChange={(e) => setLoteFilter(e.target.value)}
                    className="bg-white border border-gray-300 rounded-lg text-sm text-gray-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer"
                    aria-label="Filtrar por lote ganadero"
                  >
                    <option value="todos">Todos los lotes</option>
                    {lotesGanaderos.map((lote) => (
                      <option key={lote.id} value={String(lote.id)}>
                        {lote.nombre}
                      </option>
                    ))}
                  </select>
                  <select
                    value={propositoFilter}
                    onChange={(e) => setPropositoFilter(e.target.value)}
                    className="bg-white border border-gray-300 rounded-lg text-sm text-gray-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer"
                  >
                    <option value="todos">Todos los Propósitos</option>
                    <option value="leche">Leche</option>
                    <option value="huevos">Huevos (Avícolas)</option>
                    <option value="carne">Carne</option>
                    <option value="lana">Lana</option>
                    <option value="doble_proposito">Doble Propósito</option>
                    <option value="reproduccion">Reproducción</option>
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-white border border-gray-300 rounded-lg text-sm text-gray-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500 cursor-pointer"
                  >
                    <option value="todos">Todos los Estados</option>
                    <option value="activo">Activo</option>
                    <option value="inactivo">Inactivo</option>
                    <option value="vendido">Vendido</option>
                    <option value="gestacion">Gestación</option>
                    <option value="fallecido">Fallecido</option>
                  </select>
                </div>
              </div>

              {loading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-600"></div>
                </div>
              ) : (
                <Table columns={columns} data={filteredGanado} />
              )}
            </Card>
          )}

          {/* ========================================================================= */}
          {/* PESTAÑA 2: CONTROL LECHERO (BOVINOS) */}
          {/* ========================================================================= */}
          {activeTab === 'leche' && (
            <div className="space-y-6">
              {/* Tarjetas informativas de resumen */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Tarjeta 1: Producción de Hoy */}
                <div className="bg-gradient-to-br from-cyan-50 to-white rounded-xl shadow-sm border border-cyan-200 p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-cyan-700 tracking-wide uppercase">
                        Producción de Hoy
                      </p>
                      <div className="flex items-baseline space-x-2 mt-2">
                        <span className="text-3xl font-extrabold text-cyan-900">
                          {resumenLechero?.produccionHoy ?? 0}
                        </span>
                        <span className="text-base font-semibold text-cyan-700">Litros</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1 flex items-center">
                        <FiCalendar className="mr-1 h-3.5 w-3.5" />
                        {format(new Date(), 'dd MMMM yyyy')}
                      </p>
                    </div>
                    <div className="h-12 w-12 bg-cyan-100 rounded-full flex items-center justify-center text-cyan-600">
                      <FiDroplet className="h-6 w-6" />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 2: Promedio Diario (Calculado) */}
                <div className="bg-gradient-to-br from-blue-50 to-white rounded-xl shadow-sm border border-blue-200 p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center space-x-2">
                        <p className="text-sm font-semibold text-blue-700 tracking-wide uppercase">
                          Promedio Diario (Calculado)
                        </p>
                      </div>
                      <div className="flex items-baseline space-x-2 mt-2">
                        <span className="text-3xl font-extrabold text-blue-900">
                          {resumenLechero?.promedioDiario ?? 0}
                        </span>
                        <span className="text-base font-semibold text-blue-700">L / animal</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Suma del mes / Días con ordeño
                      </p>
                    </div>
                    <div className="h-12 w-12 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                      <GiMilkCarton className="h-7 w-7" />
                    </div>
                  </div>
                </div>

                {/* Tarjeta 3: Total Acumulado del Mes */}
                <div className="bg-gradient-to-br from-indigo-50 to-white rounded-xl shadow-sm border border-indigo-200 p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-indigo-700 tracking-wide uppercase">
                        Total Acumulado del Mes
                      </p>
                      <div className="flex items-baseline space-x-2 mt-2">
                        <span className="text-3xl font-extrabold text-indigo-900">
                          {resumenLechero?.totalMes ?? 0}
                        </span>
                        <span className="text-base font-semibold text-indigo-700">Litros</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Suma directa de registros en {format(new Date(), 'MMMM')}
                      </p>
                    </div>
                    <div className="h-12 w-12 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600">
                      <FiCheckCircle className="h-6 w-6" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Selector de Bovino y Perfil Lechero Individual */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900 flex items-center">
                      <GiCow className="mr-2 text-cyan-600 h-6 w-6" />
                      Perfil de Producción Lechera por Animal (Estimada vs. Real)
                    </h3>
                    <p className="text-sm text-gray-500">
                      Selecciona un bovino para evaluar su rendimiento individual en tiempo real
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-gray-700 whitespace-nowrap">
                      Bovino:
                    </span>
                    <select
                      value={selectedBovinoId || ''}
                      onChange={(e) => setSelectedBovinoId(Number(e.target.value))}
                      className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 font-medium focus:ring-2 focus:ring-cyan-500 focus:outline-none min-w-[240px]"
                    >
                      {bovinosList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.identificacion} — {b.raza || 'Sin raza'} (
                          {b.proposito ? b.proposito.replace('_', ' ') : 'General'})
                        </option>
                      ))}
                    </select>

                    <Button
                      onClick={() => abrirModalOrdenio(selectedBovinoId || undefined)}
                      variant="primary"
                      className="!bg-cyan-600 hover:!bg-cyan-700 whitespace-nowrap"
                      icon={<FiPlus />}
                    >
                      Ordeñar Vaca
                    </Button>
                  </div>
                </div>

                {perfilLecheroVaca ? (
                  <div className="space-y-6">
                    {/* Banner explicativo de estado Híbrido: Estimada vs Real */}
                    {perfilLecheroVaca.tieneRegistros ? (
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-start space-x-3">
                        <FiCheckCircle className="text-emerald-600 h-5 w-5 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-emerald-900">
                            Producción en Base a Registros Reales del Mes
                          </p>
                          <p className="text-xs text-emerald-700 mt-0.5">
                            El Promedio Diario Real se calcula dividiendo la suma de litros del mes
                            actual ({perfilLecheroVaca.totalMensualReal} L) entre los días con ordeño
                            registrado ({perfilLecheroVaca.diasConRegistro} días).
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start space-x-3">
                        <FiInfo className="text-amber-600 h-5 w-5 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-amber-900">
                            Sin Registros Previos en el Mes — Modo Proyección Estimada
                          </p>
                          <p className="text-xs text-amber-700 mt-0.5">
                            Esta vaca aún no cuenta con lecturas de ordeño registradas en este mes.
                            El promedio diario y la proyección mensual se calculan en base a la{' '}
                            <strong>
                              Producción Diaria Estimada ({perfilLecheroVaca.produccionEstimadaDiaria} L/día)
                            </strong>{' '}
                            ingresada durante su registro inicial.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Fichas de Métricas Comparativas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                          Promedio Diario Actual
                        </span>
                        <span className="text-2xl font-bold text-gray-900 mt-1 block">
                          {perfilLecheroVaca.promedioDiarioCalculado} L/día
                        </span>
                        <span
                          className={`inline-block px-2 py-0.5 mt-2 rounded-full text-xs font-semibold ${
                            perfilLecheroVaca.tieneRegistros
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {perfilLecheroVaca.tieneRegistros ? 'Real Calculado' : 'Estimación Inicial'}
                        </span>
                      </div>

                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                          Total del Mes (Real)
                        </span>
                        <span className="text-2xl font-bold text-gray-900 mt-1 block">
                          {perfilLecheroVaca.totalMensualReal} Litros
                        </span>
                        <span className="text-xs text-gray-500 mt-2 block">
                          En {perfilLecheroVaca.diasConRegistro} días con registro
                        </span>
                      </div>

                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                          Producción Hoy
                        </span>
                        <span className="text-2xl font-bold text-cyan-700 mt-1 block">
                          {perfilLecheroVaca.produccionHoy} Litros
                        </span>
                        <span className="text-xs text-gray-500 mt-2 block">
                          Registrado el día de hoy
                        </span>
                      </div>

                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                          Proyección a 30 Días
                        </span>
                        <span className="text-2xl font-bold text-indigo-700 mt-1 block">
                          {perfilLecheroVaca.proyeccionMensual} Litros
                        </span>
                        <span className="text-xs text-gray-500 mt-2 block">
                          Promedio x 30 días
                        </span>
                      </div>
                    </div>

                    {/* Tabla de registros de ordeño del mes */}
                    <div className="border border-gray-200 rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-4 py-3 border-b flex justify-between items-center">
                        <h4 className="text-sm font-bold text-gray-800 flex items-center">
                          <FiCalendar className="mr-2 text-cyan-600" />
                          Lecturas de Ordeño en el Mes ({perfilLecheroVaca.registrosMes?.length || 0})
                        </h4>
                        <button
                          onClick={() => abrirModalOrdenio(selectedBovinoId || undefined)}
                          className="text-xs font-semibold text-cyan-700 hover:text-cyan-900"
                        >
                          + Agregar Lectura
                        </button>
                      </div>

                      {perfilLecheroVaca.registrosMes && perfilLecheroVaca.registrosMes.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-gray-200 text-sm">
                            <thead className="bg-gray-50 text-gray-600 font-semibold text-xs uppercase">
                              <tr>
                                <th className="px-4 py-2.5 text-left">Fecha</th>
                                <th className="px-4 py-2.5 text-left">Litros Recolectados</th>
                                <th className="px-4 py-2.5 text-left">Descripción / Turno</th>
                                <th className="px-4 py-2.5 text-left">Observaciones</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                              {perfilLecheroVaca.registrosMes.map((reg: RegistroLechero) => (
                                <tr key={reg.id} className="hover:bg-cyan-50/50">
                                  <td className="px-4 py-2.5 font-medium text-gray-900">
                                    {format(new Date(reg.fecha), 'dd/MM/yyyy')}
                                  </td>
                                  <td className="px-4 py-2.5 font-bold text-cyan-800">
                                    {reg.cantidad} L
                                  </td>
                                  <td className="px-4 py-2.5 text-gray-600">
                                    {reg.descripcion || 'Ordeño diario'}
                                  </td>
                                  <td className="px-4 py-2.5 text-gray-500 text-xs">
                                    {reg.observaciones || '-'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="p-8 text-center text-gray-500 text-sm">
                          No hay lecturas de ordeño registradas para esta vaca en el mes actual.
                          <div className="mt-3">
                            <Button
                              onClick={() => abrirModalOrdenio(selectedBovinoId || undefined)}
                              variant="secondary"
                              className="text-xs"
                            >
                              Registrar primer ordeño
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-12 text-center text-gray-500">
                    <GiCow className="mx-auto h-12 w-12 text-gray-300 mb-3" />
                    No hay vacas bovinas registradas en el sistema para control lechero.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* MODAL: REGISTRAR / EDITAR ANIMAL */}
          {/* ========================================================================= */}
          <Modal
            isOpen={modalOpen}
            onClose={handleCloseModal}
            title={editingAnimal ? 'Editar Animal' : 'Registrar lote de ganado'}
            size="lg"
          >
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label={editingAnimal ? 'Identificación' : 'Identificación base'}
                  error={errors.identificacion?.message}
                  {...register('identificacion')}
                  readOnly={!editingAnimal}
                  className={!editingAnimal ? 'bg-gray-50 cursor-not-allowed font-semibold text-gray-600' : ''}
                  required
                />

                {!editingAnimal && (
                  <div>
                    <Input
                      label="Cantidad de animales"
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      error={errors.cantidad?.message}
                      {...register('cantidad', { valueAsNumber: true })}
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      El tipo, la raza, el propósito, la fecha y la salud indicados se aplicarán a todos los animales del grupo.
                    </p>
                  </div>
                )}

                <Select
                  label="Lote Ganadero (Obligatorio)"
                  error={errors.loteId?.message}
                  options={[
                    { value: '', label: lotesGanaderos.length === 0 ? 'Sin lotes ganaderos (cree uno primero)' : 'Seleccione un lote ganadero...' },
                    ...lotesGanaderos.map((l) => ({ value: String(l.id), label: `${l.nombre} (ID: ${l.id})` })),
                  ]}
                  {...register('loteId')}
                  required
                />

                <Select
                  label="Tipo de Animal"
                  error={errors.tipo?.message}
                  options={[
                    { value: 'bovino', label: 'Bovino (Ganado Vacuno)' },
                    { value: 'porcino', label: 'Porcino (Cerdos)' },
                    { value: 'avicola', label: 'Avícola (Aves de corral)' },
                    { value: 'ovino', label: 'Ovino (Ovejas)' },
                    { value: 'caprino', label: 'Caprino (Cabras)' },
                    { value: 'otro', label: 'Otro' },
                  ]}
                  {...register('tipo')}
                  onChange={(e) => {
                    const nuevoTipo = e.target.value as GanadoSchemaType['tipo'];
                    setValue('tipo', nuevoTipo);
                    if (nuevoTipo === 'bovino') {
                      setValue('especie', '');
                      setValue('proposito', 'leche');
                      setValue('raza', RAZAS_POR_PROPOSITO['leche'][0]);
                    } else if (nuevoTipo === 'porcino') {
                      setValue('especie', '');
                      setValue('proposito', 'carne');
                      setValue('raza', RAZAS_POR_PROPOSITO_PORCINO['carne'][0]);
                      setValue('produccionEstimadaDiaria', 0);
                    } else if (nuevoTipo === 'caprino') {
                      setValue('especie', '');
                      setValue('proposito', 'leche');
                      setValue('raza', RAZAS_POR_PROPOSITO_CAPRINO.leche[0]);
                      setValue('produccionEstimadaDiaria', 0);
                    } else if (nuevoTipo === 'ovino') {
                      setValue('especie', '');
                      setValue('proposito', 'carne');
                      setValue('raza', RAZAS_POR_PROPOSITO_OVINO.carne[0]);
                      setValue('produccionEstimadaDiaria', 0);
                    } else if (nuevoTipo === 'avicola' || nuevoTipo === 'oviparo') {
                      const especieInicial = 'gallina';
                      const propositoInicial = 'huevos';
                      setValue('especie', especieInicial);
                      setValue('proposito', propositoInicial);
                      setValue(
                        'raza',
                        RAZAS_POR_ESPECIE_Y_PROPOSITO[especieInicial][propositoInicial]?.[0] || 'Criollo / Mestizo'
                      );
                      setValue('produccionEstimadaDiaria', 0);
                    } else {
                      setValue('especie', '');
                      setValue('proposito', '');
                      setValue('raza', '');
                      setValue('produccionEstimadaDiaria', 0);
                    }
                  }}
                  required
                />

                {/* Campos específicos de Bovinos: Propósito, Raza filtrada y Producción Estimada */}
                {watchTipo === 'bovino' && (
                  <>
                    <Select
                      label="Propósito Productivo"
                      error={errors.proposito?.message}
                      options={PROPOSITOS_BOVINO.map((p) => ({
                        value: p.value,
                        label: p.label,
                      }))}
                      {...register('proposito')}
                      onChange={(e) => {
                        const nuevoProposito = e.target.value as PropositoBovino;
                        setValue('proposito', nuevoProposito);
                        const razas = RAZAS_POR_PROPOSITO[nuevoProposito];
                        if (razas && razas.length > 0) {
                          const razaActual = watchRaza;
                          if (!razaActual || !razas.includes(razaActual)) {
                            setValue('raza', razas[0]);
                          }
                        }
                      }}
                      required
                    />

                    <div>
                      <Select
                        label="Raza (Filtrada por Propósito)"
                        error={errors.raza?.message}
                        options={opcionesRaza.map((r) => ({
                          value: r,
                          label: r,
                        }))}
                        {...register('raza')}
                        required
                      />
                    </div>

                    <Input
                      label="Producción diaria estimada por animal (Litros/día)"
                      type="number"
                      step="0.1"
                      placeholder="Ej: 15.5"
                      error={errors.produccionEstimadaDiaria?.message}
                      {...register('produccionEstimadaDiaria', { valueAsNumber: true })}
                    />
                  </>
                )}

                {/* Campos específicos de Porcinos: Propósito y Raza filtrada */}
                {watchTipo === 'porcino' && (
                  <>
                    <Select
                      label="Propósito Productivo (Porcino)"
                      error={errors.proposito?.message}
                      options={PROPOSITOS_PORCINO.map((p) => ({
                        value: p.value,
                        label: p.label,
                      }))}
                      {...register('proposito')}
                      onChange={(e) => {
                        const nuevoProposito = e.target.value as PropositoPorcino;
                        setValue('proposito', nuevoProposito);
                        const razas = RAZAS_POR_PROPOSITO_PORCINO[nuevoProposito];
                        if (razas && razas.length > 0) {
                          const razaActual = watchRaza;
                          if (!razaActual || !razas.includes(razaActual)) {
                            setValue('raza', razas[0]);
                          }
                        }
                      }}
                      required
                    />

                    <div>
                      <Select
                        label="Raza Porcina (Filtrada por Propósito)"
                        error={errors.raza?.message}
                        options={opcionesRaza.map((r) => ({
                          value: r,
                          label: r,
                        }))}
                        {...register('raza')}
                        required
                      />
                    </div>
                  </>
                )}

                {watchTipo === 'caprino' && (
                  <>
                    <Select
                      label="Propósito Productivo (Caprino)"
                      error={errors.proposito?.message}
                      options={PROPOSITOS_CAPRINO.map((p) => ({
                        value: p.value,
                        label: p.label,
                      }))}
                      {...register('proposito')}
                      onChange={(e) => {
                        const nuevoProposito = e.target.value as PropositoCaprino;
                        setValue('proposito', nuevoProposito, { shouldValidate: true });
                        const razas = RAZAS_POR_PROPOSITO_CAPRINO[nuevoProposito];
                        const razaActual = watchRaza;
                        if (!razaActual || !razas.includes(razaActual)) {
                          setValue('raza', razas[0], { shouldValidate: true });
                        }
                      }}
                      required
                    />
                    <Select
                      label="Raza Caprina (Filtrada por Propósito)"
                      error={errors.raza?.message}
                      options={opcionesRaza.map((raza) => ({ value: raza, label: raza }))}
                      {...register('raza')}
                      required
                    />
                  </>
                )}

                {watchTipo === 'ovino' && (
                  <>
                    <Select
                      label="Propósito Productivo (Ovino)"
                      error={errors.proposito?.message}
                      options={PROPOSITOS_OVINO.map((p) => ({
                        value: p.value,
                        label: p.label,
                      }))}
                      {...register('proposito')}
                      onChange={(e) => {
                        const nuevoProposito = e.target.value as PropositoOvino;
                        setValue('proposito', nuevoProposito, { shouldValidate: true });
                        const razas = RAZAS_POR_PROPOSITO_OVINO[nuevoProposito];
                        const razaActual = watchRaza;
                        if (!razaActual || !razas.includes(razaActual)) {
                          setValue('raza', razas[0], { shouldValidate: true });
                        }
                      }}
                      required
                    />
                    <Select
                      label="Raza Ovina (Filtrada por Propósito)"
                      error={errors.raza?.message}
                      options={opcionesRaza.map((raza) => ({ value: raza, label: raza }))}
                      {...register('raza')}
                      required
                    />
                  </>
                )}

                {esTipoAvicola(watchTipo) && (
                  <>
                    <Select
                      label="Especie Avícola"
                      error={errors.especie?.message}
                      options={ESPECIES_AVICOLAS.map(({ value, label }) => ({ value, label }))}
                      {...register('especie')}
                      onChange={(event) => {
                        const especie = event.target.value as EspecieAvicola;
                        const proposito = PROPOSITOS_POR_ESPECIE[especie][0].value;
                        setValue('especie', especie, { shouldValidate: true });
                        setValue('proposito', proposito, { shouldValidate: true });
                        setValue(
                          'raza',
                          RAZAS_POR_ESPECIE_Y_PROPOSITO[especie][proposito]?.[0] || '',
                          { shouldValidate: true }
                        );
                      }}
                      required
                    />
                    <Select
                      label="Propósito Productivo"
                      error={errors.proposito?.message}
                      options={
                        watchEspecie
                          ? PROPOSITOS_POR_ESPECIE[watchEspecie as EspecieAvicola]
                          : []
                      }
                      {...register('proposito')}
                      onChange={(event) => {
                        const proposito = event.target.value as PropositoAvicola;
                        setValue('proposito', proposito, { shouldValidate: true });
                        const especie = watchEspecie as EspecieAvicola;
                        setValue(
                          'raza',
                          RAZAS_POR_ESPECIE_Y_PROPOSITO[especie][proposito]?.[0] || '',
                          { shouldValidate: true }
                        );
                      }}
                      required
                    />
                    <Select
                      label="Raza o línea"
                      error={errors.raza?.message}
                      options={opcionesRaza.map((raza) => ({ value: raza, label: raza }))}
                      {...register('raza')}
                      required
                    />
                  </>
                )}

                {watchTipo !== 'bovino' && watchTipo !== 'porcino' && watchTipo !== 'caprino' && watchTipo !== 'ovino' && !esTipoAvicola(watchTipo) && (
                  <Input
                    label="Raza"
                    error={errors.raza?.message}
                    {...register('raza')}
                    placeholder="Ej: Dorper, Boer, etc."
                    suggestions={Array.from(new Set(ganado.map((g) => g.raza).filter(Boolean) as string[]))}
                    required
                  />
                )}

                <Input
                  label={editingAnimal ? 'Fecha de nacimiento' : 'Fecha de nacimiento del lote'}
                  type="date"
                  error={errors.fechaNacimiento?.message}
                  {...register('fechaNacimiento')}
                  required
                />

                {editingAnimal && (
                  <Select
                    label="Sexo"
                    error={errors.sexo?.message}
                    options={[
                      { value: '', label: 'Sin especificar' },
                      { value: 'hembra', label: 'Hembra' },
                      { value: 'macho', label: 'Macho' },
                    ]}
                    {...register('sexo')}
                  />
                )}

                <Select
                  label={editingAnimal ? 'Estado de salud' : 'Estado de salud del lote'}
                  error={errors.estadoSalud?.message}
                  options={[
                    { value: 'sano', label: 'Sano' },
                    { value: 'en_recuperacion', label: 'En recuperación' },
                    { value: 'enfermo', label: 'Enfermo' },
                  ]}
                  {...register('estadoSalud')}
                  required
                />

                {editingAnimal && (
                  <Select
                    label="Estado del animal"
                    error={errors.estado?.message}
                    options={[
                      { value: 'activo', label: 'Activo' },
                      { value: 'inactivo', label: 'Inactivo' },
                      { value: 'vendido', label: 'Vendido' },
                      { value: 'gestacion', label: 'Gestación' },
                      { value: 'fallecido', label: 'Fallecido' },
                    ]}
                    {...register('estado')}
                    required
                  />
                )}

                {editingAnimal && (
                  <>
                    <Input
                      label="Peso inicial individual (kg)"
                      type="number"
                      step="0.01"
                      error={errors.pesoInicial?.message}
                      {...register('pesoInicial', { valueAsNumber: true })}
                    />

                    <Input
                      label="Peso actual individual (kg)"
                      type="number"
                      step="0.01"
                      error={errors.pesoActual?.message}
                      {...register('pesoActual', { valueAsNumber: true })}
                    />
                  </>
                )}
              </div>

              {(editingAnimal || cantidadVisible <= 1) ? (
                <div>
                  <label htmlFor="foto-animal" className="block text-sm font-medium text-gray-700 mb-1">
                    Foto del animal
                  </label>
                  <input
                    id="foto-animal"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => setSelectedPhoto(event.target.files?.[0] || null)}
                    className="block w-full text-sm text-gray-700 file:mr-4 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-4 file:py-2 file:font-semibold file:text-emerald-700 hover:file:bg-emerald-100"
                  />
                  <p className="mt-1 text-xs text-gray-500">JPG, PNG o WebP; máximo 5 MB.</p>
                  {(photoPreviewUrl || editingPhotoUrl) && (
                    <Image
                      unoptimized
                      width={144}
                      height={144}
                      src={photoPreviewUrl || editingPhotoUrl!}
                      alt="Vista previa de la foto del animal"
                      className="mt-3 h-36 w-36 rounded-lg border border-gray-200 object-cover"
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-500">
                  Las fotos son individuales; puedes agregarlas al editar cada animal.
                </p>
              )}

              {/* Alertas Biológicas Interactivas (Edad vs. Peso) */}
              {editingAnimal && (
                (evaluacionBiologicaForm.alertas.length > 0 ||
                  ((esTipoAvicola(watchTipo) || watchTipo === 'caprino' || watchTipo === 'ovino') &&
                    Boolean(evaluacionBiologicaForm.etapa))) && (
                  <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg space-y-1">
                    <div className="flex items-center space-x-2 text-amber-800 font-semibold text-sm">
                      <FiAlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0" />
                      <span>
                        Control Biológico de Desarrollo ({evaluacionBiologicaForm.etapa ? `${evaluacionBiologicaForm.etapa} - ` : ''}{evaluacionBiologicaForm.edadMeses} meses de edad)
                      </span>
                    </div>
                    {esTipoAvicola(watchTipo) && 'postura' in evaluacionBiologicaForm && evaluacionBiologicaForm.postura && (
                      <p className="text-xs text-amber-700 pl-7">
                        Etapa de postura: {evaluacionBiologicaForm.postura}
                      </p>
                    )}
                    {evaluacionBiologicaForm.alertas.map((alerta) => (
                      <p key={`${alerta.tipo}-${alerta.mensaje}`} className="text-xs text-amber-700 pl-7">
                        {alerta.mensaje}
                      </p>
                    ))}
                    <p className="text-[11px] text-amber-600 pl-7 italic">
                      (Nota: Estas alertas son advertencias orientativas para evitar inconsistencias de digitación y no bloquean el guardado).
                    </p>
                  </div>
                )
              )}

              <TextArea
                label="Observaciones"
                error={errors.observaciones?.message}
                {...register('observaciones')}
                rows={3}
              />

              <div className="flex justify-end space-x-3 pt-4 border-t">
                <Button type="button" variant="secondary" onClick={handleCloseModal}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary">
                  {editingAnimal ? 'Actualizar Animal' : 'Registrar lote'}
                </Button>
              </div>
            </form>
          </Modal>

          <Modal
            isOpen={detailModalOpen}
            onClose={handleCloseDetails}
            title={animalDetail ? `Detalle del animal ${animalDetail.identificacion}` : 'Detalle del animal'}
            size="lg"
          >
            {animalDetail && (
              <div className="space-y-5">
                {detailPhotoContent}
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    ['Tipo', esTipoAvicola(animalDetail.tipo)
                      ? 'Avícola'
                      : animalDetail.tipo === 'ovino'
                        ? validarPesoEdadOvino({
                          fechaNacimiento: animalDetail.fechaNacimiento,
                          sexo: animalDetail.sexo || 'hembra',
                          peso: null,
                        }).etapa || 'Ovino'
                        : animalDetail.tipo],
                    ...(esTipoAvicola(animalDetail.tipo)
                      ? [[
                          'Especie',
                          ESPECIES_AVICOLAS.find((especie) => especie.value === animalDetail.especie)?.label || 'Sin especificar',
                        ]]
                      : []),
                    ...(esTipoAvicola(animalDetail.tipo) || animalDetail.tipo === 'caprino' || animalDetail.tipo === 'ovino'
                      ? [['Propósito', animalDetail.proposito || 'Sin especificar']]
                      : []),
                    ['Raza', animalDetail.raza || 'Sin especificar'],
                    ['Sexo', animalDetail.sexo || 'Sin especificar'],
                    ['Fecha de nacimiento', animalDetail.fechaNacimiento],
                    ['Peso actual', animalDetail.pesoActual ? `${animalDetail.pesoActual} kg` : 'Sin registrar'],
                    ['Estado de salud', animalDetail.estadoSalud],
                    ['Estado', animalDetail.estado],
                    ['Observaciones', animalDetail.observaciones || 'Sin observaciones'],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-sm font-medium text-gray-500">{label}</dt>
                      <dd className="mt-1 text-sm text-gray-900">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </Modal>

          {/* ========================================================================= */}
          {/* MODAL: REGISTRAR ORDEÑO DIARIO */}
          {/* ========================================================================= */}
          <Modal
            isOpen={ordenioModalOpen}
            onClose={() => setOrdenioModalOpen(false)}
            title="Registrar Ordeño Diario"
            size="md"
          >
            <form onSubmit={handleGuardarOrdenio} className="space-y-4">
              <div>
                <label htmlFor="ordenio-bovino" className="block text-sm font-medium text-gray-700 mb-1">
                  Vaca / Bovino <span className="text-red-500">*</span>
                </label>
                <select
                  id="ordenio-bovino"
                  value={ordenioBovinoId}
                  onChange={(e) => setOrdenioBovinoId(Number(e.target.value))}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  required
                >
                  <option value="">Seleccionar bovino...</option>
                  {bovinosList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.identificacion} — {b.raza} ({b.proposito || 'bovino'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ordenio-fecha" className="block text-sm font-medium text-gray-700 mb-1">
                    Fecha del Ordeño <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="ordenio-fecha"
                    type="date"
                    value={ordenioFecha}
                    onChange={(e) => setOrdenioFecha(e.target.value)}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="ordenio-cantidad" className="block text-sm font-medium text-gray-700 mb-1">
                    Litros Recolectados <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="ordenio-cantidad"
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="Ej: 14.5"
                    value={ordenioCantidad}
                    onChange={(e) => setOrdenioCantidad(e.target.value)}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ordenio-sesion" className="block text-sm font-medium text-gray-700 mb-1">
                  Turno / Sesión
                </label>
                <select
                  id="ordenio-sesion"
                  value={ordenioSesion}
                  onChange={(e) =>
                    setOrdenioSesion(e.target.value as 'mañana' | 'tarde' | 'completa')
                  }
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                >
                  <option value="completa">Día Completo</option>
                  <option value="mañana">Mañana</option>
                  <option value="tarde">Tarde</option>
                </select>
              </div>

              <div>
                <label htmlFor="ordenio-observaciones" className="block text-sm font-medium text-gray-700 mb-1">
                  Observaciones
                </label>
                <textarea
                  id="ordenio-observaciones"
                  value={ordenioObservaciones}
                  onChange={(e) => setOrdenioObservaciones(e.target.value)}
                  rows={2}
                  placeholder="Ej: Buen caudal, sin mastitis ni anomalías..."
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setOrdenioModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="!bg-cyan-600 hover:!bg-cyan-700"
                  disabled={guardandoOrdenio}
                >
                  {guardandoOrdenio ? 'Guardando...' : 'Guardar Ordeño'}
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}