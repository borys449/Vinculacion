'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import ProtectedRoute from '@/components/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Table from '@/components/ui/Table';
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
} from '@/services/cultivo.service';
import { fincaService, Lote } from '@/services/finca.service';
import { FiPlus, FiEdit, FiTrash2, FiSearch, FiEye, FiCamera, FiUpload, FiX, FiInfo } from 'react-icons/fi';
import { format } from 'date-fns';
import { catalogoCultivos, normalizarNombreCultivo, type OpcionCultivo } from '@/data/catalogoCultivos';

const fechaLocalISO = () => {
  const ahora = new Date();
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
};

export default function CultivosPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  // Redirección de seguridad según rol y área para cultivos
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push('/login');
        return;
      }

      const isAdmin = user.tipo === 'administrador';
      const isCultivos = user.area === 'cultivos';

      if (!isAdmin && !isCultivos) {
        router.push('/dashboard');
      }
    }
  }, [user, authLoading, router]);

  const [cultivos, setCultivos] = useState<Cultivo[]>([]);
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCultivo, setEditingCultivo] = useState<Cultivo | null>(null);
  const [search, setSearch] = useState('');
  const [busquedaPlanta, setBusquedaPlanta] = useState('');
  const [seleccionCatalogo, setSeleccionCatalogo] = useState<OpcionCultivo | null>(null);
  const [productoDraft, setProductoDraft] = useState({ nombre: '', nuevoNombre: '', tipo: 'fertilizante' as 'semilla' | 'fertilizante' | 'insecticida' | 'fungicida' | 'herbicida' | 'otro', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
  const [productoCatalogo, setProductoCatalogo] = useState<string[]>(['Abono orgánico', 'Urea', 'NPK', 'Compost', 'Glifosato', 'Mancozeb', 'Imidacloprid']);
  const [pendingImages, setPendingImages] = useState<{ file: File; titulo: string; descripcion: string; etapa: CultivoImagen['etapa']; preview: string }[]>([]);
  const [albumCultivo, setAlbumCultivo] = useState<Cultivo | null>(null);
  const [albumImages, setAlbumImages] = useState<(CultivoImagen & { url?: string })[]>([]);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumEtapa, setAlbumEtapa] = useState<CultivoImagen['etapa']>('siembra');
  const [historialCosechas, setHistorialCosechas] = useState<HistorialCosechas | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialDetalleAbierto, setHistorialDetalleAbierto] = useState(false);
  const [detalleAbierto, setDetalleAbierto] = useState(false);
  const [detalleCultivo, setDetalleCultivo] = useState<Cultivo | null>(null);
  const [detalleLoading, setDetalleLoading] = useState(false);
  const [cosechaActualizada, setCosechaActualizada] = useState<Record<number, { rendimiento: string; unidadRendimiento: string; ingresos: string; costos: string; observaciones: string }>>({});
  const [fechaInicioCosecha, setFechaInicioCosecha] = useState(fechaLocalISO());
  const [registrarCosechaAbierto, setRegistrarCosechaAbierto] = useState(false);
  const [cerrarCosechaId, setCerrarCosechaId] = useState<number | null>(null);
  const [cierreCosecha, setCierreCosecha] = useState({
    fechaCulminacion: fechaLocalISO(),
    rendimiento: '',
    unidadRendimiento: 'kg',
    ingresos: '',
    costos: '',
    observaciones: '',
  });
  const [cameraOpen, setCameraOpen] = useState(false);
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
      area: 0,
      unidad: 'hectareas',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      rendimiento: 0,
      observaciones: '',
    },
  });
  const nombreObservado = watch('nombre');
  const tipoPlantaObservado = watch('tipoPlanta');

  const candidatosCultivo = (catalogoCultivos.find((categoria) => categoria.id === tipoPlantaObservado)?.cultivos || [])
    .filter((opcion) => normalizarNombreCultivo(opcion.nombre).includes(normalizarNombreCultivo(busquedaPlanta)));

  useEffect(() => {
    if (editingCultivo) return;
    if (tipoPlantaObservado === 'otro') {
      setSeleccionCatalogo(null);
      setBusquedaPlanta('');
      return;
    }
    setSeleccionCatalogo(null);
    setBusquedaPlanta('');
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
      cultivoService.getHarvestHistory(nombre)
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
  }, [modalOpen, editingCultivo, nombreObservado]);

  const fetchCultivos = async () => {
    try {
      const response = await cultivoService.getAll(search);
      if (response.success) {
        setCultivos(response.data);
      }
    } catch (error) {
      console.error('Error fetching cultivos:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'cultivos')) {
      fincaService.getLotes().then((res) => {
        if (res.success) {
          setLotes(res.data.filter((l: any) => l.tipo === 'agricultura'));
        }
      }).catch(console.error);

      const delayDebounceFn = setTimeout(() => {
        fetchCultivos();
      }, 300);

      return () => clearTimeout(delayDebounceFn);
    }
  }, [search, authLoading, user]);

  const onSubmit = async (data: CultivoSchemaType) => {
    try {
      const nombreSeleccionado = seleccionCatalogo?.nombre || (tipoPlantaObservado === 'otro' ? String(data.nombre || '').trim() : '');
      const tipoCultivoElegido = (tipoPlantaObservado === 'otro' ? 'otro' : tipoPlantaObservado) as Cultivo['tipo'];
      if (!nombreSeleccionado) {
        alert('Selecciona un cultivo de los resultados de búsqueda. Para una planta nueva, elige “Otro” y escribe su nombre.');
        return;
      }
      if (!editingCultivo && historialLoading) {
        alert('Espera a que termine la revisión del historial antes de registrar este cultivo.');
        return;
      }
      if (!editingCultivo && historialCosechas && historialCosechas.total > 0
        && !window.confirm(`${historialCosechas.mensaje} ¿Deseas continuar con el registro de la nueva siembra?`)) return;
      if (pendingImages.length && !window.confirm(`Se agregarán ${pendingImages.length} imagen(es) al álbum del cultivo. Después de subirlas no se podrán borrar. ¿Continuar?`)) return;
      const payload = {
        ...data,
        nombre: nombreSeleccionado,
        tipo: tipoCultivoElegido,
        tipoCosecha: seleccionCatalogo?.tipoCosecha || data.tipoCosecha,
        observaciones: data.observaciones?.trim() || '',
        fechaCosechaEstimada: data.fechaCosechaEstimada || null,
        rendimiento: data.rendimiento || null,
      };

      let cultivoId: number;
      if (editingCultivo) {
        await cultivoService.update(editingCultivo.id, payload);
        cultivoId = editingCultivo.id;
      } else {
        const response = await cultivoService.create(payload);
        cultivoId = response.data.id;
      }
      const failedImages: typeof pendingImages = [];
      for (let index = 0; index < pendingImages.length; index += 1) {
        const image = pendingImages[index];
        try {
          if (!image.titulo.trim()) throw new Error('Cada imagen necesita un título.');
          await cultivoService.addImage(cultivoId, image.file, image.titulo.trim(), image.descripcion.trim(), image.etapa);
          URL.revokeObjectURL(image.preview);
        } catch (error) {
          failedImages.push(...pendingImages.slice(index));
          setPendingImages(failedImages);
          throw error;
        }
      }
      fetchCultivos();
      handleCloseModal();
    } catch (error) {
      console.error('Error saving cultivo:', error);
      const apiMessage = (error as any)?.response?.data?.message;
      alert(apiMessage
        ? `No se pudo guardar el cultivo o alguna imagen: ${apiMessage}`
        : 'No se pudo guardar el cultivo o alguna imagen. Revisa tu conexión e inténtalo de nuevo. Las imágenes que sí se subieron ya están en el álbum.');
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
      addPendingFiles([photo]);
      setCameraOpen(false);
      setCameraError('');
    }, 'image/jpeg', 0.92);
  };

  const cargarDetalleCultivo = async (cultivoId: number) => {
    setDetalleLoading(true);
    try {
      const response = await cultivoService.getById(cultivoId);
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
    setDetalleAbierto(true);
    setRegistrarCosechaAbierto(false);
    setCerrarCosechaId(null);
    await cargarDetalleCultivo(cultivoId);
  };

  const cerrarDetalleCultivo = () => {
    setCosechaActualizada({});
    setDetalleAbierto(false);
    setDetalleCultivo(null);
    setRegistrarCosechaAbierto(false);
    setCerrarCosechaId(null);
  };

  const iniciarCosecha = async () => {
    if (!detalleCultivo) return;
    try {
      await cultivoService.startHarvest(detalleCultivo.id, fechaInicioCosecha);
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
      ingresos: String(cosecha.ingresos ?? ''),
      costos: String(cosecha.costos ?? ''),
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

  const actualizarCampoSeguimiento = (cosechaId: number, campo: 'rendimiento' | 'unidadRendimiento' | 'ingresos' | 'costos' | 'observaciones', valor: string) => {
    setCosechaActualizada((actual) => {
      const cosecha = detalleCultivo?.cosechas?.find((item) => item.id === cosechaId);
      const previo = actual[cosechaId] || {
        rendimiento: String(cosecha?.rendimiento ?? ''),
        unidadRendimiento: cosecha?.unidadRendimiento || 'kg',
        ingresos: String(cosecha?.ingresos ?? ''),
        costos: String(cosecha?.costos ?? ''),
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
      await cultivoService.closeHarvest(cerrarCosechaId, {
        fechaCulminacion: cierreCosecha.fechaCulminacion,
        rendimiento: Number(seguimiento?.rendimiento ?? cosechaCierre?.rendimiento ?? 0),
        unidadRendimiento: seguimiento?.unidadRendimiento ?? cosechaCierre?.unidadRendimiento ?? cierreCosecha.unidadRendimiento,
        ingresos: Number(seguimiento?.ingresos ?? cosechaCierre?.ingresos ?? 0),
        costos: Number(seguimiento?.costos ?? cosechaCierre?.costos ?? 0),
        observaciones: seguimiento?.observaciones ?? cosechaCierre?.observaciones ?? cierreCosecha.observaciones,
        productos: cosechaCierre?.productos || [],
      });
      setCerrarCosechaId(null);
      await cargarDetalleCultivo(detalleCultivo.id);
      fetchCultivos();
      await actualizarHistorialVisible(detalleCultivo.nombre);
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo culminar la cosecha.');
    }
  };

  const openAlbum = async (cultivo: Cultivo) => {
    setAlbumCultivo(cultivo);
    setAlbumImages([]);
    setAlbumEtapa('siembra');
    setAlbumLoading(true);
    try {
      const response = await cultivoService.getImages(cultivo.id);
      const imagesWithUrls = await Promise.all(response.data.map(async (image) => ({
        ...image,
        url: await cultivoService.getImageUrl(image.id),
      })));
      setAlbumImages(imagesWithUrls);
    } catch (error) {
      console.error('Error cargando el álbum:', error);
      alert('No se pudo cargar el álbum de este cultivo.');
    } finally {
      setAlbumLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Está seguro de eliminar este cultivo?')) {
      try {
        await cultivoService.delete(id);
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
    const categoria = catalogoCultivos.find((item) => item.id === cultivo.tipo);
    const opcion = categoria?.cultivos.find((item) => normalizarNombreCultivo(item.nombre) === normalizarNombreCultivo(cultivo.nombre)) || null;
    setSeleccionCatalogo(opcion);
    setBusquedaPlanta(cultivo.nombre);
    reset({
      nombre: cultivo.nombre,
      tipo: cultivo.tipo as any,
      tipoCosecha: cultivo.tipoCosecha || 'unica',
      tipoPlanta: catalogoCultivos.some((categoria) => categoria.id === cultivo.tipo) ? cultivo.tipo : 'otro',
      area: cultivo.area,
      unidad: cultivo.unidad as any,
      loteId: (cultivo as any).loteId || undefined,
      fechaSiembra: cultivo.fechaSiembra ? cultivo.fechaSiembra.split('T')[0] : '',
      fechaCosechaEstimada: cultivo.fechaCosechaEstimada ? cultivo.fechaCosechaEstimada.split('T')[0] : '',
      estado: cultivo.estado as any,
      rendimiento: cultivo.rendimiento || 0,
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
    reset({
      nombre: '',
      tipo: 'vegetal',
      tipoCosecha: 'unica',
      tipoPlanta: '',
      area: 0,
      unidad: 'hectareas',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      rendimiento: 0,
      observaciones: '',
    });
  };

  const iniciarNuevoCultivo = () => {
    setEditingCultivo(null);
    setSeleccionCatalogo(null);
    setBusquedaPlanta('');
    pendingImages.forEach((image) => URL.revokeObjectURL(image.preview));
    setPendingImages([]);
    reset({
      nombre: '', tipo: 'vegetal', tipoCosecha: 'unica', tipoPlanta: '', area: 0,
      unidad: 'hectareas', loteId: undefined, fechaSiembra: '',
      estado: 'siembra', fechaCosechaEstimada: '', rendimiento: 0, observaciones: '',
    });
    setModalOpen(true);
  };

  const closeAlbum = () => {
    albumImages.forEach((image) => image.url && URL.revokeObjectURL(image.url));
    setAlbumImages([]);
    setAlbumCultivo(null);
  };

  const etapasAlbum: { id: CultivoImagen['etapa']; label: string }[] = [
    { id: 'siembra', label: 'Siembra' },
    { id: 'crecimiento', label: 'Crecimiento' },
    { id: 'cosecha', label: 'Cosecha' },
  ];

  const columns = [
    { key: 'nombre', label: 'Nombre' },
    {
      key: 'tipo',
      label: 'Tipo',
      render: (value: string) => value.charAt(0).toUpperCase() + value.slice(1),
    },
    {
      key: 'area',
      label: 'Área',
      render: (value: number, row: Cultivo) => `${value} ${row.unidad}`,
    },
    { key: 'lote', label: 'Lote', render: (_: any, row: Cultivo) => row.lote?.nombre || '—' },
    {
      key: 'estado',
      label: 'Estado',
      render: (value: string) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            value === 'completado'
              ? 'bg-green-100 text-green-800'
              : value === 'cosecha'
              ? 'bg-yellow-100 text-yellow-800'
              : 'bg-blue-100 text-blue-800'
          }`}
        >
          {value.charAt(0).toUpperCase() + value.slice(1)}
        </span>
      ),
    },
    {
      key: 'fechaSiembra',
      label: 'Fecha Siembra',
      render: (value: string) => format(new Date(value), 'dd/MM/yyyy'),
    },
    {
      key: 'acciones',
      label: 'Acciones',
      render: (_: any, row: Cultivo) => (
        <div className="flex space-x-2">
          <button
            onClick={() => void abrirDetalleCultivo(row.id)}
            className="text-purple-600 hover:text-purple-800"
            aria-label={`Ver detalle de ${row.nombre}`}
            title="Ver detalle y cosechas"
          >
            <FiInfo />
          </button>
          <button
            onClick={() => openAlbum(row)}
            className="text-green-600 hover:text-green-800"
            aria-label={`Ver álbum de ${row.nombre}`}
            title="Ver álbum"
          >
            <FiEye />
          </button>
          <button
            onClick={() => handleEdit(row)}
            className="text-blue-600 hover:text-blue-800"
          >
            <FiEdit />
          </button>
          <button
            onClick={() => handleDelete(row.id)}
            className="text-red-600 hover:text-red-800"
          >
            <FiTrash2 />
          </button>
        </div>
      ),
    },
  ];

  const registrarProductoCosecha = async (cosecha: Cosecha) => {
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
      const seguimientoPendiente = cosechaActualizada[cosecha.id];
      const productos = cosecha.productos || [];
      const costosProductos = productos.reduce((total, producto) => total + Number(producto.costo || 0), 0);
      const costosBase = Math.max(0, Number(cosecha.costos || 0) - costosProductos);
      await cultivoService.updateHarvest(cosecha.id, {
        productos: [...(cosecha.productos || []), nuevo],
        rendimiento: Number(seguimientoPendiente?.rendimiento ?? cosecha.rendimiento ?? 0),
        unidadRendimiento: seguimientoPendiente?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg',
        ingresos: Number(seguimientoPendiente?.ingresos ?? cosecha.ingresos ?? 0),
        costos: Math.max(costosBase, Number(seguimientoPendiente?.costos ?? costosBase)) + costosProductos + Number(nuevo.costo),
        observaciones: seguimientoPendiente?.observaciones ?? cosecha.observaciones ?? '',
      });
      setProductoDraft({ nombre: '', nuevoNombre: '', tipo: 'fertilizante', cantidad: '', unidad: '', costo: '', fecha: fechaLocalISO(), observaciones: '' });
      setProductoCatalogo((catalogo) => catalogo.some((nombre) => normalizarNombreCultivo(nombre) === normalizarNombreCultivo(nuevo.nombre)) ? catalogo : [...catalogo, nuevo.nombre]);
      await cargarDetalleCultivo(detalleCultivo.id);
      setCosechaActualizada((actual) => { const { [cosecha.id]: _, ...resto } = actual; return resto; });
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo registrar el producto en la cosecha.');
    }
  };

  const guardarSeguimientoCosecha = async (cosecha: Cosecha) => {
    if (!detalleCultivo) return;
    try {
      const seguimiento = cosechaActualizada[cosecha.id];
      const productos = cosecha.productos || [];
      const costoProductos = productos.reduce((total, producto) => total + Number(producto.costo || 0), 0);
      const costosBase = Math.max(0, Number(cosecha.costos || 0) - costoProductos);
      const costosIngresados = Number(seguimiento?.costos ?? cosecha.costos ?? 0);
      await cultivoService.updateHarvest(cosecha.id, {
        rendimiento: Number(cosechaActualizada[cosecha.id]?.rendimiento ?? cosecha.rendimiento ?? 0),
        unidadRendimiento: cosechaActualizada[cosecha.id]?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg',
        ingresos: Number(cosechaActualizada[cosecha.id]?.ingresos ?? cosecha.ingresos ?? 0),
        costos: Math.max(costosBase + costoProductos, costosIngresados),
        observaciones: cosechaActualizada[cosecha.id]?.observaciones ?? cosecha.observaciones ?? '',
        productos: cosecha.productos || [],
      });
      await cargarDetalleCultivo(detalleCultivo.id);
      setCosechaActualizada((actual) => { const { [cosecha.id]: _, ...resto } = actual; return resto; });
      return true;
    } catch (error: any) {
      alert(error.response?.data?.message || 'No se pudo guardar el seguimiento.');
      return false;
    }
  };

  const actualizarHistorialVisible = async (nombre: string) => {
    const nombreBuscado = nombre.trim();
    if (nombreBuscado.length < 3) return;
    try {
      const historial = await cultivoService.getHarvestHistory(nombreBuscado);
      setHistorialCosechas(historial.data);
    } catch (error) {
      console.error('Error actualizando el historial de cosechas:', error);
    }
  };

  // Pantalla de carga mientras valida permisos
  if (authLoading || (!user || (user.tipo !== 'administrador' && user.area !== 'cultivos'))) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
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
      <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-600"></div>
            </div>
          ) : (
            <Table columns={columns} data={cultivos} />
          )}
        </Card>

        <Modal
          isOpen={modalOpen}
          onClose={handleCloseModal}
          title={editingCultivo ? 'Editar Cultivo' : 'Nuevo Cultivo'}
          size="lg"
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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

              {tipoPlantaObservado === 'otro' ? (
                <>
                  <Input
                    label="Nombre de la nueva planta"
                    error={errors.nombre?.message}
                    value={busquedaPlanta}
                    onChange={(event) => {
                      setBusquedaPlanta(event.target.value);
                      setValue('nombre', event.target.value, { shouldValidate: true });
                    }}
                    placeholder="Escribe el nombre"
                    required
                  />
                  <Select
                    label="Tipo de cosecha"
                    error={errors.tipoCosecha?.message}
                    options={[{ value: 'unica', label: 'Una cosecha' }, { value: 'multiple', label: 'Varias cosechas' }]}
                    {...register('tipoCosecha')}
                    required
                  />
                </>
              ) : (
                <div className="space-y-2">
                  <Input
                    label="Buscar cultivo"
                    value={busquedaPlanta}
                    onChange={(event) => { setBusquedaPlanta(event.target.value); setSeleccionCatalogo(null); setValue('nombre', ''); }}
                    placeholder="Escribe para filtrar y luego selecciona"
                    disabled={!tipoPlantaObservado}
                  />
                  {errors.nombre?.message && <p className="text-sm text-red-600">{errors.nombre.message}</p>}
                  <div className="max-h-44 space-y-1 overflow-auto rounded border p-2">
                    {!tipoPlantaObservado ? <p className="text-sm text-gray-500">Primero selecciona el tipo de planta.</p> : candidatosCultivo.length ? candidatosCultivo.map((opcion) => (
                      <button key={opcion.nombre} type="button" onClick={() => {
                        setSeleccionCatalogo(opcion);
                        setBusquedaPlanta(opcion.nombre);
                        setValue('nombre', opcion.nombre, { shouldValidate: true });
                        setValue('tipoCosecha', opcion.tipoCosecha);
                      }} className={`block w-full rounded px-3 py-2 text-left text-sm ${seleccionCatalogo?.nombre === opcion.nombre ? 'bg-green-100 font-semibold text-green-900' : 'hover:bg-gray-100'}`}>
                        {opcion.nombre} <span className="text-xs text-gray-500">· {opcion.tipoCosecha === 'unica' ? 'una cosecha' : 'varias cosechas'}</span>
                      </button>
                    )) : <p className="text-sm text-gray-500">No hay coincidencias. Usa “Otro” si no está en el catálogo.</p>}
                  </div>
                  {seleccionCatalogo && <p className="text-xs text-green-800">Seleccionado: {seleccionCatalogo.nombre}. Tipo de cosecha: {seleccionCatalogo.tipoCosecha === 'unica' ? 'única' : 'múltiple'}.</p>}
                </div>
              )}
              <input type="hidden" {...register('nombre')} />
              <input type="hidden" {...register('tipo')} />
              <input type="hidden" {...register('tipoCosecha')} />

              <Input
                label="Área"
                type="number"
                step="0.01"
                error={errors.area?.message}
                {...register('area', { valueAsNumber: true })}
                required
              />

              <Select
                label="Unidad"
                error={errors.unidad?.message}
                options={[
                  { value: 'metros', label: 'Metros cuadrados' },
                  { value: 'hectareas', label: 'Hectáreas' },
                ]}
                {...register('unidad')}
                required
              />

              <Select
                label="Lote Agrícola (Obligatorio)"
                error={errors.loteId?.message}
                options={[
                  { value: '', label: lotes.length === 0 ? 'Sin lotes agrícolas disponibles (cree uno primero)' : 'Seleccione un lote...' },
                  ...lotes.map((l) => ({ value: String(l.id), label: `${l.nombre} (ID: ${l.id})` })),
                ]}
                {...register('loteId')}
                required
              />

              <Select
                label="Estado"
                error={errors.estado?.message}
                options={[
                  { value: 'siembra', label: 'Siembra' },
                  { value: 'crecimiento', label: 'Crecimiento' },
                  { value: 'floracion', label: 'Floración' },
                  { value: 'cosecha', label: 'Cosecha' },
                  { value: 'completado', label: 'Completado' },
                ]}
                {...register('estado')}
                required
              />

              <Input
                label="Fecha de Siembra"
                type="date"
                error={errors.fechaSiembra?.message}
                {...register('fechaSiembra')}
                required
              />

              <Input
                label="Fecha de Cosecha Estimada"
                type="date"
                error={errors.fechaCosechaEstimada?.message}
                {...register('fechaCosechaEstimada')}
              />

              <Input
                label="Rendimiento"
                type="number"
                step="0.01"
                error={errors.rendimiento?.message}
                {...register('rendimiento', { valueAsNumber: true })}
              />
            </div>

            <TextArea
              label="Observaciones"
              error={errors.observaciones?.message}
              {...register('observaciones')}
              rows={3}
            />

              {!editingCultivo && String(nombreObservado || '').trim().length >= 3 && (
                <section className={`space-y-2 rounded-lg border p-4 ${
                  !historialCosechas || historialCosechas.total === 0
                    ? 'border-amber-200 bg-amber-50'
                    : historialCosechas.rentables > historialCosechas.noRentables
                      ? 'border-green-200 bg-green-50'
                      : historialCosechas.rentables < historialCosechas.noRentables
                        ? 'border-red-200 bg-red-50'
                        : 'border-amber-200 bg-amber-50'
                }`}>
                  <h3 className="font-semibold text-gray-900">Historial de cosechas de {String(nombreObservado).trim()}</h3>
                  {historialLoading ? (
                    <p className="text-sm text-amber-800">Consultando cosechas culminadas de esta planta...</p>
                  ) : historialCosechas ? (
                    <>
                      <p className="text-sm text-amber-900">{historialCosechas.mensaje}</p>
                      {historialCosechas.total > 0 && (
                        <>
                          <button
                            type="button"
                            className="text-sm font-semibold text-green-800 underline"
                            onClick={() => setHistorialDetalleAbierto((abierto) => !abierto)}
                          >
                            {historialDetalleAbierto ? 'Ocultar detalles' : 'Ver detalles de las cosechas'}
                          </button>
                          {historialDetalleAbierto && (
                            <ul className="space-y-2 pt-1">
                              {historialCosechas.cosechas.map((cosecha) => (
                                <li key={cosecha.id} className="flex flex-col gap-1 rounded bg-white/80 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <strong>{cosecha.rentable ? 'Rentable' : 'No rentable'}</strong>
                                {' · '}{cosecha.cultivo.lote?.nombre || 'Lote sin nombre'}
                                {' · '}{cosecha.fechaCulminacion ? format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy') : 'Sin fecha'}
                                {' · '}Rendimiento: {cosecha.rendimiento ?? '—'} {cosecha.unidadRendimiento || ''}
                                {' · '}Ingresos: ${Number(cosecha.ingresos || 0).toFixed(2)}
                                {' · '}Costos: ${Number(cosecha.costos || 0).toFixed(2)}
                                {' · '}Ganancia neta: ${Number(cosecha.gananciaNeta || 0).toFixed(2)}
                                {(cosecha.productos || []).length > 0 && <ul className="mt-1 list-disc pl-5 text-gray-600">{cosecha.productos!.map((producto, indice) => <li key={`${producto.nombre}-${indice}`}>{producto.nombre} ({producto.tipo}), {producto.cantidad} {producto.unidad}, ${Number(producto.costo).toFixed(2)}</li>)}</ul>}
                              </div>
                                  <button
                                    type="button"
                                    className="self-start font-semibold text-green-800 underline sm:self-auto"
                                    onClick={() => void abrirDetalleCultivo(cosecha.cultivo.id)}
                                  >
                                    Abrir cultivo
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-sm text-amber-800">No se pudo consultar el historial por ahora.</p>
                  )}
                  <p className="text-xs text-amber-800">Solo se cuentan cosechas culminadas. Los cultivos en curso no afectan este resumen.</p>
                </section>
              )}

            <section className="border border-gray-200 rounded-lg p-4 space-y-3">
              <div>
                <h3 className="font-semibold text-gray-900">Álbum de imágenes</h3>
                <p className="text-sm text-gray-500">Las fotos se agregarán a este cultivo y no se podrán borrar después de subirlas. JPG, PNG o WebP; máximo 5 MB por imagen.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" icon={<FiCamera />} onClick={() => { setCameraError(''); setCameraOpen(true); }}>Tomar foto</Button>
                <Button type="button" variant="secondary" icon={<FiUpload />} onClick={() => importInput.current?.click()}>Importar imágenes</Button>
              </div>
              <input ref={importInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => { addPendingFiles(event.target.files); event.target.value = ''; }} />
              {pendingImages.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {pendingImages.map((image, index) => (
                    <div key={`${image.file.name}-${index}`} className="flex gap-3 border rounded-lg p-3">
                      <img src={image.preview} alt="Vista previa" className="w-20 h-20 rounded object-cover" />
                      <div className="flex-1 space-y-2 min-w-0">
                        <Input label="Título" value={image.titulo} maxLength={150} onChange={(event) => setPendingImages((items) => items.map((item, i) => i === index ? { ...item, titulo: event.target.value } : item))} required />
                        <TextArea label="Descripción" value={image.descripcion} rows={2} maxLength={2000} onChange={(event) => setPendingImages((items) => items.map((item, i) => i === index ? { ...item, descripcion: event.target.value } : item))} />
                        <Select
                          label="Etapa del cultivo"
                          value={image.etapa}
                          onChange={(event) => setPendingImages((items) => items.map((item, i) => i === index ? { ...item, etapa: event.target.value as CultivoImagen['etapa'] } : item))}
                          options={etapasAlbum.map((etapa) => ({ value: etapa.id, label: etapa.label }))}
                        />
                      </div>
                      <button type="button" aria-label="Quitar imagen pendiente" className="text-gray-500 hover:text-red-600 self-start" onClick={() => { URL.revokeObjectURL(image.preview); setPendingImages((items) => items.filter((_, i) => i !== index)); }}><FiX /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="flex justify-end space-x-3 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={handleCloseModal}
              >
                Cancelar
              </Button>
              <Button type="submit" variant="primary">
                {editingCultivo ? 'Actualizar' : 'Crear'}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal isOpen={Boolean(albumCultivo)} onClose={closeAlbum} title={albumCultivo ? `Álbum: ${albumCultivo.nombre}` : 'Álbum'} size="xl">
          <div className="mb-5 flex flex-wrap gap-2 border-b border-gray-200 pb-3" role="tablist" aria-label="Etapas del álbum">
            {etapasAlbum.map((etapa) => (
              <button
                key={etapa.id}
                type="button"
                role="tab"
                aria-selected={albumEtapa === etapa.id}
                onClick={() => setAlbumEtapa(etapa.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium ${albumEtapa === etapa.id ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                {etapa.label} ({albumImages.filter((image) => image.etapa === etapa.id).length})
              </button>
            ))}
          </div>
          {albumLoading ? <div className="py-10 text-center">Cargando imágenes...</div> : albumImages.filter((image) => image.etapa === albumEtapa).length === 0 ? (
            <div className="py-10 text-center text-gray-500">Aún no hay imágenes en esta etapa del cultivo.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {albumImages.filter((image) => image.etapa === albumEtapa).map((image) => (
                <article key={image.id} className="overflow-hidden rounded-lg border border-gray-200">
                  {image.url && <img src={image.url} alt={image.titulo} className="w-full h-52 object-cover" />}
                  <div className="p-4">
                    <h4 className="font-semibold text-gray-900">{image.titulo}</h4>
                    {image.descripcion && <p className="mt-1 text-sm text-gray-600 whitespace-pre-wrap">{image.descripcion}</p>}
                    <p className="mt-2 text-xs text-gray-500">{format(new Date(image.fechaRegistro), 'dd/MM/yyyy HH:mm')}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
          {albumCultivo && <p className="mt-4 text-sm text-gray-500">Para agregar más imágenes, abre Editar en este cultivo. Las imágenes subidas no se pueden borrar.</p>}
        </Modal>

        <Modal isOpen={cameraOpen} onClose={() => setCameraOpen(false)} title="Tomar foto" size="lg">
          <div className="space-y-4">
            {cameraError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{cameraError}</p>}
            <div className="overflow-hidden rounded-lg bg-black">
              <video ref={cameraVideo} autoPlay playsInline muted className="max-h-[60vh] w-full object-contain" />
            </div>
            <p className="text-sm text-gray-500">Permite el acceso a la cámara cuando el navegador lo solicite. La foto se añadirá como imagen pendiente para revisar antes de guardarla.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setCameraOpen(false)}>Cancelar</Button>
              <Button type="button" icon={<FiCamera />} onClick={capturePhoto} disabled={!cameraStream}>Capturar foto</Button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={detalleAbierto}
          onClose={cerrarDetalleCultivo}
          title={detalleCultivo ? `Detalle del cultivo: ${detalleCultivo.nombre}` : 'Detalle del cultivo'}
          size="xl"
        >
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
                <p><strong>Área:</strong> {detalleCultivo.area} {detalleCultivo.unidad}</p>
              </section>

              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">Cosechas</h3>
                    <p className="text-sm text-gray-500">Solo las culminadas se incluyen en el aviso de rentabilidad.</p>
                  </div>
                  {(detalleCultivo.tipoCosecha === 'multiple' || !(detalleCultivo.cosechas || []).length)
                    && !(detalleCultivo.cosechas || []).some((cosecha) => cosecha.estado === 'en_curso')
                    && !registrarCosechaAbierto && (
                      <Button type="button" size="sm" onClick={() => {
                        setFechaInicioCosecha(fechaLocalISO());
                        setRegistrarCosechaAbierto(true);
                      }}>
                        Registrar cosecha
                      </Button>
                  )}
                </div>

                {registrarCosechaAbierto && (
                  <form
                    className="flex flex-col gap-3 rounded-lg border border-green-200 bg-green-50 p-4 sm:flex-row sm:items-end"
                    onSubmit={(event) => { event.preventDefault(); void iniciarCosecha(); }}
                  >
                    <Input label="Fecha de inicio" type="date" value={fechaInicioCosecha} onChange={(event) => setFechaInicioCosecha(event.target.value)} required />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm">Iniciar cosecha</Button>
                      <Button type="button" size="sm" variant="secondary" onClick={() => setRegistrarCosechaAbierto(false)}>Cancelar</Button>
                    </div>
                  </form>
                )}

                {(detalleCultivo.cosechas || []).length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">Aún no hay cosechas registradas.</p>
                ) : (
                  <div className="space-y-3">
                    {(detalleCultivo.cosechas || []).map((cosecha) => {
                      const registrosCosecha = cosecha.registros || [];
                      const rentable = Number(cosecha.gananciaNeta || 0) > 0;
                      return (
                        <article key={cosecha.id} className="rounded-lg border border-gray-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h4 className="font-semibold text-gray-900">Cosecha iniciada el {format(new Date(`${cosecha.fechaInicio}T00:00:00`), 'dd/MM/yyyy')}</h4>
                              <p className="text-sm text-gray-500">
                                Estado: {cosecha.estado === 'culminada' ? 'Culminada' : 'En curso'}
                                {cosecha.fechaCulminacion && ` · Culminada el ${format(new Date(`${cosecha.fechaCulminacion}T00:00:00`), 'dd/MM/yyyy')}`}
                              </p>
                            </div>
                            {cosecha.estado === 'culminada' ? (
                              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${rentable ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                                {rentable ? 'Rentable' : 'No rentable'}
                              </span>
                            ) : (
                              <Button type="button" size="sm" variant="secondary" onClick={() => {
                                void guardarSeguimientoCosecha(cosecha).then((guardado) => { if (guardado) prepararCierreCosecha(cosecha); });
                              }}>
                                Culminar cosecha
                              </Button>
                            )}
                          </div>

                            {cosecha.estado === 'en_curso' && (
                              <div className="mt-4 space-y-4 border-t pt-4">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Input label="Rendimiento acumulado" type="number" min="0" step="0.01" value={cosechaActualizada[cosecha.id]?.rendimiento ?? cosecha.rendimiento ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'rendimiento', event.target.value)} />
                                  <Select label="Unidad de rendimiento" value={cosechaActualizada[cosecha.id]?.unidadRendimiento ?? cosecha.unidadRendimiento ?? 'kg'} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'unidadRendimiento', event.target.value)} options={[
                                    { value: 'kg', label: 'kg' }, { value: 'quintales', label: 'Quintales' }, { value: 'toneladas', label: 'Toneladas' }, { value: 'sacos', label: 'Sacos' }, { value: 'cajas', label: 'Cajas' }, { value: 'unidades', label: 'Unidades' },
                                  ]} />
                                  <Input label="Ingresos acumulados ($)" type="number" min="0" step="0.01" value={cosechaActualizada[cosecha.id]?.ingresos ?? cosecha.ingresos ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'ingresos', event.target.value)} />
                                  <Input label="Costos acumulados ($)" type="number" min="0" step="0.01" value={cosechaActualizada[cosecha.id]?.costos ?? cosecha.costos ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'costos', event.target.value)} />
                                  <div className="sm:col-span-2"><TextArea label="Observaciones del ciclo" rows={2} value={cosechaActualizada[cosecha.id]?.observaciones ?? cosecha.observaciones ?? ''} onChange={(event) => actualizarCampoSeguimiento(cosecha.id, 'observaciones', event.target.value)} /></div>
                                </div>
                                <div className="flex justify-end"><Button type="button" size="sm" variant="secondary" onClick={() => void guardarSeguimientoCosecha(cosecha)}>Guardar seguimiento</Button></div>

                                <div className="rounded-lg border bg-gray-50 p-4">
                                  <h5 className="font-semibold">Productos usados durante esta cosecha</h5>
                                  <p className="mb-3 text-xs text-gray-600">Cada producto queda guardado en la cosecha y aumenta sus costos acumulados.</p>
                                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <Select label="Producto" value={productoDraft.nombre} onChange={(event) => setProductoDraft((actual) => ({ ...actual, nombre: event.target.value === '__nuevo__' ? '' : event.target.value }))} options={[{ value: '', label: 'Selecciona un producto' }, ...productoCatalogo.map((nombre) => ({ value: nombre, label: nombre })), { value: '__nuevo__', label: 'Agregar producto nuevo…' }]} />
                                    <Select label="Tipo de producto" value={productoDraft.tipo} onChange={(event) => setProductoDraft((actual) => ({ ...actual, tipo: event.target.value as typeof actual.tipo }))} options={[
                                      { value: 'semilla', label: 'Semilla' }, { value: 'fertilizante', label: 'Fertilizante / abono' }, { value: 'insecticida', label: 'Insecticida' }, { value: 'fungicida', label: 'Fungicida' }, { value: 'herbicida', label: 'Herbicida' }, { value: 'otro', label: 'Otro' },
                                    ]} />
                                    <Input label="Cantidad" type="number" min="0" step="0.01" value={productoDraft.cantidad} onChange={(event) => setProductoDraft((actual) => ({ ...actual, cantidad: event.target.value }))} />
                                    <Input label="Unidad" value={productoDraft.unidad} onChange={(event) => setProductoDraft((actual) => ({ ...actual, unidad: event.target.value }))} placeholder="kg, litros, sacos…" />
                                    <Input label="Costo del producto ($)" type="number" min="0" step="0.01" value={productoDraft.costo} onChange={(event) => setProductoDraft((actual) => ({ ...actual, costo: event.target.value }))} />
                                    <Input label="Fecha de uso" type="date" value={productoDraft.fecha} onChange={(event) => setProductoDraft((actual) => ({ ...actual, fecha: event.target.value }))} />
                                    <div className="sm:col-span-2"><TextArea label="Observaciones" rows={2} value={productoDraft.observaciones} onChange={(event) => setProductoDraft((actual) => ({ ...actual, observaciones: event.target.value }))} /></div>
                                  </div>
                                  <div className="mt-3 flex justify-end"><Button type="button" size="sm" onClick={() => void registrarProductoCosecha(cosecha)}>Añadir producto a la cosecha</Button></div>
                                  {(cosecha.productos || []).length > 0 && <ul className="mt-3 space-y-1 text-sm">{cosecha.productos!.map((producto, index) => <li key={`${producto.nombre}-${index}`} className="flex justify-between gap-2"><span>{producto.nombre} · {producto.cantidad} {producto.unidad}</span><span>${Number(producto.costo).toFixed(2)}</span></li>)}</ul>}
                                  {!productoDraft.nombre && <div className="mt-3 flex gap-2"><Input label="Nombre del producto nuevo" value={productoDraft.nuevoNombre} onChange={(event) => setProductoDraft((actual) => ({ ...actual, nuevoNombre: event.target.value }))} /><Button type="button" size="sm" onClick={prepararProducto}>Agregar al catálogo</Button></div>}
                                </div>

                                {cerrarCosechaId === cosecha.id ? (
                                  <form className="rounded border border-amber-200 bg-amber-50 p-4" onSubmit={culminarCosecha}>
                                    <h5 className="font-semibold">Confirmar culminación</h5>
                                    <p className="mb-3 text-sm">Los datos que guardaste durante la cosecha se incluirán en el historial de rentabilidad. Puedes seguir actualizándolos mientras no la culmines.</p>
                                    <Input label="Fecha de culminación" type="date" value={cierreCosecha.fechaCulminacion} min={cosecha.fechaInicio} onChange={(event) => setCierreCosecha((actual) => ({ ...actual, fechaCulminacion: event.target.value }))} required />
                                    <div className="mt-3 flex justify-end gap-2">
                                      <Button type="button" size="sm" variant="secondary" onClick={() => setCerrarCosechaId(null)}>Cancelar</Button>
                                      <Button type="submit" size="sm">Guardar y culminar</Button>
                                    </div>
                                  </form>
                                ) : null}
                              </div>
                            )}

                            {cosecha.estado === 'culminada' && (
                            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                              <div><dt className="text-gray-500">Rendimiento</dt><dd className="font-semibold">{cosecha.rendimiento} {cosecha.unidadRendimiento}</dd></div>
                              <div><dt className="text-gray-500">Ingresos</dt><dd className="font-semibold">${Number(cosecha.ingresos || 0).toFixed(2)}</dd></div>
                              <div><dt className="text-gray-500">Costos</dt><dd className="font-semibold">${Number(cosecha.costos || 0).toFixed(2)}</dd></div>
                              <div><dt className="text-gray-500">Ganancia neta</dt><dd className="font-semibold">${Number(cosecha.gananciaNeta || 0).toFixed(2)}</dd></div>
                            </dl>
                          )}

                          {registrosCosecha.length > 0 && (
                            <div className="mt-4 border-t pt-3">
                              <h5 className="mb-2 text-sm font-semibold">Registros asociados y productos utilizados</h5>
                              <ul className="space-y-1 text-sm text-gray-600">
                                {registrosCosecha.map((registro: any) => (
                                  <li key={registro.id} className="flex flex-wrap justify-between gap-2">
                                    <span>{registro.categoria}: {registro.descripcion}</span>
                                    <span>Costos ${Number(registro.costo || 0).toFixed(2)} · Ingresos ${Number(registro.ingresos || 0).toFixed(2)}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="text-lg font-semibold text-gray-900">Registros y productos de este cultivo</h3>
                {(detalleCultivo.registros || []).length === 0 ? (
                  <p className="text-sm text-gray-500">Este cultivo todavía no tiene registros contables asociados.</p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto">
                    {(detalleCultivo.registros || []).map((registro: any) => (
                      <article key={registro.id} className="rounded border border-gray-200 p-3 text-sm">
                        <div className="flex flex-wrap justify-between gap-2">
                          <strong>{registro.categoria}</strong>
                          <span className="text-gray-500">{format(new Date(registro.fecha), 'dd/MM/yyyy')}</span>
                        </div>
                        <p className="text-gray-700">{registro.descripcion}</p>
                        <p className="mt-1 text-xs text-gray-500">Costo ${Number(registro.costo || 0).toFixed(2)} · Ingresos ${Number(registro.ingresos || 0).toFixed(2)}{registro.cosechaId ? ` · Asociado a cosecha #${registro.cosechaId}` : ''}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </Modal>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
