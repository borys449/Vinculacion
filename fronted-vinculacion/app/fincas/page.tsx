'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/ProtectedRoute';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Input, { TextArea } from '@/components/ui/Input';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import {
  fincaService,
  Finca,
  ModoEquipoFinca,
} from '@/services/finca.service';
import { usuarioService } from '@/services/usuario.service';
import { setFincaActivaId } from '@/utils/fincaActiva';
import {
  FiPlus,
  FiMapPin,
  FiEdit2,
  FiCopy,
  FiTrash2,
  FiLogOut,
  FiUsers,
  FiUser,
  FiArrowRight,
  FiSun,
  FiMoon,
  FiCheckCircle,
  FiAlertCircle,
} from 'react-icons/fi';
import { GiCorn } from 'react-icons/gi';

interface TrabajadorDisponible {
  id: number;
  nombre: string;
  email: string;
  area?: string;
  tipo?: string;
}

export default function TableroFincasPage() {
  const router = useRouter();
  const { user, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [fincas, setFincas] = useState<Finca[]>([]);
  const [loading, setLoading] = useState(true);

  // Trabajadores cargados solo cuando se abre el modal de crear finca y se elige "con_trabajadores"
  const [trabajadoresDisponibles, setTrabajadoresDisponibles] = useState<TrabajadorDisponible[]>([]);
  const [cargandoTrabajadores, setCargandoTrabajadores] = useState(false);

  // Modal Crear Nueva Finca (Paso 1: Datos básicos rápidos -> Paso 2: Área en mapa)
  const [showCrearModal, setShowCrearModal] = useState(false);
  const [creandoFinca, setCreandoFinca] = useState(false);
  const [formCrear, setFormCrear] = useState<{
    nombre: string;
    ubicacion: string;
    descripcion: string;
    modoEquipo: ModoEquipoFinca;
    trabajadoresIds: number[];
    irAlMapaTrasCrear: boolean;
  }>({
    nombre: '',
    ubicacion: '',
    descripcion: '',
    modoEquipo: 'solo',
    trabajadoresIds: [],
    irAlMapaTrasCrear: true,
  });

  // Modal Editar / Renombrar detalles de tarjeta
  const [fincaEditando, setFincaEditando] = useState<Finca | null>(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [formEditar, setFormEditar] = useState<{
    nombre: string;
    ubicacion: string;
    descripcion: string;
    modoEquipo: ModoEquipoFinca;
  }>({
    nombre: '',
    ubicacion: '',
    descripcion: '',
    modoEquipo: 'solo',
  });

  const cargarFincas = async () => {
    try {
      setLoading(true);
      const res = await fincaService.listarFincas();
      if (res?.success && Array.isArray(res.data)) {
        setFincas(res.data);
      }
    } catch (error: any) {
      console.error('Error al cargar fincas:', error);
      toast.error(error?.response?.data?.message || 'No se pudieron cargar las fincas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      cargarFincas();
    }
  }, [user]);

  const cargarTrabajadoresSiNecesario = async () => {
    if (!isAdmin || trabajadoresDisponibles.length > 0) return;
    try {
      setCargandoTrabajadores(true);
      const res = await usuarioService.getAll();
      if (res?.success && Array.isArray(res.data)) {
        const soloTrabajadores = res.data.filter(
          (u: any) => u.id !== user?.id && u.tipo === 'trabajador' && u.activo !== false
        );
        setTrabajadoresDisponibles(soloTrabajadores);
      }
    } catch (error) {
      console.error('Error cargando trabajadores:', error);
    } finally {
      setCargandoTrabajadores(false);
    }
  };

  const abrirModalCrear = () => {
    setFormCrear({
      nombre: '',
      ubicacion: '',
      descripcion: '',
      modoEquipo: 'solo',
      trabajadoresIds: [],
      irAlMapaTrasCrear: true,
    });
    setShowCrearModal(true);
  };

  const handleModoEquipoCrear = (modo: ModoEquipoFinca) => {
    setFormCrear((prev) => ({
      ...prev,
      modoEquipo: modo,
      trabajadoresIds: modo === 'solo' ? [] : prev.trabajadoresIds,
    }));
    if (modo === 'con_trabajadores') {
      cargarTrabajadoresSiNecesario();
    }
  };

  const toggleTrabajadorSeleccionado = (id: number) => {
    setFormCrear((prev) => {
      const existe = prev.trabajadoresIds.includes(id);
      return {
        ...prev,
        trabajadoresIds: existe
          ? prev.trabajadoresIds.filter((item) => item !== id)
          : [...prev.trabajadoresIds, id],
      };
    });
  };

  const handleCrearFincaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCrear.nombre.trim()) {
      toast.error('Escribe el nombre de la finca');
      return;
    }

    try {
      setCreandoFinca(true);
      const res = await fincaService.crearFinca({
        nombre: formCrear.nombre.trim(),
        ubicacion: formCrear.ubicacion.trim() || undefined,
        descripcion: formCrear.descripcion.trim() || undefined,
        modoEquipo: formCrear.modoEquipo,
        trabajadoresIds:
          formCrear.modoEquipo === 'con_trabajadores' ? formCrear.trabajadoresIds : [],
        establecerActiva: true,
      });

      if (res?.success && res.data) {
        const fincaCreada: Finca = res.data;
        setFincaActivaId(fincaCreada.id);
        setShowCrearModal(false);
        toast.success(`Finca "${fincaCreada.nombre}" creada. Ahora marca su área.`);

        if (formCrear.irAlMapaTrasCrear) {
          router.push(`/admin/configurar-mapa?fincaId=${fincaCreada.id}&paso=area`);
        } else {
          router.push('/dashboard');
        }
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Error al crear la finca');
    } finally {
      setCreandoFinca(false);
    }
  };

  const abrirEditarFinca = (e: React.MouseEvent, finca: Finca) => {
    e.stopPropagation();
    setFincaEditando(finca);
    setFormEditar({
      nombre: finca.nombre || '',
      ubicacion: finca.ubicacion || '',
      descripcion: finca.descripcion || '',
      modoEquipo: finca.modoEquipo || 'solo',
    });
  };

  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fincaEditando) return;
    if (!formEditar.nombre.trim()) {
      toast.error('El nombre de la finca no puede estar vacío');
      return;
    }

    try {
      setGuardandoEdicion(true);
      const res = await fincaService.actualizarDetalles(fincaEditando.id, {
        nombre: formEditar.nombre.trim(),
        ubicacion: formEditar.ubicacion.trim() || null,
        descripcion: formEditar.descripcion.trim() || null,
        modoEquipo: formEditar.modoEquipo,
      });

      if (res?.success) {
        toast.success('Detalles de la finca actualizados');
        setFincaEditando(null);
        await cargarFincas();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Error al actualizar la finca');
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const handleDuplicarFinca = async (e: React.MouseEvent, finca: Finca) => {
    e.stopPropagation();
    try {
      const res = await fincaService.duplicarFinca(finca.id, {
        copiarLotes: true,
        copiarEquipo: false,
      });
      if (res?.success) {
        toast.success(`Copia creada: "${res.data?.nombre || `${finca.nombre} (Copia)`}"`);
        await cargarFincas();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'No se pudo duplicar la finca');
    }
  };

  const handleEliminarFinca = async (e: React.MouseEvent, finca: Finca) => {
    e.stopPropagation();
    const ok = window.confirm(
      `¿Eliminar la finca "${finca.nombre}"?\nEsta acción eliminará su perímetro y lotes asociados.`
    );
    if (!ok) return;

    try {
      const res = await fincaService.eliminarFinca(finca.id);
      if (res?.success) {
        toast.success('Finca eliminada');
        await cargarFincas();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'No se pudo eliminar la finca');
    }
  };

  const entrarAFinca = (finca: Finca) => {
    setFincaActivaId(finca.id);
    if (!finca.poligonoPerimetro && isAdmin) {
      router.push(`/admin/configurar-mapa?fincaId=${finca.id}`);
      return;
    }
    router.push('/dashboard');
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {/* Barra superior limpia tipo tablero/launcher */}
        <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-green-100 flex items-center justify-center">
                <GiCorn className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-gray-900 leading-tight">
                  Mis Fincas
                </h1>
                <p className="text-xs text-gray-500 hidden sm:block">
                  Selecciona una finca para entrar o crea una nueva
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden md:inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                {user?.nombre} • <span className="capitalize ml-1 font-semibold">{user?.tipo}</span>
              </span>

              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
                title="Cambiar tema"
              >
                {theme === 'dark' ? (
                  <FiSun className="h-5 w-5 text-yellow-500" />
                ) : (
                  <FiMoon className="h-5 w-5" />
                )}
              </button>

              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition"
              >
                <FiLogOut className="h-4 w-4" />
                <span>Salir</span>
              </button>
            </div>
          </div>
        </header>

        {/* Tablero principal de tarjetas */}
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Tablero de Proyectos / Fincas</h2>
              <p className="text-sm text-gray-600 mt-1">
                Abre una tarjeta para gestionar su mapa, lotes, cultivos, ganado y equipo interno.
              </p>
            </div>

            {isAdmin && (
              <Button onClick={abrirModalCrear} icon={<FiPlus />}>
                Nueva Finca
              </Button>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-56 rounded-2xl bg-white border border-gray-200 p-6 animate-pulse flex flex-col justify-between"
                >
                  <div className="h-5 bg-gray-200 rounded w-2/3" />
                  <div className="h-4 bg-gray-100 rounded w-1/2" />
                  <div className="h-8 bg-gray-100 rounded w-full" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Tarjeta estilo Lucidchart para Crear Nueva Finca */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={abrirModalCrear}
                  className="group min-h-[220px] rounded-2xl border-2 border-dashed border-green-300 bg-green-50/40 hover:bg-green-50 hover:border-green-500 p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer"
                >
                  <div className="h-14 w-14 rounded-2xl bg-green-600 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform mb-4">
                    <FiPlus className="h-7 w-7" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900">Crear Nueva Finca</h3>
                  <p className="text-xs text-gray-600 mt-1 max-w-[240px]">
                    Ingresa datos rápidos, elige modo solo o con equipo y traza el área.
                  </p>
                </button>
              )}

              {/* Tarjetas de Fincas Existentes */}
              {fincas.map((finca) => {
                const tieneArea = Boolean(finca.poligonoPerimetro || finca.tienePerimetro);
                const esConTrabajadores = finca.modoEquipo === 'con_trabajadores';

                return (
                  <div
                    key={finca.id}
                    onClick={() => entrarAFinca(finca)}
                    className="group min-h-[220px] rounded-2xl bg-white border border-gray-200 hover:border-green-500 shadow-sm hover:shadow-md p-6 flex flex-col justify-between transition-all cursor-pointer"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-lg font-bold text-gray-900 group-hover:text-green-700 transition-colors truncate">
                            {finca.nombre}
                          </h3>
                          {finca.ubicacion ? (
                            <p className="text-xs text-gray-500 flex items-center gap-1 mt-1 truncate">
                              <FiMapPin className="h-3.5 w-3.5 text-green-600 shrink-0" />
                              <span className="truncate">{finca.ubicacion}</span>
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400 italic mt-1">
                              Sin dirección registrada
                            </p>
                          )}
                        </div>

                        {isAdmin && (
                          <div
                            className="flex items-center gap-1 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={(e) => abrirEditarFinca(e, finca)}
                              title="Editar nombre o detalles"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-blue-600 hover:bg-blue-50 transition"
                            >
                              <FiEdit2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDuplicarFinca(e, finca)}
                              title="Duplicar finca"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-purple-600 hover:bg-purple-50 transition"
                            >
                              <FiCopy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleEliminarFinca(e, finca)}
                              title="Eliminar finca"
                              className="p-1.5 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition"
                            >
                              <FiTrash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>

                      {finca.descripcion && (
                        <p className="text-xs text-gray-600 mt-3 line-clamp-2">
                          {finca.descripcion}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 mt-4 border-t border-gray-100 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                            esConTrabajadores
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-gray-100 text-gray-700 border border-gray-200'
                          }`}
                        >
                          {esConTrabajadores ? (
                            <>
                              <FiUsers className="h-3 w-3" /> Con trabajadores
                            </>
                          ) : (
                            <>
                              <FiUser className="h-3 w-3" /> Solo
                            </>
                          )}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold ${
                            tieneArea
                              ? 'bg-green-50 text-green-700 border border-green-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {tieneArea ? (
                            <>
                              <FiCheckCircle className="h-3 w-3" /> Área trazada
                            </>
                          ) : (
                            <>
                              <FiAlertCircle className="h-3 w-3" /> Sin área
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs font-semibold text-green-700">
                        <span>Abrir finca</span>
                        <FiArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {/* Modal 1: Crear Nueva Finca (Datos básicos rápidos -> Área) */}
        <Modal
          isOpen={showCrearModal}
          onClose={() => setShowCrearModal(false)}
          title="Nueva Finca — Datos Básicos"
          size="md"
        >
          <form onSubmit={handleCrearFincaSubmit} className="space-y-4">
            <Input
              label="Nombre de la finca"
              placeholder="Ej. Finca El Porvenir"
              value={formCrear.nombre}
              onChange={(e) => setFormCrear({ ...formCrear, nombre: e.target.value })}
              required
            />

            <Input
              label="Ubicación / Dirección (texto rápido)"
              placeholder="Ej. Vía San Mateo, sector Km 8"
              value={formCrear.ubicacion}
              onChange={(e) => setFormCrear({ ...formCrear, ubicacion: e.target.value })}
            />

            <TextArea
              label="Detalles o notas rápidas (opcional)"
              rows={2}
              placeholder="Ej. Cacao y pastoreo rotacional..."
              value={formCrear.descripcion}
              onChange={(e) => setFormCrear({ ...formCrear, descripcion: e.target.value })}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                ¿Cómo trabajará esta finca?
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleModoEquipoCrear('solo')}
                  className={`p-3 rounded-xl border text-left transition ${
                    formCrear.modoEquipo === 'solo'
                      ? 'border-green-600 bg-green-50 text-green-900'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <FiUser /> Solo
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Sin trabajadores por ahora (puedes cambiarlo luego adentro).
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleModoEquipoCrear('con_trabajadores')}
                  className={`p-3 rounded-xl border text-left transition ${
                    formCrear.modoEquipo === 'con_trabajadores'
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <FiUsers /> Con trabajadores
                  </div>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Asigna trabajadores desde ya o agrégales acceso después.
                  </p>
                </button>
              </div>
            </div>

            {formCrear.modoEquipo === 'con_trabajadores' && (
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <p className="text-xs font-semibold text-gray-700 mb-2">
                  Asignar trabajadores a esta finca:
                </p>
                {cargandoTrabajadores ? (
                  <p className="text-xs text-gray-400">Cargando trabajadores...</p>
                ) : trabajadoresDisponibles.length === 0 ? (
                  <p className="text-xs text-gray-500">
                    No hay trabajadores creados aún. Puedes crearlos y asignarlos dentro de la finca.
                  </p>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {trabajadoresDisponibles.map((t) => {
                      const checked = formCrear.trabajadoresIds.includes(t.id);
                      return (
                        <label
                          key={t.id}
                          className="flex items-center justify-between text-xs p-2 rounded-lg bg-white border border-gray-200 cursor-pointer hover:bg-blue-50/40"
                        >
                          <span className="font-medium text-gray-800">
                            {t.nombre}{' '}
                            {t.area && (
                              <span className="text-gray-400 font-normal">({t.area})</span>
                            )}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTrabajadorSeleccionado(t.id)}
                            className="rounded text-blue-600 focus:ring-blue-500"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-gray-700 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={formCrear.irAlMapaTrasCrear}
                onChange={(e) =>
                  setFormCrear({ ...formCrear, irAlMapaTrasCrear: e.target.checked })
                }
                className="rounded text-green-600 focus:ring-green-500"
              />
              <span>Pasar de inmediato a marcar el área / perímetro de la finca</span>
            </label>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowCrearModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={creandoFinca}>
                {formCrear.irAlMapaTrasCrear ? 'Continuar a Área →' : 'Crear Finca'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal 2: Editar / Renombrar detalles de la finca */}
        <Modal
          isOpen={Boolean(fincaEditando)}
          onClose={() => setFincaEditando(null)}
          title="Editar Detalles de la Finca"
          size="md"
        >
          <form onSubmit={handleGuardarEdicion} className="space-y-4">
            <Input
              label="Nombre de la finca"
              value={formEditar.nombre}
              onChange={(e) => setFormEditar({ ...formEditar, nombre: e.target.value })}
              required
            />

            <Input
              label="Ubicación / Dirección"
              value={formEditar.ubicacion}
              onChange={(e) => setFormEditar({ ...formEditar, ubicacion: e.target.value })}
            />

            <TextArea
              label="Descripción"
              rows={2}
              value={formEditar.descripcion}
              onChange={(e) => setFormEditar({ ...formEditar, descripcion: e.target.value })}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Modo de equipo
              </label>
              <select
                value={formEditar.modoEquipo}
                onChange={(e) =>
                  setFormEditar({
                    ...formEditar,
                    modoEquipo: e.target.value as ModoEquipoFinca,
                  })
                }
                className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:ring-2 focus:ring-green-500"
              >
                <option value="solo">Solo</option>
                <option value="con_trabajadores">Con trabajadores</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setFincaEditando(null)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={guardandoEdicion}>
                Guardar Cambios
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </ProtectedRoute>
  );
}