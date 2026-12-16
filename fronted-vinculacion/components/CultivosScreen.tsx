'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useForm } from 'react-hook-form';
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
import { FiPlus, FiEdit, FiTrash2, FiSearch, FiEye, FiCamera, FiUpload, FiX } from 'react-icons/fi';
import { format } from 'date-fns';
import { catalogoCultivos, normalizarNombreCultivo, type OpcionCultivo } from '@/data/catalogoCultivos';
import { registroService } from '@/services/registro.service';

const fechaLocalISO = () => {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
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
  const [editingCultivo, setEditingCultivo] = useState<Cultivo | null>(null);
  const [search, setSearch] = useState('');
  const [busquedaPlanta, setBusquedaPlanta] = useState('');
  const [plantaOpcionesAbiertas, setPlantaOpcionesAbiertas] = useState(false);
  const [seleccionCatalogo, setSeleccionCatalogo] = useState<OpcionCultivo | null>(null);
  const [productoDraft, setProductoDraft] = useState({ nombre: '', nuevoNombre: '', tipo: 'fertilizante' as 'semilla' | 'fertilizante' | 'insecticida' | 'fungicida' | 'herbicida' | 'otro', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
  const [productoCatalogo, setProductoCatalogo] = useState<string[]>(['Abono orgánico', 'Urea', 'NPK', 'Compost', 'Glifosato', 'Mancozeb', 'Imidacloprid']);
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
  const [ingresosCierre, setIngresosCierre] = useState<Record<number, string>>({});
  const [fechaInicioCosecha, setFechaInicioCosecha] = useState(fechaLocalISO());
  const [registrarCosechaAbierto, setRegistrarCosechaAbierto] = useState(false);
  const [cerrarCosechaId, setCerrarCosechaId] = useState<number | null>(null);
  const [cierreCosecha, setCierreCosecha] = useState({
    fechaCulminacion: fechaLocalISO(),
    rendimiento: '',
    unidadRendimiento: 'kg',
    observaciones: '',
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
    resolver: zodResolver(cultivoSchema) as any,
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
    && (!lotesOcupados.includes(lote.id) || lote.id === editingCultivo?.loteId || lote.id === (editingCultivo as any)?.lote?.id));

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
      const nombreSeleccionado = seleccionCatalogo?.nombre || (tipoPlantaObservado === 'otro' ? String(data.nombre || '').trim() : '');
      const tipoCultivoElegido = (tipoPlantaObservado === 'otro' ? 'otro' : tipoPlantaObservado) as Cultivo['tipo'];
      if (!editingCultivo && !nombreSeleccionado) {
        alert('Selecciona un cultivo de los resultados de búsqueda. Para una planta nueva, elige “Otro” y escribe su nombre.');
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
      if (pendingImages.length && !window.confirm(`Se agregarán ${pendingImages.length} imagen(es) al álbum del cultivo. Después de subirlas no se podrán borrar. ¿Continuar?`)) return;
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
      console.error('Error saving cultivo:', error);
      const responseData = (error as any)?.response?.data;
      const fieldMap: Record<string, string> = {
        nombre: 'nombre', tipo: 'tipo', tipoCosecha: 'tipoCosecha', loteId: 'loteId',
        fechaSiembra: 'fechaSiembra', fechaCosechaEstimada: 'fechaCosechaEstimada',
        estado: 'estado', area: 'loteId', unidad: 'loteId',
      };
      let erroresAsignados = 0;
      for (const validationError of responseData?.errors || []) {
        const campo = fieldMap[validationError.path || validationError.param];
        if (campo) {
          setError(campo as any, { type: 'server', message: validationError.msg });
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
          setError(destino as any, { type: 'server', message: mensaje });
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
    if (accepted.length !== files.length) alert('Solo se permiten imágenes JPG, PNG o WebP de hasta 5 MB cada una.');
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
      alert('No se pudo cargar el detalle del cultivo.');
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
    if (cultivo) await cargarPortadas([cultivo]);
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
    try {
      await cultivoService.startHarvest(detalleCultivo.id, fechaInicioCosecha, fincaIdActual);
      setRegistrarCosechaAbierto(false);
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo registrar la cosecha.');
    }
  };

  const prepararCierreCosecha = (cosecha: Cosecha) => {
    setCierreCosecha({
      fechaCulminacion: fechaLocalISO(),
      rendimiento: String(cosecha.rendimiento ?? ''),
      unidadRendimiento: cosecha.unidadRendimiento || 'kg',
      observaciones: cosecha.observaciones || '',
    });
    setCerrarCosechaId(cosecha.id);
  };

  const prepararProducto = () => {
    const nombre = productoDraft.nuevoNombre.trim();
    const repetido = productoCatalogo.some((actual) => normalizarNombreCultivo(actual) === normalizarNombreCultivo(nombre));
    if (!nombre || repetido) return;
    setProductoCatalogo((actual) => [...actual, nombre]);
    setProductoDraft((actual) => ({ ...actual, nombre, nuevoNombre: '' }));
  };

  const actualizarCampoSeguimiento = (cosechaId: number, campo: 'rendimiento' | 'unidadRendimiento' | 'observaciones', valor: string) => {
    setCosechaActualizada((actual) => {
      const cosecha = detalleCultivo?.cosechas?.find((item) => item.id === cosechaId);
      const previo = actual[cosechaId] || {
        rendimiento: String(cosecha?.rendimiento ?? ''),
        unidadRendimiento: cosecha?.unidadRendimiento || 'kg',
        observaciones: cosecha?.observaciones || '',
      };
      return { ...actual, [cosechaId]: { ...previo, [campo]: valor } };
    });
  };

  const culminarCosecha = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!detalleCultivo || cerrarCosechaId === null) return;
    if (!window.confirm('Al culminar, los resultados de esta cosecha quedarán cerrados y se usarán en el aviso de rentabilidad. ¿Continuar?')) return;
    try {
      const cosechaCierre = detalleCultivo.cosechas?.find((cosecha) => cosecha.id === cerrarCosechaId);
      const seguimiento = cosechaActualizada[cerrarCosechaId];
      await cultivoService.requestHarvestClosure(cerrarCosechaId, {
        fechaCulminacion: cierreCosecha.fechaCulminacion,
        rendimiento: Number(seguimiento?.rendimiento ?? cosechaCierre?.rendimiento ?? 0),
        unidadRendimiento: seguimiento?.unidadRendimiento ?? cosechaCierre?.unidadRendimiento ?? cierreCosecha.unidadRendimiento,
        observaciones: seguimiento?.observaciones ?? cosechaCierre?.observaciones ?? cierreCosecha.observaciones,
      }, fincaIdActual);
      setCerrarCosechaId(null);
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
      await actualizarHistorialVisible(detalleCultivo.nombre);
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo culminar la cosecha.');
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
      alert('No se pudo cargar el álbum de este cultivo.');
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
      alert('No se pudo cambiar la portada del cultivo.');
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Está seguro de eliminar este cultivo?')) {
      try {
        await cultivoService.delete(id, fincaIdActual);
        if (cultivoIdPagina === id) {
          router.push('/cultivos');
          return;
        }
        fetchCultivos();
      } catch (error: any) {
        console.error('Error deleting cultivo:', error);
        alert(error.response?.data?.message || 'No se pudo eliminar el cultivo. Inténtalo de nuevo.');
      }
    }
  };

  const handleEdit = (cultivo: Cultivo) => {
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
      tipo: cultivo.tipo as any,
      tipoCosecha: cultivo.tipoCosecha || 'unica',
      tipoPlanta: catalogoCultivos.some((categoria) => categoria.id === cultivo.tipo) ? cultivo.tipo : 'otro',
      loteId: (cultivo as any).loteId || undefined,
      fechaSiembra: cultivo.fechaSiembra ? cultivo.fechaSiembra.split('T')[0] : '',
      fechaCosechaEstimada: cultivo.fechaCosechaEstimada ? cultivo.fechaCosechaEstimada.split('T')[0] : '',
      cantidadPlantas: cultivo.cantidadPlantas ?? undefined,
      estado: cultivo.estado as any,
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
    if (!albumDescripcion.trim()) {
      setAlbumError('Escribe una descripción para la imagen.');
      return;
    }
    if (!albumNuevaEtapa) {
      setAlbumError('Selecciona la etapa a la que pertenece la imagen.');
      return;
    }
    const etapaLabel = etapasAlbum.find((etapa) => etapa.id === albumNuevaEtapa)?.label || albumNuevaEtapa;
    if (!window.confirm(`Se agregará esta imagen al álbum en la etapa “${etapaLabel}”. Después de subirla no se podrá borrar. ¿Deseas continuar?`)) return;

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
    } catch (error: any) {
      setAlbumError(error.response?.data?.message || 'No se pudo agregar la imagen al álbum.');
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
    if (!productoDraft.nombre.trim() || productoDraft.costo === '' || productoDraft.cantidad === '') {
      alert('Completa el nombre, cantidad y costo del producto.');
      return;
    }
    const nuevo = {
      nombre: productoDraft.nombre.trim(),
      tipo: productoDraft.tipo,
      cantidad: Number(productoDraft.cantidad),
      unidad: productoDraft.unidad.trim() || 'unidad',
      costo: Number(productoDraft.costo),
      fecha: productoDraft.fecha,
      observaciones: productoDraft.observaciones.trim(),
    };
    try {
      await registroService.create({
        tipo: 'cultivo',
        categoria: `${nuevo.tipo}: ${nuevo.nombre}`,
        descripcion: `Uso de ${nuevo.nombre} en el cultivo ${detalleCultivo.nombre}.`,
        fecha: nuevo.fecha,
        cantidad: nuevo.cantidad,
        unidad: ['kg', 'toneladas', 'litros', 'unidades', 'metros', 'hectareas'].includes(nuevo.unidad) ? nuevo.unidad as any : 'otro',
        costo: nuevo.costo,
        ingresos: 0,
        observaciones: nuevo.observaciones,
        cultivoId: detalleCultivo.id,
        loteId: detalleCultivo.loteId,
      }, fincaIdActual);
      setProductoDraft({ nombre: '', nuevoNombre: '', tipo: 'fertilizante', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
      setProductoCatalogo((catalogo) => catalogo.some((nombre) => normalizarNombreCultivo(nombre) === normalizarNombreCultivo(nuevo.nombre)) ? catalogo : [...catalogo, nuevo.nombre]);
      await cargarDetalleCultivo(detalleCultivo.id);
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo registrar el costo del producto en el cultivo.');
    }
  };

  const guardarSeguimientoCosecha = async (cosecha: Cosecha) => {
    if (!detalleCultivo) return;
    try {
      await cultivoService.updateHarvest(cosecha.id, {
        rendimiento: Number(cosechaActualizada[cosecha.id]?.rendimiento ?? cosecha.rendimiento ?? 0),
        unidadRendimiento: cosechaActualizada[cosecha.id]?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg',
        observaciones: cosechaActualizada[cosecha.id]?.observaciones ?? cosecha.observaciones ?? '',
      }, fincaIdActual);
      await cargarDetalleCultivo(detalleCultivo.id);
      setCosechaActualizada((actual) => { const { [cosecha.id]: _, ...resto } = actual; return resto; });
      return true;
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo guardar el seguimiento.');
      return false;
    }
  };

  const confirmarCierreEconomico = async (event: FormEvent<HTMLFormElement>, cosecha: Cosecha) => {
    event.preventDefault();
    if (!detalleCultivo) return;
    const ingresos = Number(ingresosCierre[cosecha.id] ?? '');
    if (!Number.isFinite(ingresos) || ingresos < 0) return;
    if (!window.confirm('Se registrarán los ingresos una sola vez y el cierre quedará confirmado para el historial de rentabilidad. ¿Continuar?')) return;
    try {
      await cultivoService.confirmHarvestClosure(cosecha.id, ingresos, fincaIdActual);
      setIngresosCierre((actual) => { const { [cosecha.id]: _, ...resto } = actual; return resto; });
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
      await actualizarHistorialVisible(detalleCultivo.nombre);
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo confirmar el cierre económico.');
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
                <Button type="button" variant="secondary" onClick={() => void openAlbum(detalleCultivo)}><FiEye /><span className="ml-2">Álbum</span></Button>
                <Button type="button" variant="secondary" aria-label="Agregar imagen al álbum" title="Agregar imagen" onClick={async () => { await openAlbum(detalleCultivo); setAlbumAgregarAbierto(true); }}><FiPlus /></Button>
                <Button type="button" variant="secondary" onClick={() => handleEdit(detalleCultivo)}><FiEdit /><span className="ml-2">Editar</span></Button>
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
                    <p><strong>Tipo:</strong> {detalleCultivo.tipo}</p>
                    <p><strong>Siembra:</strong> {format(new Date(`${detalleCultivo.fechaSiembra}T00:00:00`), 'dd/MM/yyyy')}</p>
                    <p><strong>Modalidad:</strong> {detalleCultivo.tipoCosecha === 'multiple' ? 'Cosechas múltiples' : 'Cosecha única'}</p>
                    <p><strong>Estado del cultivo:</strong> {detalleCultivo.estado}</p>
                    <p><strong>Plantas actuales:</strong> {detalleCultivo.cantidadPlantas ?? 'Cantidad pendiente de registrar'}</p>
                    <p><strong>Área:</strong> {detalleCultivo.area} {detalleCultivo.unidad}</p>
                  </section>
                  {portadasCultivo[detalleCultivo.id] && <img src={portadasCultivo[detalleCultivo.id]} alt={`Portada de ${detalleCultivo.nombre}`} className="max-h-96 w-full rounded-xl object-cover" />}
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><h3 className="text-lg font-semibold text-gray-900">Cosechas</h3><p className="text-sm text-gray-500">Solo las culminadas se incluyen en el aviso de rentabilidad.</p></div>
                      {(detalleCultivo.tipoCosecha === 'multiple' || !(detalleCultivo.cosechas || []).length) && !(detalleCultivo.cosechas || []).some((cosecha) => ['en_curso', 'pendiente_cierre'].includes(cosecha.estado)) && !registrarCosechaAbierto && <Button type="button" size="sm" onClick={() => { setFechaInicioCosecha(fechaLocalISO()); setRegistrarCosechaAbierto(true); }}>Registrar cosecha</Button>}
                    </div>
                    {registrarCosechaAbierto && <form className="flex flex-col gap-3 rounded-lg border border-green-200 bg-green-50 p-4 sm:flex-row sm:items-end" onSubmit={(event) => { event.preventDefault(); void iniciarCosecha(); }}><Input label="Fecha de inicio" type="date" value={fechaInicioCosecha} onChange={(event) => setFechaInicioCosecha(event.target.value)} required /><div className="flex gap-2"><Button type="submit" size="sm">Iniciar cosecha</Button><Button type="button" size="sm" variant="secondary" onClick={() => setRegistrarCosechaAbierto(false)}>Cancelar</Button></div></form>}
                    {(detalleCultivo.cosechas || []).length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">Aún no hay cosechas registradas.</p> : <div className="space-y-3">{(detalleCultivo.cosechas || []).map((cosecha) => {
                      const rentable = Number(cosecha.gananciaNeta || 0) > 0;
                      return <article key={cosecha.id} className="rounded-lg border border-gray-200 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3"><div><h4 className="font-semibold">Cosecha iniciada el {format(new Date(`${cosecha.fechaInicio}T00:00:00`), 'dd/MM/yyyy')}</h4><p className="text-sm text-gray-500">Estado: {cosecha.estado === 'culminada' ? 'Culminada' : cosecha.estado === 'pendiente_cierre' ? 'Pendiente del dueño' : 'En curso'}{cosecha.fechaCulminacion && ` · Cosecha realizada el ${format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy')}`}</p></div>{cosecha.estado === 'culminada' ? <span className={`rounded-full px-3 py-1 text-xs font-semibold ${rentable ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{rentable ? 'Rentable' : 'No rentable'}</span> : cosecha.estado === 'en_curso' ? <Button type="button" size="sm" variant="secondary" onClick={() => void guardarSeguimientoCosecha(cosecha).then((guardado) => { if (guardado) prepararCierreCosecha(cosecha); })}>Terminar cosecha</Button> : null}</div>
                        {cosecha.estado === 'en_curso' && <div className="mt-4 space-y-4 border-t pt-4"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Input label="Total cosechado" type="number" min="0" step="0.01" value={cosechaActualizada[cosecha.id]?.rendimiento ?? cosecha.rendimiento ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'rendimiento', event.target.value)} /><Select label="Unidad de rendimiento" value={cosechaActualizada[cosecha.id]?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg'} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'unidadRendimiento', event.target.value)} options={[{ value: 'kg', label: 'kg' }, { value: 'quintales', label: 'Quintales' }, { value: 'toneladas', label: 'Toneladas' }, { value: 'sacos', label: 'Sacos' }, { value: 'cajas', label: 'Cajas' }, { value: 'unidades', label: 'Unidades' }]} /><div className="sm:col-span-2"><TextArea label="Observaciones" rows={2} value={cosechaActualizada[cosecha.id]?.observaciones ?? cosecha.observaciones ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'observaciones', event.target.value)} /></div></div><div className="flex justify-end"><Button type="button" size="sm" variant="secondary" onClick={() => void guardarSeguimientoCosecha(cosecha)}>Guardar seguimiento</Button></div>{cerrarCosechaId === cosecha.id && <form className="rounded border border-amber-200 bg-amber-50 p-4" onSubmit={culminarCosecha}><h5 className="font-semibold">Enviar cosecha al dueño</h5><Input label="Fecha de culminación" type="date" value={cierreCosecha.fechaCulminacion} min={cosecha.fechaInicio} onChange={(event) => setCierreCosecha((actual) => ({ ...actual, fechaCulminacion: event.target.value }))} required /><div className="mt-3 flex justify-end gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => setCerrarCosechaId(null)}>Cancelar</Button><Button type="submit" size="sm">Solicitar cierre económico</Button></div></form>}</div>}
                        {cosecha.estado === 'pendiente_cierre' && (user.tipo === 'administrador' ? <form className="mt-4 space-y-3 rounded border border-amber-200 bg-amber-50 p-4" onSubmit={(event) => void confirmarCierreEconomico(event, cosecha)}><h5 className="font-semibold">Confirmar cierre económico</h5><p className="text-sm text-gray-700">El rendimiento registrado fue {cosecha.rendimiento} {cosecha.unidadRendimiento || ''}. Ingresos acumulados anteriores: ${Number(cosecha.ingresosAcumulados || 0).toFixed(2)}.</p><Input label="Ingresos de esta cosecha ($)" type="number" min="0" step="0.01" value={ingresosCierre[cosecha.id] ?? ''} onChange={(event) => setIngresosCierre((actual) => ({ ...actual, [cosecha.id]: event.target.value }))} required /><div className="flex justify-end"><Button type="submit" size="sm">Registrar ingresos y confirmar</Button></div></form> : <p className="mt-3 rounded bg-amber-50 p-3 text-sm text-amber-900">La cosecha está pendiente de que el dueño registre los ingresos y confirme el cierre.</p>)}
                        {cosecha.estado === 'culminada' && <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4"><div><dt className="text-gray-500">Rendimiento de esta cosecha</dt><dd className="font-semibold">{cosecha.rendimiento} {cosecha.unidadRendimiento}</dd></div><div><dt className="text-gray-500">Ingresos acumulados</dt><dd className="font-semibold">${Number(cosecha.ingresosAcumulados ?? cosecha.ingresos ?? 0).toFixed(2)}</dd></div><div><dt className="text-gray-500">Costos acumulados</dt><dd className="font-semibold">${Number(cosecha.costosAcumulados ?? cosecha.costos ?? 0).toFixed(2)}</dd></div><div><dt className="text-gray-500">Ganancia neta acumulada</dt><dd className="font-semibold">${Number(cosecha.gananciaNetaAcumulada ?? cosecha.gananciaNeta ?? 0).toFixed(2)}</dd></div></dl>}
                      </article>;
                    })}</div>}
                  </section>
                  <section className="space-y-3"><div><h3 className="text-lg font-semibold">Productos y gastos del cultivo</h3><p className="text-sm text-gray-500">Los costos se registran en contabilidad inmediatamente y pertenecen al cultivo, no a una cosecha particular.</p></div>
                    {user.tipo === 'administrador' && ((detalleCultivo.registros || []).length === 0 ? <p className="text-sm text-gray-500">Este cultivo todavía no tiene registros contables asociados.</p> : <div className="max-h-64 space-y-2 overflow-y-auto">{(detalleCultivo.registros || []).map((registro: any) => <article key={registro.id} className="rounded border p-3 text-sm"><div className="flex justify-between"><strong>{registro.categoria}</strong><span>{format(new Date(registro.fecha), 'dd/MM/yyyy')}</span></div><p>{registro.descripcion}</p><p className="text-xs">Costo ${Number(registro.costo || 0).toFixed(2)} · Ingresos ${Number(registro.ingresos || 0).toFixed(2)}</p></article>)}</div>)}
                    <div className="rounded-lg border bg-gray-50 p-4"><h4 className="mb-3 font-semibold">Registrar producto o gasto</h4><div className="grid grid-cols-1 gap-3 sm:grid-cols-2"><Select label="Producto" value={productoDraft.nombre} onChange={(event) => setProductoDraft((actual) => ({ ...actual, nombre: event.target.value === '__nuevo__' ? '' : event.target.value }))} options={[{ value: '', label: 'Selecciona un producto' }, ...productoCatalogo.map((nombre) => ({ value: nombre, label: nombre })), { value: '__nuevo__', label: 'Agregar producto nuevo…' }]} /><Select label="Tipo de producto" value={productoDraft.tipo} onChange={(event) => setProductoDraft((actual) => ({ ...actual, tipo: event.target.value as typeof actual.tipo }))} options={[{ value: 'semilla', label: 'Semilla' }, { value: 'fertilizante', label: 'Fertilizante / abono' }, { value: 'insecticida', label: 'Insecticida' }, { value: 'fungicida', label: 'Fungicida' }, { value: 'herbicida', label: 'Herbicida' }, { value: 'otro', label: 'Otro' }]} /><Input label="Cantidad" type="number" min="0" step="0.01" value={productoDraft.cantidad} onChange={(event) => setProductoDraft((actual) => ({ ...actual, cantidad: event.target.value }))} /><Input label="Unidad" value={productoDraft.unidad} onChange={(event) => setProductoDraft((actual) => ({ ...actual, unidad: event.target.value }))} placeholder="kg, litros, sacos…" /><Input label="Costo ($)" type="number" min="0" step="0.01" value={productoDraft.costo} onChange={(event) => setProductoDraft((actual) => ({ ...actual, costo: event.target.value }))} /><Input label="Fecha" type="date" value={productoDraft.fecha} onChange={(event) => setProductoDraft((actual) => ({ ...actual, fecha: event.target.value }))} /><div className="sm:col-span-2"><TextArea label="Observaciones" rows={2} value={productoDraft.observaciones} onChange={(event) => setProductoDraft((actual) => ({ ...actual, observaciones: event.target.value }))} /></div></div><div className="mt-3 flex flex-wrap justify-end gap-2">{!productoDraft.nombre && <><Input label="Nombre de producto nuevo" value={productoDraft.nuevoNombre} onChange={(event) => setProductoDraft((actual) => ({ ...actual, nuevoNombre: event.target.value }))} /><Button type="button" size="sm" variant="secondary" onClick={prepararProducto}>Agregar al catálogo</Button></>}<Button type="button" size="sm" onClick={() => void registrarProductoCosecha()}>Registrar gasto</Button></div></div>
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
            <Button onClick={iniciarNuevoCultivo} icon={<FiPlus />}>
              Nuevo Cultivo
            </Button>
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
                      {cultivo.estado.charAt(0).toUpperCase() + cultivo.estado.slice(1)}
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
              <Select label="Estado" error={errors.estado?.message} options={[
                { value: 'siembra', label: 'Siembra' }, { value: 'crecimiento', label: 'Crecimiento' },
                { value: 'floracion', label: 'Floración' }, { value: 'cosecha', label: 'Cosecha' }, { value: 'completado', label: 'Completado' },
              ]} {...register('estado')} required />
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
                !historialCosechas || historialCosechas.total === 0 ? 'border-amber-200 bg-amber-50'
                  : historialCosechas.rentables > historialCosechas.noRentables ? 'border-green-200 bg-green-50'
                    : historialCosechas.rentables < historialCosechas.noRentables ? 'border-red-200 bg-red-50'
                      : 'border-amber-200 bg-amber-50'
              }`}>
                <h3 className="font-semibold text-gray-900">Historial de cosechas de {String(nombreObservado).trim()}</h3>
                {historialLoading ? <p className="text-sm text-amber-800">Consultando cosechas culminadas de esta planta...</p> : historialCosechas ? <>
                  <p className="text-sm text-amber-900">{historialCosechas.mensaje}</p>
                  {historialCosechas.total > 0 && <>
                    <button type="button" className="text-sm font-semibold text-green-800 underline" onClick={() => setHistorialDetalleAbierto((abierto) => !abierto)}>{historialDetalleAbierto ? 'Ocultar detalles' : 'Ver detalles de las cosechas'}</button>
                    {historialDetalleAbierto && <ul className="space-y-2 pt-1">{historialCosechas.cosechas.map((cosecha) => <li key={cosecha.id} className="flex flex-col gap-1 rounded bg-white/80 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                      <div><strong>{cosecha.rentable ? 'Rentable' : 'No rentable'}</strong>{' · '}{cosecha.cultivo.lote?.nombre || 'Lote sin nombre'}{' · '}{cosecha.fechaCulminacion ? format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy') : 'Sin fecha'}{' · '}Rendimiento: {cosecha.rendimiento ?? '—'} {cosecha.unidadRendimiento || ''}{' · '}Ingresos: ${Number(cosecha.ingresos || 0).toFixed(2)}{' · '}Costos: ${Number(cosecha.costos || 0).toFixed(2)}{' · '}Ganancia neta: ${Number(cosecha.gananciaNeta || 0).toFixed(2)}
                        {(cosecha.productos || []).length > 0 && <ul className="mt-1 list-disc pl-5 text-gray-600">{cosecha.productos!.map((producto, indice) => <li key={`${producto.nombre}-${indice}`}>{producto.nombre} ({producto.tipo}), {producto.cantidad} {producto.unidad}, ${Number(producto.costo).toFixed(2)}</li>)}</ul>}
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
              <Button type="button" size="sm" variant="secondary" onClick={() => setAlbumAgregarAbierto((abierto) => !abierto)}><FiPlus className="mr-2" />Agregar imagen</Button>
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
                  <TextArea label="Descripción" value={albumDescripcion} maxLength={2000} onChange={(event) => setAlbumDescripcion(event.target.value)} rows={3} required />
                  {albumError && <p role="alert" className="text-sm text-red-700">{albumError}</p>}
                  <div className="flex justify-end"><Button type="button" loading={albumGuardando} disabled={!albumArchivo || !albumTitulo.trim() || !albumDescripcion.trim() || !albumNuevaEtapa} onClick={() => void crearImagenAlbum()}>Crear</Button></div>
                </div>
              </div>
            </section>}
            {!albumImages.length ? <p className="py-8 text-center text-sm text-gray-500">Este cultivo aún no tiene imágenes en el álbum.</p> : <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{albumImages.filter((image) => image.etapa === albumEtapa).map((image) => <article key={image.id} className="overflow-hidden rounded-lg border border-gray-200">
                {image.url && <img src={image.url} alt={image.titulo} className="h-48 w-full object-cover" />}
                <div className="space-y-2 p-3"><div className="flex items-start justify-between gap-2"><h4 className="font-semibold">{image.titulo}</h4>{albumCultivo && imagenesPortada[albumCultivo.id] === String(image.id) && <span className="rounded-full bg-green-100 px-2 py-1 text-xs text-green-800">Portada</span>}</div>
                  {image.descripcion && <p className="text-sm text-gray-600">{image.descripcion}</p>}
                  <p className="text-xs text-gray-500">{format(new Date(image.fechaRegistro), 'dd/MM/yyyy')}</p>
                  {albumCultivo && <Button type="button" size="sm" variant="secondary" onClick={() => void seleccionarPortada(albumCultivo, image)}>Usar como portada</Button>}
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

