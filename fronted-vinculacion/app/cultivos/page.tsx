'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useForm, useWatch } from 'react-hook-form';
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
import { cultivoService, Cultivo } from '@/services/cultivo.service';
import { fincaService, Lote } from '@/services/finca.service';
import { getFincaActivaId, setFincaActivaId } from '@/utils/fincaActiva';
import {
  AreaUnit,
  calculatePolygonAreaSquareMeters,
  convertAreaToSquareMeters,
  convertSquareMetersToArea,
  formatAreaUnitLabel,
} from '@/utils/geoSpatial';
import { FiPlus, FiEdit, FiTrash2, FiSearch } from 'react-icons/fi';
import { format } from 'date-fns';

const obtenerAreaLoteM2 = (lote: any): number => {
  const polyM2 = lote?.geometria ? calculatePolygonAreaSquareMeters(lote.geometria) : 0;
  if (polyM2 > 0) return polyM2;
  const areaNum = Number(lote?.area);
  if (Number.isFinite(areaNum) && areaNum > 0) {
    return convertAreaToSquareMeters(areaNum, (lote.unidad || 'hectareas') as AreaUnit);
  }
  return 0;
};

export default function CultivosPage() {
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
  const [areaBaseM2, setAreaBaseM2] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    control,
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

  const fetchCultivos = useCallback(async () => {
    try {
      setLoading(true);
      const response = await cultivoService.getAll(search, fincaIdActual);
      if (response.success) {
        setCultivos(response.data);
      } else {
        setCultivos([]);
      }
    } catch (error) {
      console.error('Error fetching cultivos:', error);
      setCultivos([]);
    } finally {
      setLoading(false);
    }
  }, [search, fincaIdActual]);

  useEffect(() => {
    if (!authLoading && user && (user.tipo === 'administrador' || user.area === 'cultivos')) {
      setLotes([]);
      fincaService
        .getLotes(fincaIdActual ?? undefined)
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setLotes(res.data.filter((l: any) => l.tipo === 'agricultura'));
          } else {
            setLotes([]);
          }
        })
        .catch(() => setLotes([]));

      const delayDebounceFn = setTimeout(() => {
        void fetchCultivos();
      }, 300);

      return () => clearTimeout(delayDebounceFn);
    }
  }, [search, fincaIdActual, authLoading, user, fetchCultivos]);

  const onSubmit = async (data: CultivoSchemaType) => {
    try {
      const payload = {
        ...data,
        nombre: data.nombre.trim(),
        ubicacion: data.ubicacion.trim(),
        observaciones: data.observaciones?.trim() || '',
        fechaCosechaEstimada: data.fechaCosechaEstimada || null,
        rendimiento: data.rendimiento || null,
      };

      if (editingCultivo) {
        await cultivoService.update(editingCultivo.id, payload, fincaIdActual);
      } else {
        await cultivoService.create(payload, fincaIdActual);
      }
      await fetchCultivos();
      handleCloseModal();
    } catch (error) {
      console.error('Error saving cultivo:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Está seguro de eliminar este cultivo?')) {
      try {
        await cultivoService.delete(id, fincaIdActual);
        await fetchCultivos();
      } catch (error) {
        console.error('Error deleting cultivo:', error);
      }
    }
  };

  const selectedLoteId = useWatch({ control, name: 'loteId' });
  const selectedLote = lotes.find((l) => String(l.id) === String(selectedLoteId || ''));
  const selectedLoteAreaM2 = selectedLote ? obtenerAreaLoteM2(selectedLote) : 0;
  const isAreaLocked =
    !selectedLoteId || selectedLoteAreaM2 > 0 || (areaBaseM2 !== null && areaBaseM2 > 0);

  const handleLoteChange = (loteIdValue: string) => {
    if (!loteIdValue) {
      setAreaBaseM2(null);
      setValue('area', 0);
      return;
    }

    const lote = lotes.find((l) => String(l.id) === String(loteIdValue));
    if (!lote) {
      setAreaBaseM2(null);
      return;
    }

    const areaM2 = obtenerAreaLoteM2(lote);
    if (areaM2 > 0) {
      setAreaBaseM2(areaM2);
      const unidadActual =
        ((lote as any).unidad as AreaUnit) || (getValues('unidad') as AreaUnit) || 'hectareas';
      setValue('unidad', unidadActual as any, { shouldValidate: true, shouldDirty: true });
      const converted = convertSquareMetersToArea(areaM2, unidadActual);
      setValue('area', converted, { shouldValidate: true, shouldDirty: true });
    } else {
      setAreaBaseM2(null);
    }
  };

  const handleUnidadChange = (newUnit: AreaUnit, prevUnit: AreaUnit) => {
    if (!newUnit) return;

    let baseM2 = areaBaseM2;
    if (baseM2 === null || baseM2 <= 0) {
      const currentArea = Number(getValues('area'));
      if (currentArea > 0) {
        baseM2 = convertAreaToSquareMeters(currentArea, prevUnit);
        setAreaBaseM2(baseM2);
      }
    }

    if (baseM2 !== null && baseM2 > 0) {
      const converted = convertSquareMetersToArea(baseM2, newUnit);
      setValue('area', converted, { shouldValidate: true, shouldDirty: true });
    }
  };

  const handleEdit = (cultivo: Cultivo) => {
    setEditingCultivo(cultivo);
    const loteId = cultivo.loteId;
    const lote = lotes.find((l) => l.id === loteId);
    const loteAreaM2 = lote ? obtenerAreaLoteM2(lote) : 0;
    const savedArea = Number(cultivo.area);

    if (loteAreaM2 > 0) {
      const expectedFromLote = convertSquareMetersToArea(loteAreaM2, cultivo.unidad);
      const matchesLote = Math.abs(expectedFromLote - savedArea) < 0.01;
      setAreaBaseM2(
        matchesLote || savedArea <= 0
          ? loteAreaM2
          : convertAreaToSquareMeters(savedArea, cultivo.unidad)
      );
    } else if (savedArea > 0) {
      setAreaBaseM2(convertAreaToSquareMeters(savedArea, cultivo.unidad));
    } else {
      setAreaBaseM2(null);
    }

    reset({
      nombre: cultivo.nombre,
      tipo: cultivo.tipo as any,
      area: savedArea,
      unidad: cultivo.unidad as any,
      ubicacion: cultivo.ubicacion,
      loteId: loteId || undefined,
      fechaSiembra: cultivo.fechaSiembra ? cultivo.fechaSiembra.split('T')[0] : '',
      fechaCosechaEstimada: cultivo.fechaCosechaEstimada
        ? cultivo.fechaCosechaEstimada.split('T')[0]
        : '',
      estado: cultivo.estado as any,
      rendimiento: cultivo.rendimiento || 0,
      observaciones: cultivo.observaciones || '',
    });
    setModalOpen(true);
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setEditingCultivo(null);
    setAreaBaseM2(null);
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
      render: (value: number, row: Cultivo) =>
        `${Number(value)} ${formatAreaUnitLabel(row.unidad)}`,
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

  if (authLoading || !user || (user.tipo !== 'administrador' && user.area !== 'cultivos')) {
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
          subtitle="Administra todos los cultivos de la finca activa"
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
                suggestions={Array.from(
                  new Set(cultivos.map((c) => c.nombre).filter(Boolean))
                )}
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

              {(() => {
                const loteField = register('loteId');
                const unidadField = register('unidad');

                return (
                  <>
                    <Select
                      label="Lote Agrícola (Obligatorio)"
                      error={errors.loteId?.message}
                      options={[
                        {
                          value: '',
                          label:
                            lotes.length === 0
                              ? 'Sin lotes agrícolas disponibles (cree uno primero)'
                              : 'Seleccione un lote...',
                        },
                        ...lotes.map((l) => {
                          const m2 = obtenerAreaLoteM2(l);
                          const areaSuffix =
                            m2 > 0
                              ? ` — ${Math.round(convertSquareMetersToArea(m2, 'hectareas') * 10000) / 10000} ha`
                              : '';
                          return {
                            value: String(l.id),
                            label: `${l.nombre}${areaSuffix}`,
                          };
                        }),
                      ]}
                      {...loteField}
                      onChange={(e) => {
                        loteField.onChange(e);
                        handleLoteChange(e.target.value);
                      }}
                      required
                    />

                    <Input
                      label="Ubicación"
                      error={errors.ubicacion?.message}
                      {...register('ubicacion')}
                      required
                    />

                    <div>
                      <Input
                        label="Área (según el lote)"
                        type="number"
                        step="any"
                        readOnly={isAreaLocked}
                        className={
                          isAreaLocked ? 'bg-gray-100 text-gray-700 cursor-not-allowed' : ''
                        }
                        error={errors.area?.message}
                        {...register('area', { valueAsNumber: true })}
                        required
                      />
                      <p className="mt-1 text-xs text-gray-500">
                        {areaBaseM2 && areaBaseM2 > 0
                          ? `Superficie fija del lote (${Math.round(areaBaseM2 * 100) / 100} m²). Solo puedes cambiar la unidad de medida.`
                          : 'Selecciona un lote agrícola para autocompletar automáticamente su área.'}
                      </p>
                    </div>

                    <Select
                      label="Unidad"
                      error={errors.unidad?.message}
                      options={[
                        { value: 'metros', label: 'Metros cuadrados (m²)' },
                        { value: 'hectareas', label: 'Hectáreas (ha)' },
                        { value: 'kilometros', label: 'Kilómetros cuadrados (km²)' },
                      ]}
                      {...unidadField}
                      onChange={(e) => {
                        const prevUnit = (getValues('unidad') as AreaUnit) || 'hectareas';
                        unidadField.onChange(e);
                        handleUnidadChange(e.target.value as AreaUnit, prevUnit);
                      }}
                      required
                    />
                  </>
                );
              })()}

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

            <div className="flex justify-end space-x-3 pt-4">
              <Button type="button" variant="secondary" onClick={handleCloseModal}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary">
                {editingCultivo ? 'Actualizar' : 'Crear'}
              </Button>
            </div>
          </form>
        </Modal>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
