'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useForm, type FieldPath, type Resolver } from 'react-hook-form';
import { isAxiosError } from 'axios';
import { zodResolver } from '@hookform/resolvers/zod';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Input from '@/components/ui/Input';
import { Select, TextArea } from '@/components/ui/Input';
import { cultivoSchema, CultivoSchemaType } from '@/schemas/cultivoSchema';
import {
  cultivoService,
  type Cultivo,
  type CultivoImagen,
  type Cosecha,
  type HistorialCosechas,
  type CultivoFormData,
} from '@/services/cultivo.service';
import { fincaService, Lote } from '@/services/finca.service';
import { getFincaActivaId, setFincaActivaId } from '@/utils/fincaActiva';
import { FiPlus, FiEdit, FiTrash2, FiSearch, FiEye, FiCamera, FiUpload, FiX, FiHelpCircle } from 'react-icons/fi';
import { format } from 'date-fns';
import { catalogoCultivos, normalizarNombreCultivo, type OpcionCultivo } from '@/data/catalogoCultivos';
import { inventarioService } from '@/services/inventario.service';

const fechaLocalISO = () => {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

type ErrorRespuesta = { message?: string; errors?: { path?: string; param?: string; msg: string }[] };
const mensajeError = (error: unknown, alternativa: string) =>
  isAxiosError<ErrorRespuesta>(error) ? error.response?.data?.message || alternativa : alternativa;

const etiquetaEstadoCultivo: Record<Cultivo['estado'], string> = {
  siembra: 'Siembra',
  crecimiento: 'Crecimiento',
  floracion: 'Floración',
  cosecha: 'Cosecha',
  completado: 'Completado',
};

const estadosSiguientes = (cultivo: Cultivo): Cultivo['estado'][] => {
  if (cultivo.estado === 'cosecha' && (cultivo.cosechas || []).some((cosecha) => cosecha.estado === 'en_curso')) return [];
  if (cultivo.tipoCosecha === 'multiple') {
    const mapa: Partial<Record<Cultivo['estado'], Cultivo['estado'][]>> = {
      siembra: ['crecimiento'],
      crecimiento: ['floracion'],
      floracion: ['cosecha'],
      cosecha: ['floracion', 'completado'],
    };
    return mapa[cultivo.estado] || [];
  }
  const mapa: Partial<Record<Cultivo['estado'], Cultivo['estado'][]>> = {
    siembra: ['crecimiento'],
    crecimiento: ['floracion'],
    floracion: ['cosecha'],
    cosecha: ['completado'],
  };
  return mapa[cultivo.estado] || [];
};

export function CultivosScreen({ cultivoIdOverride }: { cultivoIdOverride?: number } = {}) {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const paramFincaId = searchParams.get('fincaId');
  const cultivoIdPagina = cultivoIdOverride ?? null;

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
    setFincaIdActual(resolverFincaId());
  }, [resolverFincaId]);

  // Redirección de seguridad según rol y área para cultivos
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push('/login');
        return;
      }

      const isAdmin = user.tipo === 'administrador';
      const isCultivos = user.area === 'cultivos' || user.area === 'agricultura';

      if (!isAdmin && !isCultivos) {
        router.push('/dashboard');
      }
    }
  }, [user, authLoading, router]);

  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [cultivosRegistrados, setCultivosRegistrados] = useState<Cultivo[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [inventarioLotesLoading, setInventarioLotesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const resolverConfirmacion = useRef<((aceptada: boolean) => void) | null>(null);
  const [aviso, setAviso] = useState('');
  const confirmar = (mensaje: string) => new Promise<boolean>((resolve) => {
    resolverConfirmacion.current = resolve;
    setConfirmacion(mensaje);
  });
  const responderConfirmacion = (aceptada: boolean) => {
    resolverConfirmacion.current?.(aceptada);
    resolverConfirmacion.current = null;
    setConfirmacion(null);
  };
  useEffect(() => {
    if (!aviso) return;
    const timer = window.setTimeout(() => setAviso(''), 7000);
    return () => window.clearTimeout(timer);
  }, [aviso]);
  const [editingCultivo, setEditingCultivo] = useState<Cultivo | null>(null);
  const [search, setSearch] = useState('');
  const [busquedaPlanta, setBusquedaPlanta] = useState('');
  const [plantaOpcionesAbiertas, setPlantaOpcionesAbiertas] = useState(false);
  const [seleccionCatalogo, setSeleccionCatalogo] = useState<OpcionCultivo | null>(null);
  const [productoDraft, setProductoDraft] = useState({ nombre: '', nuevoNombre: '', cosechaId: '', tipo: 'fertilizante' as 'semilla' | 'fertilizante' | 'insecticida' | 'fungicida' | 'herbicida' | 'otro', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
  const [insumosInventario, setInsumosInventario] = useState<Array<{ id: number; nombre: string; categoria: string; unidad: string; existencia: number; valorEstimado: number }>>([]);
  const productoInventarioSeleccionado = insumosInventario.find((item) => String(item.id) === productoDraft.nombre);
  const [pendingImages, setPendingImages] = useState<{ file: File; titulo: string; descripcion: string; etapa: CultivoImagen['etapa']; preview: string }[]>([]);
  const [albumCultivo, setAlbumCultivo] = useState<Cultivo | null>(null);
  const [albumImages, setAlbumImages] = useState<(CultivoImagen & { url?: string })[]>([]);
  const [portadasCultivo, setPortadasCultivo] = useState<Record<number, string>>({});
  const [imagenesPortada, setImagenesPortada] = useState<Record<number, string>>({});
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumEtapa, setAlbumEtapa] = useState<CultivoImagen['etapa']>('siembra');
  const [albumAgregarAbierto, setAlbumAgregarAbierto] = useState(false);
  const [albumArchivo, setAlbumArchivo] = useState<File | null>(null);
  const [albumVistaPrevia, setAlbumVistaPrevia] = useState('');
  const [albumTitulo, setAlbumTitulo] = useState('');
  const [albumDescripcion, setAlbumDescripcion] = useState('');
  const [albumNuevaEtapa, setAlbumNuevaEtapa] = useState<CultivoImagen['etapa'] | ''>('');
  const [albumGuardando, setAlbumGuardando] = useState(false);
  const [albumError, setAlbumError] = useState('');
  const [historialCosechas, setHistorialCosechas] = useState<HistorialCosechas | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialDetalleAbierto, setHistorialDetalleAbierto] = useState(false);
  const [detalleCultivo, setDetalleCultivo] = useState<Cultivo | null>(null);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [cosechaActualizada, setCosechaActualizada] = useState<Record<number, { rendimiento: string; unidadRendimiento: string; observaciones: string }>>({});
  const [fechaInicioCosecha, setFechaInicioCosecha] = useState(fechaLocalISO());
  const [registrarCosechaAbierto, setRegistrarCosechaAbierto] = useState(false);
  const [cerrarCosechaId, setCerrarCosechaId] = useState<number | null>(null);
  const enfocarCierre = useCallback((form: HTMLFormElement | null) => {
    if (form) {
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.focus({ preventScroll: true });
    }
  }, []);
  const [cierreCosecha, setCierreCosecha] = useState({
    fechaCulminacion: fechaLocalISO(),
    unidadRendimiento: 'kg',
  });
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraParaAlbum, setCameraParaAlbum] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState('');
  const cameraVideo = useRef<HTMLVideoElement>(null);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!cameraOpen) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Este navegador no permite abrir la cámara en esta dirección. Usa localhost o HTTPS y concede el permiso de cámara.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        setCameraStream(stream);
      } catch (error) {
        console.error('No se pudo iniciar la cámara:', error);
        setCameraError('No se pudo abrir la cámara. Revisa el permiso del navegador y vuelve a intentarlo.');
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    };
  }, [cameraOpen]);

  useEffect(() => {
    if (cameraVideo.current && cameraStream) {
      cameraVideo.current.srcObject = cameraStream;
      void cameraVideo.current.play().catch(() => {});
    }
  }, [cameraStream]);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CultivoSchemaType, unknown, CultivoSchemaType>({
    resolver: zodResolver(cultivoSchema) as unknown as Resolver<CultivoSchemaType>,
    defaultValues: {
      nombre: '',
      tipo: 'vegetal',
      tipoCosecha: 'unica',
      tipoPlanta: '',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      cantidadPlantas: undefined,
      observaciones: '',
    },
  });
  const nombreObservado = watch('nombre');
  const tipoPlantaObservado = watch('tipoPlanta');

  const candidatosCultivo = (catalogoCultivos.find((categoria) => categoria.id === tipoPlantaObservado)?.cultivos || [])
    .filter((opcion) => normalizarNombreCultivo(opcion.nombre).includes(normalizarNombreCultivo(busquedaPlanta)));
  const lotesOcupados = [...cultivosRegistrados, ...(detalleCultivo ? [detalleCultivo] : [])]
    .filter((cultivo) => cultivo.id !== editingCultivo?.id)
    .map((cultivo) => cultivo.loteId ?? cultivo.lote?.id)
    .filter((loteId): loteId is number => typeof loteId === 'number');
  const lotesDisponibles = lotes.filter((lote) => lote.tipo === 'agricultura'
    && (!lotesOcupados.includes(lote.id) || lote.id === editingCultivo?.loteId || lote.id === editingCultivo?.lote?.id));

  useEffect(() => {
    if (editingCultivo) return;
    if (tipoPlantaObservado === 'otro') {
      setSeleccionCatalogo(null);
      setBusquedaPlanta('');
      setPlantaOpcionesAbiertas(false);
      setValue('nombre', '');
      return;
    }
    setSeleccionCatalogo(null);
    setBusquedaPlanta('');
    setPlantaOpcionesAbiertas(false);
    setValue('nombre', '');
    const tipoCultivo = tipoPlantaObservado as CultivoSchemaType['tipo'];
    if (tipoPlantaObservado) setValue('tipo', tipoCultivo);
  }, [tipoPlantaObservado, setValue, editingCultivo]);

  useEffect(() => {
    if (seleccionCatalogo) setValue('tipoCosecha', seleccionCatalogo.tipoCosecha);
  }, [seleccionCatalogo, setValue]);

  useEffect(() => {
    const nombre = String(nombreObservado || '').trim();
    if (!modalOpen || editingCultivo || nombre.length < 3) {
      setHistorialCosechas(null);
      setHistorialLoading(false);
      setHistorialDetalleAbierto(false);
      return;
    }

    let cancelado = false;
    const temporizador = setTimeout(() => {
      setHistorialLoading(true);
      cultivoService.getHarvestHistory(nombre, fincaIdActual)
        .then((response) => {
          if (!cancelado) setHistorialCosechas(response.data);
        })
        .catch((error) => {
          console.error('Error consultando cosechas anteriores:', error);
          if (!cancelado) setHistorialCosechas(null);
        })
        .finally(() => {
          if (!cancelado) setHistorialLoading(false);
        });
    }, 350);

    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [modalOpen, editingCultivo, nombreObservado, fincaIdActual]);

  const fetchCultivos = useCallback(async () => {
    try {
      const response = await cultivoService.getAll(search, fincaIdActual);
      if (response.success) {
        setCultivos(response.data);
        void cargarPortadas(response.data);
      }
    } catch (error) {
      console.error('Error fetching cultivos:', error);
    } finally {
      setLoading(false);
    }
  }, [search, fincaIdActual]);

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'cultivos' || user.area === 'agricultura')) {
      setInventarioLotesLoading(true);
      Promise.all([fincaService.getLotes(fincaIdActual ?? undefined), cultivoService.getAll(undefined, fincaIdActual)])
        .then(([lotesResponse, cultivosResponse]) => {
          if (lotesResponse.success) setLotes(lotesResponse.data.filter((l: Lote) => l.tipo === 'agricultura'));
          if (cultivosResponse.success) setCultivosRegistrados(cultivosResponse.data);
        })
        .catch(console.error)
        .finally(() => setInventarioLotesLoading(false));
    }
  }, [authLoading, user, fincaIdActual]);

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'cultivos' || user.area === 'agricultura') && !cultivoIdPagina) {
      const delayDebounceFn = setTimeout(() => {
        fetchCultivos();
      }, 300);

      return () => clearTimeout(delayDebounceFn);
    }
  }, [search, authLoading, user, cultivoIdPagina, fetchCultivos]);

  useEffect(() => {
    if (!authLoading && user && cultivoIdPagina && Number.isInteger(cultivoIdPagina) && cultivoIdPagina > 0) {
      void abrirDetalleCultivo(cultivoIdPagina);
    } else if (!authLoading && cultivoIdPagina) {
      router.replace('/cultivos');
    }
  }, [authLoading, user, cultivoIdPagina, router]);

  const onSubmit = async (data: CultivoSchemaType) => {
    try {
      if (editingCultivo?.estado === 'completado') {
        setError('root.server', { type: 'server', message: 'El cultivo está completado y solo se permite consultar su información.' });
        return;
      }
      const nombreSeleccionado = seleccionCatalogo?.nombre || (tipoPlantaObservado === 'otro' ? String(data.nombre || '').trim() : '');
      const tipoCultivoElegido = (tipoPlantaObservado === 'otro' ? 'otro' : tipoPlantaObservado) as Cultivo['tipo'];
      if (!editingCultivo && !nombreSeleccionado) {
        setAviso('Selecciona un cultivo de los resultados de búsqueda. Para una planta nueva, elige “Otro” y escribe su nombre.');
        return;
      }
      if (!editingCultivo && historialLoading) {
        setError('root.server', { type: 'server', message: 'Espera a que termine la revisión del historial antes de registrar el cultivo.' });
        return;
      }
      if (!Number.isInteger(data.cantidadPlantas) || data.cantidadPlantas < (editingCultivo ? 0 : 1)) {
        setError('cantidadPlantas', { type: 'validate', message: 'Al registrar un cultivo debe haber al menos una planta sembrada.' });
        return;
      }
      if (pendingImages.length && !await confirmar(`Se agregarán ${pendingImages.length} imagen(es) al álbum del cultivo. Después de subirlas no se podrán borrar. ¿Continuar?`)) return;
      const payload = editingCultivo ? {
        fechaCosechaEstimada: data.fechaCosechaEstimada || null,
        estado: data.estado,
        observaciones: data.observaciones?.trim() || '',
        cantidadPlantas: Number(data.cantidadPlantas),
      } : {
        ...data,
        nombre: nombreSeleccionado,
        tipo: tipoCultivoElegido,
        tipoCosecha: seleccionCatalogo?.tipoCosecha || data.tipoCosecha,
        observaciones: data.observaciones?.trim() || '',
        fechaCosechaEstimada: data.fechaCosechaEstimada || null,
        cantidadPlantas: Number(data.cantidadPlantas),
      };

      let cultivoId: number;
      if (editingCultivo) {
        await cultivoService.update(editingCultivo.id, payload, fincaIdActual);
        cultivoId = editingCultivo.id;
        setCultivosRegistrados((actuales) => actuales.map((cultivo) => cultivo.id === editingCultivo.id
          ? { ...cultivo, ...payload, loteId: editingCultivo.loteId }
          : cultivo));
      } else {
        const response = await cultivoService.create(payload as CultivoFormData, fincaIdActual);
        cultivoId = response.data.id;
        setCultivosRegistrados((actuales) => [...actuales, response.data]);
      }
      const failedImages: typeof pendingImages = [];
      for (let index = 0; index < pendingImages.length; index += 1) {
        const image = pendingImages[index];
        try {
          if (!image.titulo.trim()) throw new Error('Cada imagen necesita un título.');
          await cultivoService.addImage(cultivoId, image.file, image.titulo.trim(), image.descripcion.trim(), image.etapa, fincaIdActual);
          URL.revokeObjectURL(image.preview);
        } catch (error) {
          failedImages.push(...pendingImages.slice(index));
          setPendingImages(failedImages);
          throw error;
        }
      }
      if (cultivoIdPagina) await cargarDetalleCultivo(cultivoIdPagina);
      fetchCultivos();
      handleCloseModal();
    } catch (error) {
      const responseData = isAxiosError<ErrorRespuesta>(error) ? error.response?.data : undefined;
      const fieldMap: Record<string, FieldPath<CultivoSchemaType>> = {
        nombre: 'nombre', tipo: 'tipo', tipoCosecha: 'tipoCosecha', loteId: 'loteId',
        fechaSiembra: 'fechaSiembra', fechaCosechaEstimada: 'fechaCosechaEstimada',
        estado: 'estado', area: 'loteId', unidad: 'loteId',
      };
      let erroresAsignados = 0;
      for (const validationError of responseData?.errors || []) {
        const campo = fieldMap[validationError.path || validationError.param || ''];
        if (campo) {
          setError(campo, { type: 'server', message: validationError.msg });
          erroresAsignados += 1;
        }
      }
      const apiMessage = responseData?.message;
      if (!erroresAsignados && apiMessage) {
        const mensaje = String(apiMessage);
        const destino = /lote|área|area|unidad/i.test(mensaje) ? 'loteId'
          : /fecha de siembra/i.test(mensaje) ? 'fechaSiembra'
            : /nombre|cultivo/i.test(mensaje) ? 'nombre' : null;
        if (destino) {
          setError(destino, { type: 'server', message: mensaje });
          erroresAsignados += 1;
        }
      }
      if (!erroresAsignados) {
        setError('root.server', {
          type: 'server',
          message: apiMessage || 'No se pudo guardar el cultivo o alguna imagen. Revisa tu conexión e inténtalo de nuevo.',
        });
      }
    }
  };

  const addPendingFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    const accepted = Array.from(files).filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024);
    if (accepted.length !== files.length) setAviso('Solo se permiten imágenes JPG, PNG o WebP de hasta 5 MB cada una.');
    setPendingImages((current) => [...current, ...accepted.map((file) => ({
      file,
      titulo: file.name.replace(/\.[^.]+$/, '').slice(0, 150),
      descripcion: '',
      etapa: 'siembra' as const,
      preview: URL.createObjectURL(file),
    }))]);
  };

  const capturePhoto = () => {
    const video = cameraVideo.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('La cámara todavía está iniciando. Espera un momento e inténtalo otra vez.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setCameraError('No se pudo preparar la imagen capturada.');
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError('No se pudo procesar la foto. Inténtalo otra vez.');
        return;
      }
      const filename = `foto-cultivo-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
      const photo = new File([blob], filename, { type: 'image/jpeg' });
      if (cameraParaAlbum) seleccionarArchivoAlbum(photo);
      else addPendingFiles([photo]);
      setCameraOpen(false);
      setCameraError('');
    }, 'image/jpeg', 0.92);
  };

  const cargarDetalleCultivo = async (cultivoId: number) => {
    setDetalleLoading(true);
    try {
      const response = await cultivoService.getById(cultivoId, fincaIdActual);
      setDetalleCultivo(response.data);
      return response.data as Cultivo;
    } catch (error) {
      console.error('Error cargando detalle del cultivo:', error);
      setAviso('No se pudo cargar el detalle del cultivo.');
      return null;
    } finally {
      setDetalleLoading(false);
    }
  };

  const abrirDetalleCultivo = async (cultivoId: number) => {
    setCosechaActualizada({});
    setDetalleCultivo(null);
    setRegistrarCosechaAbierto(false);
    setCerrarCosechaId(null);
    const cultivo = await cargarDetalleCultivo(cultivoId);
    if (cultivo) {
      await cargarPortadas([cultivo]);
      try {
        const inventario = await inventarioService.getInventarios(fincaIdActual);
        setInsumosInventario(inventario.data?.insumos || []);
      } catch (error) {
        console.error('No se pudo cargar el inventario de insumos:', error);
        setInsumosInventario([]);
      }
    }
  };


  const cerrarDetalleCultivo = () => {
    setCosechaActualizada({});
    setDetalleCultivo(null);
    setRegistrarCosechaAbierto(false);
    setCerrarCosechaId(null);
  };

  const volverALista = () => {
    router.push('/cultivos');
  };

  const iniciarCosecha = async () => {
    if (!detalleCultivo) return;
    if (detalleCultivo.estado !== 'cosecha') {
      setAviso('Solo puedes registrar una cosecha cuando el cultivo está en estado Cosecha.');
      return;
    }
    try {
      await cultivoService.startHarvest(detalleCultivo.id, fechaInicioCosecha, fincaIdActual);
      setRegistrarCosechaAbierto(false);
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
    } catch (error) {
      setAviso(mensajeError(error, 'No se pudo registrar la cosecha.'));
    }
  };

  const prepararCierreCosecha = (cosecha: Cosecha) => {
    setCierreCosecha({
      fechaCulminacion: fechaLocalISO(),
      unidadRendimiento: cosecha.unidadRendimiento || 'kg',
    });
    setCerrarCosechaId(cosecha.id);
  };

  const actualizarCampoSeguimiento = (cosechaId: number, campo: 'rendimiento' | 'unidadRendimiento' | 'observaciones', valor: string) => {
    setCosechaActualizada((actual) => {
      const cosecha = detalleCultivo?.cosechas?.find((item) => item.id === cosechaId);
      const previo = actual[cosechaId] || {
        rendimiento: '',
        unidadRendimiento: cosecha?.unidadRendimiento || 'kg',
        observaciones: '',
      };
      return { ...actual, [cosechaId]: { ...previo, [campo]: valor } };
    });
  };

  const culminarCosecha = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detalleCultivo || cerrarCosechaId === null) return;
    if (!await confirmar('Se marcará esta cosecha como culminada y quedarán registrados su rendimiento y los gastos asociados. ¿Continuar?')) return;
    try {
      const cosechaCierre = detalleCultivo.cosechas?.find((cosecha) => cosecha.id === cerrarCosechaId);
      await cultivoService.requestHarvestClosure(cerrarCosechaId, {
        fechaCulminacion: cierreCosecha.fechaCulminacion,
        unidadRendimiento: cosechaCierre?.unidadRendimiento || cierreCosecha.unidadRendimiento,
      }, fincaIdActual);
      setCerrarCosechaId(null);
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
      await actualizarHistorialVisible(detalleCultivo.nombre);
    } catch (error) {
      setAviso(mensajeError(error, 'No se pudo culminar la cosecha.'));
    }
  };

  const openAlbum = async (cultivo: Cultivo) => {
    if (cultivoIdPagina && cultivo.id !== cultivoIdPagina) router.push(`/cultivos/${cultivo.id}`);
    setAlbumCultivo(cultivo);
    setAlbumImages([]);
    setAlbumEtapa('siembra');
    setAlbumAgregarAbierto(false);
    setAlbumLoading(true);
    try {
      const response = await cultivoService.getImages(cultivo.id, fincaIdActual);
      const imagesWithUrls = await Promise.all(response.data.map(async (image) => ({
        ...image,
        url: await cultivoService.getImageUrl(image.id, fincaIdActual),
      })));
      setAlbumImages(imagesWithUrls);
    } catch (error) {
      console.error('Error cargando el álbum:', error);
      setAviso('No se pudo cargar el álbum de este cultivo.');
    } finally {
      setAlbumLoading(false);
    }
  };

  const cargarPortadas = async (items: Cultivo[]) => {
    const imagenes = await Promise.all(items.map(async (cultivo) => {
      try {
        const response = await cultivoService.getImages(cultivo.id, fincaIdActual);
        const imagenSeleccionada = response.data.find((image) => image.id === cultivo.portadaImagenId) || response.data[0];
        if (!imagenSeleccionada) return null;
        const url = await cultivoService.getImageUrl(imagenSeleccionada.id, fincaIdActual);
        return { cultivoId: cultivo.id, imageId: String(imagenSeleccionada.id), url };
      } catch (error) {
        console.error(`No se pudo cargar la portada del cultivo ${cultivo.id}:`, error);
        return null;
      }
    }));
    const nuevasPortadas: Record<number, string> = {};
    const nuevosIds: Record<number, string> = {};
    imagenes.forEach((portada) => {
      if (!portada) return;
      nuevasPortadas[portada.cultivoId] = portada.url;
      nuevosIds[portada.cultivoId] = portada.imageId;
    });
    const idsVisibles = new Set(items.map((cultivo) => cultivo.id));
    Object.entries(portadasCultivo).forEach(([cultivoId, url]) => {
      if (url && (!idsVisibles.has(Number(cultivoId)) || url !== nuevasPortadas[Number(cultivoId)])) URL.revokeObjectURL(url);
    });
    setPortadasCultivo(() => {
      return nuevasPortadas;
    });
    setImagenesPortada(nuevosIds);
  };

  const seleccionarPortada = async (cultivo: Cultivo, imagenSeleccionada: CultivoImagen) => {
    try {
      await cultivoService.setCoverImage(cultivo.id, imagenSeleccionada.id, fincaIdActual);
      const url = await cultivoService.getImageUrl(imagenSeleccionada.id, fincaIdActual);
      setPortadasCultivo((actuales) => {
        const anterior = actuales[cultivo.id];
        if (anterior) URL.revokeObjectURL(anterior);
        return { ...actuales, [cultivo.id]: url };
      });
      setImagenesPortada((actuales) => ({ ...actuales, [cultivo.id]: String(imagenSeleccionada.id) }));
      setCultivos((actuales) => actuales.map((item) => item.id === cultivo.id ? { ...item, portadaImagenId: imagenSeleccionada.id } : item));
      setCultivosRegistrados((actuales) => actuales.map((item) => item.id === cultivo.id ? { ...item, portadaImagenId: imagenSeleccionada.id } : item));
      setDetalleCultivo((actual) => actual?.id === cultivo.id ? { ...actual, portadaImagenId: imagenSeleccionada.id } : actual);
    } catch (error) {
      console.error('No se pudo seleccionar la portada:', error);
      setAviso('No se pudo cambiar la portada del cultivo.');
    }
  };

  const handleDelete = async (id: number) => {
    if (await confirmar('¿Quieres eliminar este cultivo? Esta acción no se puede deshacer.')) {
      try {
        await cultivoService.delete(id, fincaIdActual);
        if (cultivoIdPagina === id) {
          router.push('/cultivos');
          return;
        }
        fetchCultivos();
      } catch (error) {
        console.error('Error deleting cultivo:', error);
        setAviso(mensajeError(error, 'No se pudo eliminar el cultivo. Inténtalo de nuevo.'));
      }
    }
  };

  const handleEdit = (cultivo: Cultivo) => {
    if (cultivo.estado === 'completado') return;
    pendingImages.forEach((image) => URL.revokeObjectURL(image.preview));
    setPendingImages([]);
    setEditingCultivo(cultivo);
    setPlantaOpcionesAbiertas(false);
    const categoria = catalogoCultivos.find((item) => item.id === cultivo.tipo);
    const opcion = categoria?.cultivos.find((item) => normalizarNombreCultivo(item.nombre) === normalizarNombreCultivo(cultivo.nombre)) || null;
    setSeleccionCatalogo(opcion);
    setBusquedaPlanta(cultivo.nombre);
    reset({
      nombre: cultivo.nombre,
      tipo: cultivo.tipo,
      tipoCosecha: cultivo.tipoCosecha || 'unica',
      tipoPlanta: catalogoCultivos.some((categoria) => categoria.id === cultivo.tipo) ? cultivo.tipo : 'otro',
      loteId: cultivo.loteId || undefined,
      fechaSiembra: cultivo.fechaSiembra ? cultivo.fechaSiembra.split('T')[0] : '',
      fechaCosechaEstimada: cultivo.fechaCosechaEstimada ? cultivo.fechaCosechaEstimada.split('T')[0] : '',
      cantidadPlantas: cultivo.cantidadPlantas ?? undefined,
      estado: cultivo.estado,
      observaciones: cultivo.observaciones || '',
    });
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    pendingImages.forEach((image) => URL.revokeObjectURL(image.preview));
    setPendingImages([]);
    setModalOpen(false);
    setEditingCultivo(null);
    setSeleccionCatalogo(null);
    setBusquedaPlanta('');
    setPlantaOpcionesAbiertas(false);
    reset({
      nombre: '',
      tipo: 'vegetal',
      tipoCosecha: 'unica',
      tipoPlanta: '',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      cantidadPlantas: undefined,
      observaciones: '',
    });
  };

  const iniciarNuevoCultivo = () => {
    setEditingCultivo(null);
    setSeleccionCatalogo(null);
    setBusquedaPlanta('');
    setPlantaOpcionesAbiertas(false);
    pendingImages.forEach((image) => URL.revokeObjectURL(image.preview));
    setPendingImages([]);
    reset({
      nombre: '', tipo: 'vegetal', tipoCosecha: 'unica', tipoPlanta: '',
      loteId: undefined, fechaSiembra: '',
      estado: 'siembra', fechaCosechaEstimada: '', cantidadPlantas: undefined, observaciones: '',
    });
    setModalOpen(true);
  };

  const closeAlbum = () => {
    albumImages.forEach((image) => image.url && URL.revokeObjectURL(image.url));
    if (albumVistaPrevia) URL.revokeObjectURL(albumVistaPrevia);
    setAlbumImages([]);
    setAlbumCultivo(null);
    setAlbumAgregarAbierto(false);
    setAlbumArchivo(null);
    setAlbumVistaPrevia('');
    setAlbumTitulo('');
    setAlbumDescripcion('');
    setAlbumNuevaEtapa('');
    setAlbumError('');
  };

  const seleccionarArchivoAlbum = (archivo: File | null) => {
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type) || archivo.size > 5 * 1024 * 1024) {
      if (albumVistaPrevia) URL.revokeObjectURL(albumVistaPrevia);
      setAlbumArchivo(null);
      setAlbumVistaPrevia('');
      setAlbumError('Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.');
      return;
    }
    if (albumVistaPrevia) URL.revokeObjectURL(albumVistaPrevia);
    setAlbumArchivo(archivo);
    setAlbumVistaPrevia(URL.createObjectURL(archivo));
    setAlbumTitulo((actual) => actual || archivo.name.replace(/\.[^.]+$/, '').slice(0, 150));
    setAlbumError('');
  };

  const crearImagenAlbum = async () => {
    if (!albumCultivo || !albumArchivo) {
      setAlbumError('Selecciona o toma una imagen antes de crearla.');
      return;
    }
    if (!albumTitulo.trim()) {
      setAlbumError('Escribe un título para la imagen.');
      return;
    }
    if (!albumNuevaEtapa) {
      setAlbumError('Selecciona la etapa a la que pertenece la imagen.');
      return;
    }
    const etapaLabel = etapasAlbum.find((etapa) => etapa.id === albumNuevaEtapa)?.label || albumNuevaEtapa;
    if (!await confirmar(`Se agregará esta imagen al álbum en la etapa “${etapaLabel}”. Después de subirla no se podrá borrar. ¿Deseas continuar?`)) return;

    setAlbumGuardando(true);
    setAlbumError('');
    try {
      const response = await cultivoService.addImage(albumCultivo.id, albumArchivo, albumTitulo.trim(), albumDescripcion.trim(), albumNuevaEtapa, fincaIdActual);
      let urlImagen: string;
      try {
        urlImagen = await cultivoService.getImageUrl(response.data.id, fincaIdActual);
      } catch {
        urlImagen = URL.createObjectURL(albumArchivo);
      }
      const nuevaImagen = { ...response.data, url: urlImagen };
      setAlbumImages((actuales) => [nuevaImagen, ...actuales]);
      setAlbumEtapa(albumNuevaEtapa);
      const cultivoActualizado = { ...albumCultivo, portadaImagenId: albumCultivo.portadaImagenId || response.data.id };
      setAlbumCultivo(cultivoActualizado);
      if (albumVistaPrevia) URL.revokeObjectURL(albumVistaPrevia);
      setAlbumArchivo(null);
      setAlbumVistaPrevia('');
      setAlbumTitulo('');
      setAlbumDescripcion('');
      setAlbumNuevaEtapa('');
      setAlbumAgregarAbierto(false);
      await cargarPortadas([cultivoActualizado]);
    } catch (error) {
      setAlbumError(mensajeError(error, 'No se pudo agregar la imagen al álbum.'));
    } finally {
      setAlbumGuardando(false);
    }
  };

  const etapasAlbum: { id: CultivoImagen['etapa']; label: string }[] = [
    { id: 'siembra', label: 'Siembra' },
    { id: 'crecimiento', label: 'Crecimiento' },
    { id: 'cosecha', label: 'Cosecha' },
  ];

  const registrarProductoCosecha = async () => {
    if (!detalleCultivo) return;
    if (detalleCultivo.estado === 'completado') {
      setAviso('El cultivo está completado y solo se permite consultar su información.');
      return;
    }
    const producto = insumosInventario.find((item) => String(item.id) === productoDraft.nombre);
    if (!producto || productoDraft.cantidad === '') {
      setAviso('Selecciona un producto del inventario e indica la cantidad utilizada.');
      return;
    }
    const cosechaId = productoDraft.cosechaId ? Number(productoDraft.cosechaId) : undefined;
    if (cosechaId && detalleCultivo.estado !== 'cosecha') {
      setAviso('Solo puedes asociar un gasto a una cosecha cuando el cultivo está en estado Cosecha.');
      return;
    }
    try {
      const resultado = await inventarioService.consumirEnCultivo({
        cultivoId: detalleCultivo.id,
        cosechaId,
        productoInventarioId: producto.id,
        cantidad: Number(productoDraft.cantidad),
        unidad: producto.unidad,
        fecha: productoDraft.fecha,
        observaciones: productoDraft.observaciones.trim(),
      }, fincaIdActual);
      setProductoDraft({ nombre: '', nuevoNombre: '', cosechaId: '', tipo: 'fertilizante', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
      const inventario = await inventarioService.getInventarios(fincaIdActual);
      setInsumosInventario(inventario.data?.insumos || []);
      await cargarDetalleCultivo(detalleCultivo.id);
      setAviso(`Consumo registrado. Costo asignado al lote: $${Number(resultado.data.costo).toFixed(2)}. Existencia restante: ${resultado.data.existenciaRestante} ${producto.unidad}.`);
    } catch (error) {
      setAviso(mensajeError(error, 'No se pudo registrar el costo del producto en el cultivo.'));
    }
  };

  const guardarSeguimientoCosecha = async (cosecha: Cosecha, notificar = true) => {
    if (!detalleCultivo) return;
    if (detalleCultivo.estado !== 'cosecha' || cosecha.estado !== 'en_curso') return false;
    const seguimiento = cosechaActualizada[cosecha.id];
    const cantidadTexto = seguimiento?.rendimiento?.trim() || '';
    const observaciones = seguimiento?.observaciones?.trim() || '';
    if (!cantidadTexto && !observaciones) return true;
    try {
      const resultado = await cultivoService.updateHarvest(cosecha.id, {
        rendimiento: cantidadTexto ? Number(cantidadTexto) : 0,
        unidadRendimiento: seguimiento?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg',
        observaciones,
      }, fincaIdActual);
      await cargarDetalleCultivo(detalleCultivo.id);
      setCosechaActualizada((actual) => { const { [cosecha.id]: _, ...resto } = actual; return resto; });
      if (notificar) setAviso(resultado.message || 'Seguimiento registrado y sumado al total de la cosecha.');
      return true;
    } catch (error) {
      setAviso(mensajeError(error, 'No se pudo guardar el seguimiento.'));
      return false;
    }
  };

  const actualizarHistorialVisible = async (nombre: string) => {
    const nombreBuscado = nombre.trim();
    if (nombreBuscado.length < 3) return;
    try {
      const historial = await cultivoService.getHarvestHistory(nombreBuscado, fincaIdActual);
      setHistorialCosechas(historial.data);
    } catch (error) {
      console.error('Error actualizando el historial de cosechas:', error);
    }
  };

  // Pantalla de carga mientras valida permisos
  if (authLoading || (!user || (user.tipo !== 'administrador' && user.area !== 'cultivos' && user.area !== 'agricultura'))) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        {cultivoIdPagina ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button type="button" variant="secondary" onClick={volverALista}>← Volver a cultivos</Button>
              {detalleCultivo && <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" icon={<FiHelpCircle />} onClick={() => setAyudaAbierta(true)}>Ayuda</Button>
                <Button type="button" variant="secondary" onClick={() => void openAlbum(detalleCultivo)}><FiEye /><span className="ml-2">Álbum</span></Button>
                {detalleCultivo.estado !== 'completado' && <Button type="button" variant="secondary" onClick={() => handleEdit(detalleCultivo)}><FiEdit /><span className="ml-2">Editar</span></Button>}
                <Button type="button" variant="danger" onClick={() => void handleDelete(detalleCultivo.id)}><FiTrash2 /><span className="ml-2">Eliminar</span></Button>
              </div>}
            </div>
            <Card title={detalleCultivo ? `Cultivo: ${detalleCultivo.nombre}` : 'Detalle del cultivo'}>
              {detalleLoading || !detalleCultivo ? (
                <div className="py-10 text-center text-gray-500">Cargando detalle...</div>
              ) : (
                <div className="space-y-6">
                  <section className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-4 text-sm sm:grid-cols-2">
                    <p><strong>Lote:</strong> {detalleCultivo.lote?.nombre || 'Sin lote'}</p>
                    <p><strong>Tipo:</strong> {detalleCultivo.tipo.charAt(0).toLocaleUpperCase('es') + detalleCultivo.tipo.slice(1)}</p>
                    <p><strong>Siembra:</strong> {format(new Date(`${detalleCultivo.fechaSiembra}T00:00:00`), 'dd/MM/yyyy')}</p>
                    <p><strong>Modalidad:</strong> {detalleCultivo.tipoCosecha === 'multiple' ? 'Cosechas múltiples' : 'Cosecha única'}</p>
                    <p><strong>Estado del cultivo:</strong> {detalleCultivo.estado.charAt(0).toLocaleUpperCase('es') + detalleCultivo.estado.slice(1)}</p>
                    <p><strong>Plantas actuales:</strong> {detalleCultivo.cantidadPlantas ?? 'Cantidad pendiente de registrar'}</p>
                    <p><strong>Área:</strong> {Number(detalleCultivo.area).toLocaleString('es-EC', { maximumFractionDigits: 2 })} {detalleCultivo.unidad.charAt(0).toLocaleUpperCase('es') + detalleCultivo.unidad.slice(1)}</p>
                  </section>
                  {portadasCultivo[detalleCultivo.id] && <img src={portadasCultivo[detalleCultivo.id]} alt={`Portada de ${detalleCultivo.nombre}`} className="max-h-96 w-full rounded-xl object-cover" />}
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><h3 className="text-lg font-semibold text-gray-900">Cosechas</h3><p className="text-sm text-gray-500">Registra el rendimiento y los gastos de cada cosecha.</p></div>
                      {detalleCultivo.estado === 'cosecha' && (detalleCultivo.tipoCosecha === 'multiple' || !(detalleCultivo.cosechas || []).length) && !(detalleCultivo.cosechas || []).some((cosecha) => cosecha.estado === 'en_curso') && !registrarCosechaAbierto && <Button type="button" size="sm" onClick={() => { setFechaInicioCosecha(fechaLocalISO()); setRegistrarCosechaAbierto(true); }}>Registrar cosecha</Button>}
                    </div>
                    {registrarCosechaAbierto && <form className="formulario-cosecha flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-end" onSubmit={(event) => { event.preventDefault(); void iniciarCosecha(); }}><div className="min-w-0 flex-1"><Input label="Fecha de inicio" type="date" value={fechaInicioCosecha} onChange={(event) => setFechaInicioCosecha(event.target.value)} required /></div><div className="flex shrink-0 flex-wrap gap-2"><Button type="submit" size="sm" className="min-w-36 whitespace-nowrap">Iniciar cosecha</Button><Button type="button" size="sm" variant="secondary" onClick={() => setRegistrarCosechaAbierto(false)}>Cancelar</Button></div></form>}
                    {(detalleCultivo.cosechas || []).length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">Aún no hay cosechas registradas.</p> : <div className="space-y-3">{(detalleCultivo.cosechas || []).map((cosecha) => {
                      const seguimientos = cosecha.registros || [];
                      return <article key={cosecha.id} className="rounded-lg border border-gray-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-semibold">Cosecha iniciada el {format(new Date(`${cosecha.fechaInicio}T00:00:00`), 'dd/MM/yyyy')}</h4><p className="text-sm text-gray-500">Estado: {cosecha.estado === 'culminada' ? 'Culminada' : 'En curso'}{cosecha.fechaCulminacion && ` · Cosecha realizada el ${format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy')}`}</p><p className="text-sm font-medium text-gray-700">Total acumulado: {Number(cosecha.rendimiento || 0)} {cosecha.unidadRendimiento || 'kg'}</p></div>{cosecha.estado === 'en_curso' ? <Button type="button" size="sm" variant="secondary" onClick={() => void guardarSeguimientoCosecha(cosecha, false).then((guardado) => { if (guardado) prepararCierreCosecha(cosecha); })}>Terminar cosecha</Button> : null}</div>
                        {seguimientos.length > 0 && <div className="mt-3 rounded bg-gray-50 p-3"><h5 className="mb-2 text-sm font-semibold">Seguimientos registrados</h5><ul className="space-y-2">{[...seguimientos].sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime() || a.id - b.id).map((registro) => <li key={registro.id} className="text-sm"><span className="font-medium">{registro.categoria === 'Aporte de cosecha' ? `+${Number(registro.cantidad || 0)}` : `Total anterior: ${Number(registro.cantidad || 0)}`} {registro.unidad === 'otro' ? (cosecha.unidadRendimiento || '') : registro.unidad || cosecha.unidadRendimiento || ''}</span>{' · '}{format(new Date(registro.fecha), 'dd/MM/yyyy')}{registro.observaciones && <p className="text-gray-600">{registro.observaciones}</p>}</li>)}</ul></div>}
                        {cosecha.estado === 'en_curso' && <div className="mt-4 space-y-4 border-t pt-4"><p className="text-sm text-gray-600">Cada seguimiento suma una nueva cantidad al total acumulado.</p><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Input label="Cantidad cosechada en este seguimiento" type="number" min="0" step="0.01" value={cosechaActualizada[cosecha.id]?.rendimiento ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'rendimiento', event.target.value)} /><Select label="Unidad de rendimiento" value={cosechaActualizada[cosecha.id]?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg'} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'unidadRendimiento', event.target.value)} options={[{ value: 'kg', label: 'kg' }, { value: 'quintales', label: 'Quintales' }, { value: 'toneladas', label: 'Toneladas' }, { value: 'sacos', label: 'Sacos' }, { value: 'cajas', label: 'Cajas' }, { value: 'unidades', label: 'Unidades' }]} /><div className="sm:col-span-2"><TextArea label="Observaciones de este seguimiento" rows={2} value={cosechaActualizada[cosecha.id]?.observaciones ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'observaciones', event.target.value)} /></div></div><div className="flex justify-end"><Button type="button" size="sm" variant="secondary" onClick={() => void guardarSeguimientoCosecha(cosecha)}>Registrar seguimiento</Button></div>{cerrarCosechaId === cosecha.id && <form ref={enfocarCierre} tabIndex={-1} className="formulario-cosecha space-y-3 rounded border p-4" onSubmit={culminarCosecha}><h5 className="font-semibold">Finalizar cosecha</h5><Input label="Fecha de culminación" type="date" value={cierreCosecha.fechaCulminacion} min={cosecha.fechaInicio} onChange={(event) => setCierreCosecha((actual) => ({ ...actual, fechaCulminacion: event.target.value }))} required /><div className="mt-3 flex justify-end gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => setCerrarCosechaId(null)}>Cancelar</Button><Button type="submit" size="sm">Marcar culminada</Button></div></form>}</div>}
                      </article>;
                    })}</div>}
                  </section>
                  {detalleCultivo.estado !== 'completado' && <div className="rounded-lg border bg-gray-50 p-4"><h4 className="mb-1 font-semibold">Registrar uso de inventario</h4><p className="mb-3 text-xs text-gray-600">El costo se calcula con el promedio ponderado actual y se descuenta de las existencias de la finca.</p><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Select label="Producto disponible" value={productoDraft.nombre} onChange={(event) => setProductoDraft((actual) => ({ ...actual, nombre: event.target.value, cantidad: '' }))} options={[{ value: '', label: insumosInventario.length ? 'Selecciona un producto del inventario' : 'No hay insumos disponibles' }, ...insumosInventario.filter((item) => item.existencia > 0).map((item) => ({ value: item.id, label: `${item.nombre} · ${item.existencia} ${item.unidad}` }))]} disabled={!insumosInventario.length} required /><Input label="Cantidad utilizada" type="number" min="0.001" step="0.001" max={productoInventarioSeleccionado?.existencia} value={productoDraft.cantidad} onChange={(event) => setProductoDraft((actual) => ({ ...actual, cantidad: event.target.value }))} required /><Input label="Unidad" value={productoInventarioSeleccionado?.unidad || ''} readOnly /><Input label="Costo estimado ($)" value={productoInventarioSeleccionado && productoDraft.cantidad ? (Number(productoDraft.cantidad) * productoInventarioSeleccionado.valorEstimado / productoInventarioSeleccionado.existencia).toFixed(2) : ''} readOnly /><Input label="Fecha" type="date" value={productoDraft.fecha} onChange={(event) => setProductoDraft((actual) => ({ ...actual, fecha: event.target.value }))} required />{detalleCultivo.estado === 'cosecha' && (detalleCultivo.cosechas || []).some((cosecha) => cosecha.estado === 'en_curso') && <Select label="Asociar a cosecha (opcional)" value={productoDraft.cosechaId} onChange={(event) => setProductoDraft((actual) => ({ ...actual, cosechaId: event.target.value }))} options={[{ value: '', label: 'Registrar como gasto general del cultivo' }, ...(detalleCultivo.cosechas || []).filter((cosecha) => cosecha.estado === 'en_curso').map((cosecha) => ({ value: cosecha.id, label: `Iniciada el ${format(new Date(`${cosecha.fechaInicio}T00:00:00`), 'dd/MM/yyyy')}` }))]} />}<div className="sm:col-span-2"><TextArea label="Observaciones" rows={2} value={productoDraft.observaciones} onChange={(event) => setProductoDraft((actual) => ({ ...actual, observaciones: event.target.value }))} /></div></div><div className="mt-3 flex justify-end"><Button type="button" size="sm" disabled={!productoDraft.nombre || !productoDraft.cantidad || !productoInventarioSeleccionado} onClick={() => void registrarProductoCosecha()}>Registrar consumo</Button></div></div>}
                  <section className="space-y-3"><div><h3 className="text-lg font-semibold">Productos y gastos del cultivo</h3><p className="text-sm text-gray-500">Movimientos registrados durante el ciclo del cultivo.</p></div>
                    {user.tipo === 'administrador' && ((detalleCultivo.registros || []).length === 0 ? <p className="text-sm text-gray-500">Este cultivo todavía no tiene movimientos registrados.</p> : <div className="max-h-96 space-y-2 overflow-y-auto">{[...(detalleCultivo.registros || [])].sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime() || a.id - b.id).map((registro) => <article key={registro.id} className="rounded border p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{registro.categoria}</strong><span>{format(new Date(registro.fecha), 'dd/MM/yyyy')}</span></div><p>{registro.descripcion}</p>{registro.cantidad != null && <p className="text-xs">Cantidad: {registro.cantidad} {registro.unidad || ''}</p>}{Number(registro.costo || 0) > 0 && <p className="text-xs">Gasto: ${Number(registro.costo).toFixed(2)}</p>}{registro.observaciones && <p className="mt-1 text-xs text-gray-600">{registro.observaciones}</p>}</article>)}</div>)}
                  </section>
                </div>
              )}
            </Card>
          </div>
        ) : (
        <>
        <Card
          title="Gestión de Cultivos"
          subtitle="Administra todos los cultivos de la finca"
          headerAction={
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" icon={<FiHelpCircle />} onClick={() => setAyudaAbierta(true)}>Ayuda</Button>
              <Button onClick={iniciarNuevoCultivo} icon={<FiPlus />}>Nuevo Cultivo</Button>
            </div>
          }
        >
          <div className="mb-4 flex items-center max-w-md relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
              <FiSearch />
            </div>
            <input
              type="text"
              placeholder="Buscar cultivos por nombre o lote..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-green-500 focus:border-green-500 text-sm"
            />
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <div className="h-12 w-12 animate-spin rounded-full border-b-2 border-t-2 border-green-600"></div>
            </div>
          ) : cultivos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-300 py-12 text-center text-sm text-gray-500">
              No hay cultivos que coincidan con la búsqueda.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {cultivos.map((cultivo) => (
                <button key={cultivo.id} type="button" onClick={() => router.push(`/cultivos/${cultivo.id}`)} className="group overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-sm transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2">
                  <div className="relative h-48 bg-gradient-to-br from-green-100 via-lime-50 to-amber-50">
                    {portadasCultivo[cultivo.id] ? (
                      <img src={portadasCultivo[cultivo.id]} alt={`Portada de ${cultivo.nombre}`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-gray-500">Sin imagen de portada</div>
                    )}
                    <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${
                      cultivo.estado === 'completado' ? 'bg-green-100 text-green-800' : cultivo.estado === 'cosecha' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {cultivo.estado.charAt(0).toLocaleUpperCase('es') + cultivo.estado.slice(1)}
                    </span>
                  </div>
                  <div className="space-y-1 p-4">
                    <div>
                      <h2 className="text-lg font-semibold text-gray-900 group-hover:text-green-800">{cultivo.nombre}</h2>
                      <p className="mt-1 text-sm text-gray-600">Lote: {cultivo.lote?.nombre || 'Sin lote'}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        </>
        )}

        {aviso && <div role="status" className="fixed bottom-4 right-4 z-[80] flex max-w-sm items-start gap-3 rounded-lg border border-gray-300 bg-gray-200 p-4 text-sm text-black shadow-lg">
          <span>{aviso}</span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAviso('')}><FiX /></button>
        </div>}
        <Modal isOpen={confirmacion !== null} onClose={() => responderConfirmacion(false)} title="Confirmar acción" elevated>
          <p className="mb-5">{confirmacion}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => responderConfirmacion(false)}>Cancelar</Button>
            <Button type="button" onClick={() => responderConfirmacion(true)}>Confirmar</Button>
          </div>
        </Modal>
        <Modal isOpen={ayudaAbierta} onClose={() => setAyudaAbierta(false)} title="Ayuda de cultivos" size="lg">
          <div className="space-y-5 text-gray-900">
            <section>
              <h4 className="mb-2 font-semibold">Registrar una cosecha</h4>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                <li>Abre el cultivo y cambia su estado a Cosecha cuando corresponda.</li>
                <li>Selecciona Registrar cosecha, indica la fecha de inicio y confirma con Iniciar cosecha.</li>
                <li>Registra cada cantidad recolectada y su unidad con Registrar seguimiento. El sistema suma los aportes al total.</li>
                <li>Cuando termine, selecciona Terminar cosecha e indica la fecha de culminación. En cultivos de varias cosechas puedes volver a Floración o completar el cultivo.</li>
              </ol>
            </section>
            <section>
              <h4 className="mb-2 font-semibold">Registrar materiales usados</h4>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                <li>Registra primero la compra del producto en Movimientos para disponer de existencias.</li>
                <li>Abre el cultivo y busca Registrar uso de inventario. Selecciona el producto e indica la cantidad utilizada.</li>
                <li>Revisa la unidad, el costo estimado y la fecha. Puedes añadir observaciones y asociar el consumo a una cosecha en curso.</li>
                <li>Selecciona Registrar consumo. El sistema descuenta la cantidad del inventario y registra el costo en el cultivo.</li>
              </ol>
            </section>
            <div className="flex justify-end"><Button type="button" variant="secondary" onClick={() => setAyudaAbierta(false)}>Cerrar</Button></div>
          </div>
        </Modal>
        <Modal
          isOpen={modalOpen}
          onClose={handleCloseModal}
          title={editingCultivo ? 'Editar Cultivo' : 'Nuevo Cultivo'}
          size="lg"
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {!editingCultivo && <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Tipo de planta"
                error={errors.tipoPlanta?.message}
                options={[
                  { value: '', label: 'Selecciona primero el tipo de planta' },
                  ...catalogoCultivos.map((categoria) => ({ value: categoria.id, label: categoria.nombre })),
                ]}
                {...register('tipoPlanta')}
                required
              />

              <div className="relative space-y-2">
                  <Input
                    label="Nombre del cultivo"
                    value={busquedaPlanta}
                    onFocus={() => { if (tipoPlantaObservado && tipoPlantaObservado !== 'otro') setPlantaOpcionesAbiertas(true); }}
                    onClick={() => { if (tipoPlantaObservado && tipoPlantaObservado !== 'otro') setPlantaOpcionesAbiertas(true); }}
                    onBlur={() => setTimeout(() => setPlantaOpcionesAbiertas(false), 150)}
                    onChange={(event) => {
                      setBusquedaPlanta(event.target.value);
                      if (tipoPlantaObservado === 'otro') {
                        setValue('nombre', event.target.value, { shouldValidate: true });
                      } else {
                        setPlantaOpcionesAbiertas(true);
                        setSeleccionCatalogo(null);
                        setValue('nombre', '');
                      }
                    }}
                    placeholder={tipoPlantaObservado ? (tipoPlantaObservado === 'otro' ? 'Escribe el nombre de la planta' : 'Haz clic y escribe para buscar') : 'Selecciona primero el tipo de planta'}
                    disabled={!tipoPlantaObservado}
                    required
                    autoComplete="off"
                    aria-expanded={plantaOpcionesAbiertas}
                    aria-controls="opciones-cultivo"
                  />
                  {plantaOpcionesAbiertas && tipoPlantaObservado && tipoPlantaObservado !== 'otro' && (
                    <div id="opciones-cultivo" role="listbox" className="absolute z-20 max-h-52 w-full overflow-auto rounded-md border border-gray-200 bg-white p-1 shadow-lg">
                      {candidatosCultivo.length ? candidatosCultivo.map((opcion) => (
                        <button key={opcion.nombre} type="button" role="option" aria-selected={seleccionCatalogo?.nombre === opcion.nombre} onMouseDown={(event) => event.preventDefault()} onClick={() => {
                          setSeleccionCatalogo(opcion);
                          setBusquedaPlanta(opcion.nombre);
                          setValue('nombre', opcion.nombre, { shouldValidate: true });
                          setValue('tipoCosecha', opcion.tipoCosecha);
                          setPlantaOpcionesAbiertas(false);
                        }} className={`block w-full rounded px-3 py-2 text-left text-sm ${seleccionCatalogo?.nombre === opcion.nombre ? 'bg-green-100 font-semibold text-green-900' : 'hover:bg-gray-100'}`}>
                          {opcion.nombre} <span className="text-xs text-gray-500">· {opcion.tipoCosecha === 'unica' ? 'una cosecha' : 'varias cosechas'}</span>
                        </button>
                      )) : <p className="px-3 py-2 text-sm text-gray-500">No hay coincidencias. Usa “Otro” si no está en el catálogo.</p>}
                    </div>
                  )}
                  {errors.nombre?.message && <p className="text-sm text-red-600">{errors.nombre.message}</p>}
                  {seleccionCatalogo && <p className="text-xs text-green-800">Seleccionado: {seleccionCatalogo.nombre}. Tipo de cosecha: {seleccionCatalogo.tipoCosecha === 'unica' ? 'única' : 'múltiple'}.</p>}
                  {tipoPlantaObservado === 'otro' && <Select label="Tipo de cosecha" error={errors.tipoCosecha?.message} options={[{ value: 'unica', label: 'Una cosecha' }, { value: 'multiple', label: 'Varias cosechas' }]} {...register('tipoCosecha')} required />}
              </div>
              <input type="hidden" {...register('nombre')} />
              <input type="hidden" {...register('tipo')} />
              <input type="hidden" {...register('tipoCosecha')} />

              <Select label="Lote Agrícola (Obligatorio)" error={errors.loteId?.message} disabled={inventarioLotesLoading || !lotesDisponibles.length} options={[
                { value: '', label: inventarioLotesLoading ? 'Cargando lotes agrícolas…' : lotesDisponibles.length ? 'Selecciona un lote agrícola disponible' : 'No hay lotes agrícolas disponibles' },
                ...lotesDisponibles.map((lote) => ({ value: lote.id, label: lote.nombre })),
              ]} {...register('loteId', { valueAsNumber: true })} required />
              <Input label="Fecha de siembra" type="date" max={fechaLocalISO()} error={errors.fechaSiembra?.message} {...register('fechaSiembra')} required />
            </div>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Fecha estimada de cosecha" type="date" error={errors.fechaCosechaEstimada?.message} {...register('fechaCosechaEstimada')} />
              {editingCultivo ? <Select label="Estado" error={errors.estado?.message} options={
                (Object.keys(etiquetaEstadoCultivo) as Cultivo['estado'][]).map((estado) => ({
                  value: estado,
                  label: etiquetaEstadoCultivo[estado],
                  disabled: estado !== editingCultivo.estado && !estadosSiguientes(editingCultivo).includes(estado),
                }))
              } {...register('estado')} required /> : <Select label="Estado inicial" error={errors.estado?.message} options={
                (Object.keys(etiquetaEstadoCultivo) as Cultivo['estado'][]).map((estado) => ({
                  value: estado,
                  label: etiquetaEstadoCultivo[estado],
                  disabled: estado === 'completado',
                }))
              } {...register('estado')} required />}
              <div>
                <Input
                  label={editingCultivo ? 'Plantas actuales' : 'Plantas sembradas'}
                  type="number"
                  min={editingCultivo ? 0 : 1}
                  max={1000000000}
                  step="1"
                  error={errors.cantidadPlantas?.message}
                  {...register('cantidadPlantas', { valueAsNumber: true })}
                  required
                />
                <p className="mt-1 text-xs text-gray-500">Actualiza este número si se pierden plantas por clima, animales u otras causas.</p>
              </div>
            </div>

            <TextArea label="Observaciones" error={errors.observaciones?.message} {...register('observaciones')} rows={3} />

            {errors.root?.server?.message && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{errors.root.server.message}</p>}

            {!editingCultivo && String(nombreObservado || '').trim().length >= 3 && (
              <section className={`space-y-2 rounded-lg border p-4 ${
                'border-amber-200 bg-amber-50'
              }`}>
                <h3 className="font-semibold text-gray-900">Historial de cosechas de {String(nombreObservado).trim()}</h3>
                {historialLoading ? <p className="text-sm text-amber-800">Consultando cosechas culminadas de esta planta...</p> : historialCosechas ? <>
                  <p className="text-sm text-amber-900">{historialCosechas.mensaje}</p>
                  {historialCosechas.total > 0 && <>
                    <button type="button" className="text-sm font-semibold text-green-800 underline" onClick={() => setHistorialDetalleAbierto((abierto) => !abierto)}>{historialDetalleAbierto ? 'Ocultar detalles' : 'Ver detalles de las cosechas'}</button>
                    {historialDetalleAbierto && <ul className="space-y-2 pt-1">{historialCosechas.cosechas.map((cosecha) => <li key={cosecha.id} className="flex flex-col gap-1 rounded bg-white/80 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div><strong>{cosecha.cultivo.nombre}</strong>{' · '}{cosecha.cultivo.lote?.nombre || 'Lote sin nombre'}{' · '}{cosecha.fechaCulminacion ? format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy') : 'Sin fecha'}{' · '}Rendimiento: {cosecha.rendimiento ?? '—'} {cosecha.unidadRendimiento || ''}{' · '}Gastos: ${Number(cosecha.costos || 0).toFixed(2)}
                      </div>
                      <button type="button" className="self-start font-semibold text-green-800 underline sm:self-auto" onClick={() => router.push(`/cultivos/${cosecha.cultivo.id}`)}>Abrir cultivo</button>
                    </li>)}</ul>}
                  </>}
                </> : <p className="text-sm text-amber-800">No se pudo consultar el historial por ahora.</p>}
              </section>
            )}

            {pendingImages.length > 0 && (
              <section className="space-y-3 rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between"><h3 className="font-semibold">Imágenes pendientes ({pendingImages.length})</h3><Button type="button" variant="secondary" size="sm" onClick={() => { setCameraParaAlbum(false); setCameraOpen(true); }}><FiCamera className="mr-2" />Tomar foto</Button></div>
                {pendingImages.map((image, index) => <div key={image.preview} className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-[120px_1fr]">
                  <div className="space-y-2"><img src={image.preview} alt="Vista previa" className="h-24 w-full rounded object-cover" /><Select label="Etapa" value={image.etapa} onChange={(event) => setPendingImages((actuales) => actuales.map((item, itemIndex) => itemIndex === index ? { ...item, etapa: event.target.value as CultivoImagen['etapa'] } : item))} options={etapasAlbum.map((etapa) => ({ value: etapa.id, label: etapa.label }))} /></div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><Input label="Título" value={image.titulo} maxLength={150} onChange={(event) => setPendingImages((actuales) => actuales.map((item, itemIndex) => itemIndex === index ? { ...item, titulo: event.target.value } : item))} required /><Input label="Descripción" value={image.descripcion} maxLength={2000} onChange={(event) => setPendingImages((actuales) => actuales.map((item, itemIndex) => itemIndex === index ? { ...item, descripcion: event.target.value } : item))} /><Button type="button" variant="secondary" onClick={() => setPendingImages((actuales) => { const removida = actuales[index]; if (removida) URL.revokeObjectURL(removida.preview); return actuales.filter((_, itemIndex) => itemIndex !== index); })}><FiX className="mr-2" />Quitar antes de guardar</Button></div>
                </div>)}
              </section>
            )}
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={handleCloseModal}>Cancelar</Button><Button type="submit" icon={<FiPlus />}>{editingCultivo ? 'Actualizar' : 'Crear'}</Button></div>
          </form>
        </Modal>
        <Modal isOpen={Boolean(albumCultivo)} onClose={closeAlbum} title={albumCultivo ? `Álbum de ${albumCultivo.nombre}` : 'Álbum del cultivo'} size="xl">
          {albumLoading ? <div className="py-10 text-center text-gray-500">Cargando álbum…</div> : <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">{etapasAlbum.map((etapa) => <Button key={etapa.id} type="button" size="sm" variant={albumEtapa === etapa.id ? 'primary' : 'secondary'} onClick={() => setAlbumEtapa(etapa.id)}>{etapa.label}</Button>)}</div>
              {albumCultivo?.estado !== 'completado' && <Button type="button" size="sm" variant="secondary" onClick={() => setAlbumAgregarAbierto((abierto) => !abierto)}><FiPlus className="mr-2" />Agregar imagen</Button>}
            </div>
            {albumAgregarAbierto && <section className="space-y-3 rounded-lg border border-green-200 bg-green-50 p-4">
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={() => importInput.current?.click()}><FiUpload className="mr-2" />Importar imagen</Button>
                <Button type="button" size="sm" variant="secondary" onClick={() => { setCameraParaAlbum(true); setCameraError(''); setCameraOpen(true); }}><FiCamera className="mr-2" />Tomar foto</Button>
                <input ref={importInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { seleccionarArchivoAlbum(event.target.files?.[0] || null); event.target.value = ''; }} />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_1fr]">
                <div className="space-y-3">
                  {albumVistaPrevia ? <img src={albumVistaPrevia} alt="Vista previa de la nueva imagen" className="h-32 w-full rounded object-cover" /> : <div className="flex h-32 items-center justify-center rounded border border-dashed bg-white text-sm text-gray-500">Selecciona o toma una foto</div>}
                  <Select label="Etapa" value={albumNuevaEtapa} onChange={(event) => setAlbumNuevaEtapa(event.target.value as CultivoImagen['etapa'] | '')} options={[{ value: '', label: 'Selecciona la etapa' }, ...etapasAlbum.map((etapa) => ({ value: etapa.id, label: etapa.label }))]} required />
                </div>
                <div className="space-y-3">
                  <Input label="Título" value={albumTitulo} maxLength={150} onChange={(event) => setAlbumTitulo(event.target.value)} required />
                  <TextArea label="Descripción (opcional)" value={albumDescripcion} maxLength={2000} onChange={(event) => setAlbumDescripcion(event.target.value)} rows={3} />
                  {albumError && <p role="alert" className="text-sm text-red-700">{albumError}</p>}
                  <div className="flex justify-end"><Button type="button" loading={albumGuardando} disabled={!albumArchivo || !albumTitulo.trim() || !albumNuevaEtapa} onClick={() => void crearImagenAlbum()}>Crear</Button></div>
                </div>
              </div>
            </section>}
            {!albumImages.length ? <p className="py-8 text-center text-sm text-gray-500">Este cultivo aún no tiene imágenes en el álbum.</p> : <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{albumImages.filter((image) => image.etapa === albumEtapa).map((image) => <article key={image.id} className="overflow-hidden rounded-lg border border-gray-200">
                {image.url && <img src={image.url} alt={image.titulo} className="h-48 w-full object-cover" />}
                <div className="space-y-2 p-3"><div className="flex items-start justify-between gap-2"><h4 className="font-semibold">{image.titulo}</h4>{albumCultivo && imagenesPortada[albumCultivo.id] === String(image.id) && <span className="rounded-full bg-green-100 px-2 py-1 text-xs text-green-800">Portada</span>}</div>
                  {image.descripcion && <p className="text-sm text-gray-600">{image.descripcion}</p>}
                  <p className="text-xs text-gray-500">{format(new Date(image.fechaRegistro), 'dd/MM/yyyy')}</p>
                  {albumCultivo && albumCultivo.estado !== 'completado' && <Button type="button" size="sm" variant="secondary" onClick={() => void seleccionarPortada(albumCultivo, image)}>Usar como portada</Button>}
                </div>
              </article>)}</div>
              {!albumImages.some((image) => image.etapa === albumEtapa) && <p className="py-6 text-center text-sm text-gray-500">No hay imágenes en esta etapa.</p>}
            </>}
          </div>}
        </Modal>
        <Modal isOpen={cameraOpen} onClose={() => { setCameraOpen(false); setCameraError(''); }} title="Tomar foto" size="lg">
          <div className="space-y-4">
            {cameraError && <p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-700">{cameraError}</p>}
            <video ref={cameraVideo} autoPlay playsInline className="max-h-[60vh] w-full rounded-lg bg-black" />
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => { setCameraOpen(false); setCameraError(''); }}>Cancelar</Button><Button type="button" onClick={capturePhoto}><FiCamera className="mr-2" />Capturar foto</Button></div>
          </div>
        </Modal>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

