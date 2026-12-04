'use client';

import { useEffect, useRef, useState } from 'react';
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
  Cultivo,
  CultivoImagen,
} from '@/services/cultivo.service';
import { fincaService, Lote } from '@/services/finca.service';
import { FiPlus, FiEdit, FiTrash2, FiSearch, FiEye, FiCamera, FiUpload, FiX } from 'react-icons/fi';
import { format } from 'date-fns';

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
  const [pendingImages, setPendingImages] = useState<{ file: File; titulo: string; descripcion: string; etapa: CultivoImagen['etapa']; preview: string }[]>([]);
  const [albumCultivo, setAlbumCultivo] = useState<Cultivo | null>(null);
  const [albumImages, setAlbumImages] = useState<(CultivoImagen & { url?: string })[]>([]);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [albumEtapa, setAlbumEtapa] = useState<CultivoImagen['etapa']>('siembra');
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
    formState: { errors },
  } = useForm<CultivoSchemaType>({
    resolver: zodResolver(cultivoSchema),
    defaultValues: {
      nombre: '',
      tipo: 'vegetal',
      area: 0,
      unidad: 'hectareas',
      ubicacion: '',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      rendimiento: 0,
      observaciones: '',
    },
  });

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
      if (pendingImages.length && !window.confirm(`Se agregarán ${pendingImages.length} imagen(es) al álbum del cultivo. Después de subirlas no se podrán borrar. ¿Continuar?`)) return;
      const payload = {
        ...data,
        nombre: data.nombre.trim(),
        ubicacion: data.ubicacion.trim(),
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
      } catch (error) {
        console.error('Error deleting cultivo:', error);
      }
    }
  };

  const handleEdit = (cultivo: Cultivo) => {
    setEditingCultivo(cultivo);
    reset({
      nombre: cultivo.nombre,
      tipo: cultivo.tipo as any,
      area: cultivo.area,
      unidad: cultivo.unidad as any,
      ubicacion: cultivo.ubicacion,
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
    reset({
      nombre: '',
      tipo: 'vegetal',
      area: 0,
      unidad: 'hectareas',
      ubicacion: '',
      loteId: undefined,
      fechaSiembra: '',
      estado: 'siembra',
      fechaCosechaEstimada: '',
      rendimiento: 0,
      observaciones: '',
    });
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
    { key: 'ubicacion', label: 'Ubicación' },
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
            <Button onClick={() => setModalOpen(true)} icon={<FiPlus />}>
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
              placeholder="Buscar cultivos por nombre o ubicación..."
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
              <Input
                label="Nombre del Cultivo"
                error={errors.nombre?.message}
                {...register('nombre')}
                suggestions={Array.from(new Set(cultivos.map((c) => c.nombre).filter(Boolean)))}
                required
              />

              <Select
                label="Tipo"
                error={errors.tipo?.message}
                options={[
                  { value: 'vegetal', label: 'Vegetal' },
                  { value: 'frutal', label: 'Frutal' },
                  { value: 'cereal', label: 'Cereal' },
                  { value: 'hortaliza', label: 'Hortaliza' },
                  { value: 'leguminosa', label: 'Leguminosa' },
                  { value: 'otro', label: 'Otro' },
                ]}
                {...register('tipo')}
                required
              />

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

              <Input
                label="Ubicación"
                error={errors.ubicacion?.message}
                {...register('ubicacion')}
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
      </DashboardLayout>
    </ProtectedRoute>
  );
}
