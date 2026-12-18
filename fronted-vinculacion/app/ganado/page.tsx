'use client';

import { Suspense, useEffect, useState, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
  ConsumoLote,
  ProductoInventarioSaldo,
  ResumenConsumoPorLote,
} from '@/services/ganado.service';
import ConsumoLoteModal from '@/components/ganado/ConsumoLoteModal';
import GastosConsumoLoteSection from '@/components/ganado/GastosConsumoLoteSection';
import { fincaService, Lote } from '@/services/finca.service';
import { getFincaActivaId, setFincaActivaId } from '@/utils/fincaActiva';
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
  FiDollarSign,
} from 'react-icons/fi';
import { GiCow } from 'react-icons/gi';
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

function getTipoGanadoLabel(tipo: Ganado['tipo']): string {
  if (esTipoAvicola(tipo)) return 'Avícola';
  const tipos: Record<Ganado['tipo'], string> = {
    bovino: 'Bovino',
    porcino: 'Porcino',
    ovino: 'Ovino',
    caprino: 'Caprino',
    avicola: 'Avícola',
    oviparo: 'Avícola',
    otro: 'Otro',
  };
  return tipos[tipo];
}

function getCantidadAnimalLabel(tipo: Ganado['tipo'], cantidad: number): string {
  const sustantivos: Record<Ganado['tipo'], [string, string]> = {
    bovino: ['bovino', 'bovinos'],
    porcino: ['porcino', 'porcinos'],
    ovino: ['ovino', 'ovinos'],
    caprino: ['caprino', 'caprinos'],
    avicola: ['ave', 'aves'],
    oviparo: ['ave', 'aves'],
    otro: ['animal', 'animales'],
  };
  const [singular, plural] = sustantivos[tipo];
  return `${cantidad} ${cantidad === 1 ? singular : plural}`;
}

function GanadoContent() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramFincaId = searchParams.get('fincaId');

  const resolverFincaId = useCallback((): number | null => {
    if (paramFincaId) {
      const parsed = Number(paramFincaId);
      if (!Number.isNaN(parsed) && parsed > 0) {
        setFincaActivaId(parsed);
        return parsed;
      }
    }
    const activa = getFincaActivaId();
    return activa ? Number(activa) : null;
  }, [paramFincaId]);

  const [fincaIdActual, setFincaIdActual] = useState<number | null>(() => {
    if (paramFincaId && !Number.isNaN(Number(paramFincaId)) && Number(paramFincaId) > 0) {
      return Number(paramFincaId);
    }
    const activa = getFincaActivaId();
    return activa ? Number(activa) : null;
  });

  useEffect(() => {
    const resId = resolverFincaId();
    setFincaIdActual(resId);
  }, [resolverFincaId]);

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

  const [ganado, setGanado] = useState<Ganado[]>([]);
  const [lotesGanaderos, setLotesGanaderos] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [consumosLote, setConsumosLote] = useState<ConsumoLote[]>([]);
  const [productosInventario, setProductosInventario] = useState<ProductoInventarioSaldo[]>([]);
  const [resumenPorLote, setResumenPorLote] = useState<ResumenConsumoPorLote[]>([]);
  const [loadingConsumos, setLoadingConsumos] = useState(true);
  const [consumoModalOpen, setConsumoModalOpen] = useState(false);
  const [consumoGanadoTarget, setConsumoGanadoTarget] = useState<Ganado | null>(null);
  const [consumoInitialLoteId, setConsumoInitialLoteId] = useState<number | null>(null);
  const [selectedLoteConsumoId, setSelectedLoteConsumoId] = useState<string>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnimal, setEditingAnimal] = useState<Ganado | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [editingPhotoUrl, setEditingPhotoUrl] = useState<string | null>(null);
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
    ganadoService
      .getPhoto(editingAnimal.id)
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

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [propositoFilter, setPropositoFilter] = useState('todos');
  const [loteFilter, setLoteFilter] = useState('todos');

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
      fechaNacimiento: '',
      sexo: '',
      estadoSalud: 'sano',
      estado: 'activo',
      observaciones: '',
      activo: true,
      loteId: undefined,
    },
  });

  const watchTipo = useWatch({ control, name: 'tipo' });
  const watchEspecie = useWatch({ control, name: 'especie' });
  const watchProposito = useWatch({ control, name: 'proposito' });
  const watchRaza = useWatch({ control, name: 'raza' });
  const watchFechaNacimiento = useWatch({ control, name: 'fechaNacimiento' });
  const watchSexo = useWatch({ control, name: 'sexo' });
  const sexoConocido = watchSexo === 'macho' || watchSexo === 'hembra';
  const sexoParaValidar = watchSexo === 'macho' ? 'macho' : 'hembra';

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
        const razaCaprinaExistente =
          editingAnimal?.tipo === 'caprino' &&
          editingAnimal.raza === watchRaza &&
          watchRaza &&
          !razas.includes(watchRaza)
            ? [watchRaza]
            : [];
        return [...razas, ...razaCaprinaExistente];
      }
      return [];
    }
    if (watchTipo === 'ovino') {
      if (watchProposito && RAZAS_POR_PROPOSITO_OVINO[watchProposito as PropositoOvino]) {
        const razas = RAZAS_POR_PROPOSITO_OVINO[watchProposito as PropositoOvino];
        const razaOvinaExistente =
          editingAnimal?.tipo === 'ovino' &&
          editingAnimal.raza === watchRaza &&
          watchRaza &&
          !razas.includes(watchRaza)
            ? [watchRaza]
            : [];
        return [...razas, ...razaOvinaExistente];
      }
      return [];
    }
    if (esTipoAvicola(watchTipo) && watchEspecie && watchProposito) {
      const razas =
        RAZAS_POR_ESPECIE_Y_PROPOSITO[watchEspecie as EspecieAvicola][
          watchProposito as PropositoAvicola
        ] || [];
      const razaAvicolaExistente =
        editingAnimal &&
        esTipoAvicola(editingAnimal.tipo) &&
        editingAnimal.raza === watchRaza &&
        watchRaza &&
        !razas.includes(watchRaza)
          ? [watchRaza]
          : [];
      return [...razas, ...razaAvicolaExistente];
    }
    return [];
  }, [watchTipo, watchEspecie, watchProposito, watchRaza, editingAnimal]);

  const evaluacionBiologicaForm = useMemo(() => {
    if (!watchFechaNacimiento) {
      return { edadMeses: null, etapa: '', alertas: [] };
    }
    const pesoAValidar: number | null = null;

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
      return {
        edadMeses: res.edadMeses,
        etapa: res.etapa,
        alertas: sexoConocido ? res.alertas : [],
      };
    }

    if (watchTipo === 'ovino') {
      const res = validarPesoEdadOvino({
        fechaNacimiento: watchFechaNacimiento,
        sexo: sexoParaValidar,
        peso: pesoAValidar,
        proposito: watchProposito as PropositoOvino,
        raza: watchRaza,
      });
      return {
        edadMeses: res.edadMeses,
        etapa: res.etapa,
        alertas: sexoConocido ? res.alertas : [],
      };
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
  }, [
    watchTipo,
    watchEspecie,
    watchProposito,
    watchRaza,
    sexoConocido,
    sexoParaValidar,
    watchFechaNacimiento,
  ]);

  const fetchGanado = useCallback(async () => {
    try {
      setLoading(true);
      const response = await ganadoService.getAll({ fincaId: fincaIdActual });
      if (response.success) {
        setGanado(response.data);
      } else {
        setGanado([]);
      }
    } catch (error) {
      console.error('Error fetching ganado:', error);
      toast.error('Error al cargar inventario de ganado');
      setGanado([]);
    } finally {
      setLoading(false);
    }
  }, [fincaIdActual]);

  const fetchConsumosLote = useCallback(async () => {
    try {
      setLoadingConsumos(true);
      const response = await ganadoService.getConsumosLote({ fincaId: fincaIdActual });
      if (response.success && response.data) {
        setConsumosLote(response.data.consumos || []);
        setProductosInventario(response.data.productosInventario || []);
        setResumenPorLote(response.data.resumen?.porLote || []);
      } else {
        setConsumosLote([]);
        setProductosInventario([]);
        setResumenPorLote([]);
      }
    } catch (error) {
      console.error('Error fetching consumos lote:', error);
      setConsumosLote([]);
      setProductosInventario([]);
      setResumenPorLote([]);
    } finally {
      setLoadingConsumos(false);
    }
  }, [fincaIdActual]);

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'ganaderia')) {
      setLotesGanaderos([]);
      setLoteFilter('todos');
      fincaService
        .getLotes(fincaIdActual ?? undefined)
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setLotesGanaderos(res.data.filter((lote: Lote) => lote.tipo === 'ganaderia'));
          } else {
            setLotesGanaderos([]);
          }
        })
        .catch(() => setLotesGanaderos([]));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void fetchGanado();
      void fetchConsumosLote();
    }
  }, [authLoading, user, fincaIdActual, fetchGanado, fetchConsumosLote]);

  const filteredGanado = ganado.filter((animal) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch =
      (animal.lote?.nombre || '').toLowerCase().includes(search) ||
      animal.identificacion.toLowerCase().includes(search) ||
      getTipoGanadoLabel(animal.tipo).toLowerCase().includes(search) ||
      (animal.especie || '').toLowerCase().includes(search) ||
      (animal.raza || '').toLowerCase().includes(search);
    const matchesStatus = statusFilter === 'todos' || animal.estado === statusFilter;
    const matchesProposito =
      propositoFilter === 'todos' || animal.proposito === propositoFilter;
    const animalLoteId = animal.loteId ?? animal.lote?.id;
    const matchesLote = loteFilter === 'todos' || String(animalLoteId) === loteFilter;

    return matchesSearch && matchesStatus && matchesProposito && matchesLote;
  });
  const totalAnimalesFiltrados = filteredGanado.reduce(
    (total, grupo) => total + grupo.cantidad,
    0
  );

  const onSubmit: SubmitHandler<GanadoSchemaType> = async (data) => {
    try {
      const payload: GanadoFormData = {
        ...data,
        cantidad: data.cantidad,
        identificacion: data.identificacion.trim(),
        raza: data.raza?.trim() || '',
        observaciones: data.observaciones?.trim() || '',
        sexo: data.sexo || null,
        tipo: esTipoAvicola(data.tipo) ? 'avicola' : data.tipo,
        especie: esTipoAvicola(data.tipo) ? data.especie || null : null,
        proposito:
          data.tipo === 'bovino' ||
          data.tipo === 'porcino' ||
          data.tipo === 'caprino' ||
          data.tipo === 'ovino' ||
          esTipoAvicola(data.tipo)
            ? data.proposito || null
            : null,
      };

      if (editingAnimal) {
        const res = await ganadoService.update(
          editingAnimal.id,
          payload,
          selectedPhoto,
          fincaIdActual
        );
        toast.success('Lote actualizado exitosamente');
        if (res.advertenciasBiologicas?.length) {
          toast(res.advertenciasBiologicas[0], { icon: '⚠️', duration: 5000 });
        }
      } else {
        const datosLote: CrearGanadoFormData = {
          ...payload,
          sexo: null,
          estado: 'activo',
          activo: true,
        };
        const res = await ganadoService.create(datosLote, selectedPhoto, fincaIdActual);
        toast.success(`Lote registrado con ${getCantidadAnimalLabel(data.tipo, data.cantidad)}`);
        if (res.advertenciasBiologicas?.length) {
          toast(res.advertenciasBiologicas[0], { icon: '⚠️', duration: 5000 });
        }
      }
      await fetchGanado();
      handleCloseModal();
    } catch (error: unknown) {
      console.error('Error saving ganado:', error);
      toast.error(`Error al guardar: ${getErrorMessage(error)}`);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Está seguro de eliminar este lote de ganado?')) {
      try {
        await ganadoService.delete(id, fincaIdActual);
        toast.success('Lote eliminado');
        void fetchGanado();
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
      proposito =
        PROPOSITOS_CAPRINO.find(({ value }) =>
          RAZAS_POR_PROPOSITO_CAPRINO[value].includes(animal.raza || '')
        )?.value || 'reproduccion';
    } else if (!proposito && animal.tipo === 'ovino') {
      proposito =
        PROPOSITOS_OVINO.find(({ value }) =>
          RAZAS_POR_PROPOSITO_OVINO[value].includes(animal.raza || '')
        )?.value || 'reproduccion';
    }
    reset({
      identificacion: animal.identificacion,
      cantidad: animal.cantidad,
      tipo: esTipoAvicola(animal.tipo) ? 'avicola' : animal.tipo,
      especie: animal.especie || '',
      raza: animal.raza || '',
      proposito,
      fechaNacimiento: animal.fechaNacimiento ? animal.fechaNacimiento.split('T')[0] : '',
      sexo: animal.sexo || '',
      estadoSalud: animal.estadoSalud,
      estado: animal.estado,
      observaciones: animal.observaciones || '',
      activo: animal.activo,
      loteId: animal.loteId || animal.lote?.id || undefined,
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
      fechaNacimiento: '',
      sexo: '',
      estadoSalud: 'sano',
      estado: 'activo',
      observaciones: '',
      activo: true,
      loteId: undefined,
    });
    setModalOpen(true);
  };

  const handleOpenConsumoParaGanado = (animal: Ganado) => {
    const loteId = animal.loteId ?? animal.lote?.id ?? null;
    setConsumoGanadoTarget(animal);
    setConsumoInitialLoteId(loteId);
    setConsumoModalOpen(true);
  };

  const handleOpenConsumoParaLote = (loteId?: number | null) => {
    setConsumoGanadoTarget(null);
    setConsumoInitialLoteId(loteId ?? null);
    setConsumoModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingAnimal(null);
    setSelectedPhoto(null);
    setEditingPhotoUrl(null);
  };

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
    {
      key: 'loteId',
      label: 'Lote',
      render: (_value: unknown, row: Ganado) => (
        <div>
          <div className="font-semibold text-gray-900">
            {row.lote?.nombre ||
              lotesGanaderos.find((lote) => lote.id === row.loteId)?.nombre ||
              'Sin lote'}
          </div>
          <div className="text-xs text-gray-500">
            {row.identificacion} · {getTipoGanadoLabel(row.tipo)}
            {row.especie
              ? ` · ${
                  ESPECIES_AVICOLAS.find((especie) => especie.value === row.especie)?.label ||
                  row.especie
                }`
              : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'raza',
      label: 'Raza',
      render: (_value: unknown, row: Ganado) => row.raza || 'Sin especificar',
    },
    {
      key: 'proposito',
      label: 'Propósito',
      render: (_value: unknown, row: Ganado) => {
        const value = row.proposito;
        if (
          (!esTipoAvicola(row.tipo) &&
            row.tipo !== 'bovino' &&
            row.tipo !== 'porcino' &&
            row.tipo !== 'caprino' &&
            row.tipo !== 'ovino') ||
          !value
        )
          return <span className="text-gray-400 text-xs">-</span>;
        const config = propositoBadges[value] || {
          label: value,
          class: 'bg-gray-100 text-gray-800',
        };
        return (
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${config.class}`}
          >
            {config.label}
          </span>
        );
      },
    },
    {
      key: 'cantidad',
      label: 'Cantidad en el lote',
      render: (_value: unknown, row: Ganado) => (
        <span className="font-semibold text-emerald-800">
          {getCantidadAnimalLabel(row.tipo, row.cantidad)}
        </span>
      ),
    },
    {
      key: 'estadoSalud',
      label: 'Salud',
      render: (_value: unknown, row: Ganado) => {
        const value = row.estadoSalud;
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
      render: (_value: unknown, row: Ganado) => {
        const value = row.estado;
        return (
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
              estadoColors[value] || 'bg-gray-100 text-gray-800'
            }`}
          >
            {value ? value.charAt(0).toUpperCase() + value.slice(1) : 'Activo'}
          </span>
        );
      },
    },
    {
      key: 'acciones',
      label: 'Acciones',
      render: (_value: unknown, row: Ganado) => (
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleOpenConsumoParaGanado(row)}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-200 dark:bg-emerald-900/60 dark:text-emerald-200 dark:hover:bg-emerald-900"
            title="Gastos y consumo del lote"
            aria-label={`Gastos y consumo del lote ${row.lote?.nombre || row.identificacion}`}
          >
            <FiDollarSign className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Gastos</span>
          </button>
          <button
            onClick={() => handleEdit(row)}
            className="rounded-md bg-blue-50 p-2 text-blue-700 transition-colors hover:bg-blue-100"
            title="Editar lote"
            aria-label={`Editar lote ${row.identificacion}`}
          >
            <FiEdit className="h-4 w-4" />
          </button>
          <button
            onClick={() => void handleDelete(row.id)}
            className="rounded-md bg-red-50 p-2 text-red-700 transition-colors hover:bg-red-100"
            title="Eliminar lote"
            aria-label={`Eliminar lote ${row.identificacion}`}
          >
            <FiTrash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  if (authLoading || !user || (user.tipo !== 'administrador' && user.area !== 'ganaderia')) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
      </div>
    );
  }

  const effectiveSelectedLoteConsumoId =
    selectedLoteConsumoId === 'todos' ||
    lotesGanaderos.some((l) => String(l.id) === selectedLoteConsumoId)
      ? selectedLoteConsumoId
      : 'todos';

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
            <div>
              <h1 className="flex items-center text-xl font-bold text-gray-900">
                <GiCow className="mr-2 h-6 w-6 text-green-700" />
                Inventario de ganado por lote
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                Registra y administra grupos de animales por lote y cantidad de la finca activa.
              </p>
            </div>
            <Button onClick={handleOpenNewModal} icon={<FiPlus />}>
              Registrar lote
            </Button>
          </div>

          <Card
            title="Inventario por lote"
            subtitle="Consulta y gestiona las cantidades de cada especie agrupadas por lote"
          >
            <div className="flex flex-col md:flex-row gap-4 mb-6 items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-100">
              <div className="relative w-full md:w-72">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                  <FiSearch />
                </span>
                <input
                  type="text"
                  placeholder="Buscar por lote, especie, raza o identificación..."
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
              <div className="space-y-3">
                <p className="text-sm text-gray-600">
                  {totalAnimalesFiltrados} {totalAnimalesFiltrados === 1 ? 'animal' : 'animales'} en{' '}
                  {filteredGanado.length} {filteredGanado.length === 1 ? 'grupo' : 'grupos'} de lote
                  {loteFilter !== 'todos' ? ' (filtro aplicado)' : ''}.
                </p>
                <Table
                  columns={columns}
                  data={filteredGanado}
                  emptyMessage="No hay lotes ganaderos que coincidan con los filtros seleccionados."
                />
              </div>
            )}
          </Card>

          <GastosConsumoLoteSection
            lotesGanaderos={lotesGanaderos}
            selectedLoteId={effectiveSelectedLoteConsumoId}
            onSelectLoteId={setSelectedLoteConsumoId}
            consumos={consumosLote}
            productosInventario={productosInventario}
            porLote={resumenPorLote}
            loading={loadingConsumos}
            onOpenRegistroModal={handleOpenConsumoParaLote}
          />

          <ConsumoLoteModal
            isOpen={consumoModalOpen}
            onClose={() => setConsumoModalOpen(false)}
            fincaId={fincaIdActual}
            lotesGanaderos={lotesGanaderos}
            ganadoTarget={consumoGanadoTarget}
            initialLoteId={consumoInitialLoteId}
            productosInventario={productosInventario}
            consumos={consumosLote}
            onSuccess={fetchConsumosLote}
          />

          <Modal
            isOpen={modalOpen}
            onClose={handleCloseModal}
            title={editingAnimal ? 'Editar lote de ganado' : 'Registrar lote de ganado'}
            size="lg"
          >
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Código del lote"
                  error={errors.identificacion?.message}
                  {...register('identificacion')}
                  readOnly={!editingAnimal}
                  className={
                    !editingAnimal ? 'bg-gray-50 cursor-not-allowed font-semibold text-gray-600' : ''
                  }
                  required
                />

                <div>
                  <Input
                    label="Cantidad de animales en el lote"
                    type="number"
                    min="1"
                    max="1000"
                    step="1"
                    error={errors.cantidad?.message}
                    {...register('cantidad', { valueAsNumber: true })}
                    required
                  />
                  <p className="mt-1 text-xs text-gray-500">
                    Se guarda una sola ficha para el grupo completo; puedes ajustar esta cantidad al
                    editar el lote.
                  </p>
                </div>

                <Select
                  label="Lote Ganadero (Obligatorio)"
                  error={errors.loteId?.message}
                  options={[
                    {
                      value: '',
                      label:
                        lotesGanaderos.length === 0
                          ? 'Sin lotes ganaderos (cree uno primero)'
                          : 'Seleccione un lote ganadero...',
                    },
                    ...lotesGanaderos.map((l) => ({
                      value: String(l.id),
                      label: `${l.nombre} (ID: ${l.id})`,
                    })),
                  ]}
                  {...register('loteId')}
                  required
                />

                <Select
                  label="Tipo de animales del lote"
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
                    } else if (nuevoTipo === 'caprino') {
                      setValue('especie', '');
                      setValue('proposito', 'leche');
                      setValue('raza', RAZAS_POR_PROPOSITO_CAPRINO.leche[0]);
                    } else if (nuevoTipo === 'ovino') {
                      setValue('especie', '');
                      setValue('proposito', 'carne');
                      setValue('raza', RAZAS_POR_PROPOSITO_OVINO.carne[0]);
                    } else if (nuevoTipo === 'avicola' || nuevoTipo === 'oviparo') {
                      const especieInicial = 'gallina';
                      const propositoInicial = 'huevos';
                      setValue('especie', especieInicial);
                      setValue('proposito', propositoInicial);
                      setValue(
                        'raza',
                        RAZAS_POR_ESPECIE_Y_PROPOSITO[especieInicial][propositoInicial]?.[0] ||
                          'Criollo / Mestizo'
                      );
                    } else {
                      setValue('especie', '');
                      setValue('proposito', '');
                      setValue('raza', '');
                    }
                  }}
                  required
                />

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
                  </>
                )}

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

                {watchTipo !== 'bovino' &&
                  watchTipo !== 'porcino' &&
                  watchTipo !== 'caprino' &&
                  watchTipo !== 'ovino' &&
                  !esTipoAvicola(watchTipo) && (
                    <Input
                      label="Raza"
                      error={errors.raza?.message}
                      {...register('raza')}
                      placeholder="Ej: Dorper, Boer, etc."
                      suggestions={Array.from(
                        new Set(ganado.map((g) => g.raza).filter(Boolean) as string[])
                      )}
                      required
                    />
                  )}

                <Input
                  label="Fecha de nacimiento del lote"
                  type="date"
                  error={errors.fechaNacimiento?.message}
                  {...register('fechaNacimiento')}
                  required
                />

                {editingAnimal && (
                  <Select
                    label="Sexo del grupo"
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
                  label="Estado de salud del lote"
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
                    label="Estado del lote"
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
              </div>

              <div>
                <label
                  htmlFor="foto-animal"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Foto del lote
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
                    alt="Vista previa de la foto del lote"
                    className="mt-3 h-36 w-36 rounded-lg border border-gray-200 object-cover"
                  />
                )}
              </div>

              {editingAnimal &&
                (evaluacionBiologicaForm.alertas.length > 0 ||
                  ((esTipoAvicola(watchTipo) ||
                    watchTipo === 'caprino' ||
                    watchTipo === 'ovino') &&
                    Boolean(evaluacionBiologicaForm.etapa))) && (
                  <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg space-y-1">
                    <div className="flex items-center space-x-2 text-amber-800 font-semibold text-sm">
                      <FiAlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0" />
                      <span>
                        Control Biológico de Desarrollo (
                        {evaluacionBiologicaForm.etapa
                          ? `${evaluacionBiologicaForm.etapa} - `
                          : ''}
                        {evaluacionBiologicaForm.edadMeses} meses de edad)
                      </span>
                    </div>
                    {esTipoAvicola(watchTipo) &&
                      'postura' in evaluacionBiologicaForm &&
                      evaluacionBiologicaForm.postura && (
                        <p className="text-xs text-amber-700 pl-7">
                          Etapa de postura: {evaluacionBiologicaForm.postura}
                        </p>
                      )}
                    {evaluacionBiologicaForm.alertas.map((alerta) => (
                      <p
                        key={`${alerta.tipo}-${alerta.mensaje}`}
                        className="text-xs text-amber-700 pl-7"
                      >
                        {alerta.mensaje}
                      </p>
                    ))}
                    <p className="text-[11px] text-amber-600 pl-7 italic">
                      (Nota: Estas alertas son advertencias orientativas para evitar inconsistencias
                      de digitación y no bloquean el guardado).
                    </p>
                  </div>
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
                  {editingAnimal ? 'Actualizar lote' : 'Registrar lote'}
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

export default function GanadoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center min-h-screen bg-gray-50">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
        </div>
      }
    >
      <GanadoContent />
    </Suspense>
  );
}