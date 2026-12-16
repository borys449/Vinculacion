'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { setFincaActivaId } from '@/utils/fincaActiva';
import {
  FiPlus,
  FiMapPin,
  FiEdit2,
  FiCopy,
  FiTrash2,
  FiLogOut,
  FiUser,
  FiArrowRight,
  FiSun,
  FiMoon,
  FiCheckCircle,
  FiAlertCircle,
  FiMoreVertical,
  FiHelpCircle,
  FiMap,
  FiStar,
  FiSliders,
  FiCompass,
} from 'react-icons/fi';
import { GiCorn } from 'react-icons/gi';

type ModoGestionFinca = 'basico' | 'avanzado';
type UnidadAreaFinca = 'hectareas' | 'metros' | 'kilometros';

export default function InicioFincasPage() {
  const router = useRouter();
  const { user, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [fincas, setFincas] = useState<Finca[]>([]);
  const [loading, setLoading] = useState(true);

  const [menuAbiertoId, setMenuAbiertoId] = useState<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const [showAyudaModal, setShowAyudaModal] = useState(false);

  const [showCrearModal, setShowCrearModal] = useState(false);
  const [creandoFinca, setCreandoFinca] = useState(false);
  const [formCrear, setFormCrear] = useState<{
    nombre: string;
    ubicacion: string;
    descripcion: string;
    modoGestion: ModoGestionFinca;
    areaTotal: string;
    unidadArea: UnidadAreaFinca;
    loteNombre: string;
    loteTipo: 'agricultura' | 'ganaderia';
    loteArea: string;
    irAlMapaTrasCrear: boolean;
  }>({
    nombre: '',
    ubicacion: '',
    descripcion: '',
    modoGestion: 'basico',
    areaTotal: '',
    unidadArea: 'hectareas',
    loteNombre: '',
    loteTipo: 'agricultura',
    loteArea: '',
    irAlMapaTrasCrear: false,
  });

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

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        menuAbiertoId !== null &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuAbiertoId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuAbiertoId]);

  const abrirModalCrear = () => {
    setMenuAbiertoId(null);
    setFormCrear({
      nombre: '',
      ubicacion: '',
      descripcion: '',
      modoGestion: 'basico',
      areaTotal: '',
      unidadArea: 'hectareas',
      loteNombre: '',
      loteTipo: 'agricultura',
      loteArea: '',
      irAlMapaTrasCrear: false,
    });
    setShowCrearModal(true);
  };

  const handleCrearFincaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creandoFinca) return;
    if (!formCrear.nombre.trim()) {
      toast.error('Escribe el nombre de la finca');
      return;
    }

    const payload: Record<string, any> = {
      nombre: formCrear.nombre.trim(),
      ubicacion: formCrear.ubicacion.trim() || undefined,
      descripcion: formCrear.descripcion.trim() || undefined,
      modoGestion: formCrear.modoGestion,
      modoEquipo: 'solo',
      trabajadoresIds: [],
      establecerActiva: true,
    };

    if (formCrear.modoGestion === 'basico') {
      const areaNum = Number(formCrear.areaTotal);
      if (!Number.isFinite(areaNum) || areaNum <= 0) {
        toast.error('En Modo Básico debes indicar un tamaño total de finca mayor a 0');
        return;
      }
      const loteAreaNum = Number(formCrear.loteArea);
      if (!formCrear.loteNombre.trim()) {
        toast.error('En Modo Básico debes indicar el nombre del lote inicial');
        return;
      }
      if (!Number.isFinite(loteAreaNum) || loteAreaNum <= 0) {
        toast.error('La medida del lote inicial debe ser mayor a 0');
        return;
      }
      if (loteAreaNum > areaNum) {
        toast.error('La medida del lote inicial no puede superar el tamaño total de la finca');
        return;
      }

      payload.areaTotal = areaNum;
      payload.unidadArea = formCrear.unidadArea;
      payload.loteInicial = {
        nombre: formCrear.loteNombre.trim(),
        tipo: formCrear.loteTipo,
        area: loteAreaNum,
        unidad: formCrear.unidadArea,
      };
    }

    try {
      setCreandoFinca(true);
      const res = await (fincaService.crearFinca as any)(payload);

      if (res?.success && res.data) {
        const fincaCreada: Finca = res.data;
        setFincaActivaId(fincaCreada.id);
        setShowCrearModal(false);
        toast.success(
          formCrear.modoGestion === 'basico'
            ? `Finca "${fincaCreada.nombre}" creada con su lote inicial.`
            : `Finca "${fincaCreada.nombre}" creada en Modo Avanzado. Ahora marca su área.`
        );

        if (formCrear.modoGestion === 'avanzado' && formCrear.irAlMapaTrasCrear) {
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
    setMenuAbiertoId(null);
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
    if (!fincaEditando || guardandoEdicion) return;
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
    setMenuAbiertoId(null);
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
    setMenuAbiertoId(null);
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

  const handleIrAMapa = (e: React.MouseEvent, finca: Finca) => {
    e.stopPropagation();
    setMenuAbiertoId(null);
    setFincaActivaId(finca.id);
    router.push(`/admin/configurar-mapa?fincaId=${finca.id}`);
  };

  const handleToggleFavorita = async (e: React.MouseEvent, finca: Finca) => {
    e.stopPropagation();
    const estadoPrevio = Boolean(finca.favorita);
    const nuevoEstado = !estadoPrevio;

    setFincas((prev) =>
      prev.map((item) => (item.id === finca.id ? { ...item, favorita: nuevoEstado } : item))
    );

    try {
      const res = await fincaService.toggleFavorita(finca.id, nuevoEstado);
      if (res?.success && res.data) {
        setFincas((prev) =>
          prev.map((item) =>
            item.id === finca.id ? { ...item, favorita: Boolean(res.data.favorita) } : item
          )
        );
      }
      toast.success(
        nuevoEstado
          ? `"${finca.nombre}" añadida a favoritos`
          : `"${finca.nombre}" quitada de favoritos`
      );
    } catch (error: any) {
      setFincas((prev) =>
        prev.map((item) => (item.id === finca.id ? { ...item, favorita: estadoPrevio } : item))
      );
      toast.error(error?.response?.data?.message || 'No se pudo actualizar favorito');
    }
  };

  const fincasOrdenadas = useMemo(() => {
    return [...fincas].sort((a, b) => {
      const diffFav = Number(Boolean(b.favorita)) - Number(Boolean(a.favorita));
      if (diffFav !== 0) return diffFav;
      return Number(a.id) - Number(b.id);
    });
  }, [fincas]);

  const entrarAFinca = (finca: Finca) => {
    if (menuAbiertoId === finca.id) {
      setMenuAbiertoId(null);
      return;
    }
    setFincaActivaId(finca.id);
    const esBasico = (finca as any).modoGestion === 'basico';
    const tieneConfiguracion = esBasico
      ? Boolean((finca as any).areaTotal)
      : Boolean(finca.poligonoPerimetro || finca.tienePerimetro);

    if (!tieneConfiguracion && isAdmin) {
      router.push(`/admin/configurar-mapa?fincaId=${finca.id}`);
      return;
    }
    router.push('/dashboard');
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-green-100 flex items-center justify-center">
                <GiCorn className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-bold text-gray-900 leading-tight">
                  Inicio
                </h1>
                <p className="text-xs text-gray-500 hidden sm:block">
                  Pantalla principal de tus fincas y proyectos
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <span className="hidden md:inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                {user?.nombre} • <span className="capitalize ml-1 font-semibold">{user?.tipo}</span>
              </span>

              <button
                type="button"
                onClick={() => setShowAyudaModal(true)}
                className="p-2 rounded-lg text-gray-500 hover:text-green-700 hover:bg-green-50 transition"
                title="¿Cómo funciona esta pantalla?"
                aria-label="Ayuda sobre cómo usar Inicio"
              >
                <FiHelpCircle className="h-5 w-5" />
              </button>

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

        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1">
          <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Tus Fincas</h2>
              <p className="text-sm text-gray-600 mt-1">
                Selecciona una tarjeta para ingresar a su operación o crea una nueva finca.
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
                    Elige entre Modo Básico o Avanzado y configura tu finca.
                  </p>
                </button>
              )}

              {fincasOrdenadas.map((finca) => {
                const esBasico = (finca as any).modoGestion === 'basico';
                const tieneArea = esBasico
                  ? Boolean((finca as any).areaTotal)
                  : Boolean(finca.poligonoPerimetro || finca.tienePerimetro);
                const menuAbierto = menuAbiertoId === finca.id;
                const esFavorita = Boolean(finca.favorita);

                return (
                  <div
                    key={finca.id}
                    onClick={() => entrarAFinca(finca)}
                    className={`group relative min-h-[220px] rounded-2xl bg-white border ${
                      esFavorita
                        ? 'border-amber-300 hover:border-amber-400'
                        : 'border-gray-200 hover:border-green-500'
                    } shadow-sm hover:shadow-md p-6 flex flex-col justify-between transition-all cursor-pointer`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 pr-2">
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

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleToggleFavorita(e, finca)}
                            title={esFavorita ? 'Quitar de favoritos' : 'Marcar como favorita'}
                            aria-label={esFavorita ? 'Quitar de favoritos' : 'Marcar como favorita'}
                            aria-pressed={esFavorita}
                            className={`p-2 rounded-lg transition-all ${
                              esFavorita
                                ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                                : 'text-gray-400 hover:text-amber-500 hover:bg-amber-50/70 sm:opacity-60 sm:group-hover:opacity-100'
                            }`}
                          >
                            <FiStar
                              className={`h-4 w-4 ${
                                esFavorita ? 'fill-amber-400 text-amber-500' : ''
                              }`}
                            />
                          </button>

                          {isAdmin && (
                            <div
                              ref={menuAbierto ? menuContainerRef : null}
                              className="relative"
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMenuAbiertoId(menuAbierto ? null : finca.id);
                                }}
                                title="Más opciones"
                                aria-label="Más opciones de la finca"
                                className="p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
                              >
                                <FiMoreVertical className="h-4 w-4" />
                              </button>

                              {menuAbierto && (
                                <div className="absolute right-0 mt-1 w-48 rounded-xl bg-white border border-gray-200 shadow-lg py-1.5 z-30 text-xs">
                                  <button
                                    type="button"
                                    onClick={(e) => abrirEditarFinca(e, finca)}
                                    className="w-full px-3.5 py-2 text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                                  >
                                    <FiEdit2 className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                                    <span>Editar</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => handleDuplicarFinca(e, finca)}
                                    className="w-full px-3.5 py-2 text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                                  >
                                    <FiCopy className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                                    <span>Duplicar</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => handleIrAMapa(e, finca)}
                                    className="w-full px-3.5 py-2 text-left text-gray-700 hover:bg-gray-50 flex items-center gap-2.5"
                                  >
                                    <FiMap className="h-3.5 w-3.5 text-green-600 shrink-0" />
                                    <span>{esBasico ? 'Configurar área/lotes' : 'Configurar mapa'}</span>
                                  </button>

                                  <div className="my-1 border-t border-gray-100" />

                                  <button
                                    type="button"
                                    onClick={(e) => handleEliminarFinca(e, finca)}
                                    className="w-full px-3.5 py-2 text-left text-red-600 hover:bg-red-50 flex items-center gap-2.5 font-medium"
                                  >
                                    <FiTrash2 className="h-3.5 w-3.5 shrink-0" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {finca.descripcion && (
                        <p className="text-xs text-gray-600 mt-3 line-clamp-2">
                          {finca.descripcion}
                        </p>
                      )}
                    </div>

                    <div className="pt-4 mt-4 border-t border-gray-100 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                          <FiUser className="h-3 w-3" /> {esBasico ? 'Modo Básico' : 'Modo Avanzado'}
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
                              <FiCheckCircle className="h-3 w-3" />{' '}
                              {esBasico
                                ? `${Number((finca as any).areaTotal)} ${(finca as any).unidadArea || 'ha'}`
                                : 'Área trazada'}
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

        {/* Modal de Ayuda */}
        <Modal
          isOpen={showAyudaModal}
          onClose={() => setShowAyudaModal(false)}
          title="¿Cómo usar Inicio?"
          size="md"
        >
          <div className="space-y-4 text-sm text-gray-600">
            <p className="text-gray-800 font-medium">
              Esta es tu pantalla principal para administrar tus fincas como espacios de trabajo independientes:
            </p>
            <ul className="space-y-2.5 text-xs sm:text-sm list-disc pl-5">
              <li>
                <span className="font-semibold text-gray-900">Crear una finca:</span> haz clic en{' '}
                <span className="font-semibold text-green-700">Nueva Finca</span> o en la tarjeta punteada y elige entre{' '}
                <span className="font-semibold">Modo Básico</span> (por medidas, con lote inicial obligatorio) o{' '}
                <span className="font-semibold">Modo Avanzado</span> (con mapa satelital).
              </li>
              <li>
                <span className="font-semibold text-gray-900">Entrar a trabajar:</span> haz clic en cualquier tarjeta de finca para abrir su espacio operativo.
              </li>
              <li>
                <span className="font-semibold text-gray-900">Favoritos (★):</span> haz clic en la estrella de cualquier tarjeta para fijarla al inicio del tablero.
              </li>
            </ul>
            <div className="flex justify-end pt-3 border-t">
              <Button type="button" onClick={() => setShowAyudaModal(false)}>
                Entendido
              </Button>
            </div>
          </div>
        </Modal>

        {/* Modal Crear Nueva Finca con selector de Modo Básico vs Avanzado */}
        <Modal
          isOpen={showCrearModal}
          onClose={() => setShowCrearModal(false)}
          title="Nueva Finca — Datos y Modo de Gestión"
          size="md"
        >
          <form onSubmit={handleCrearFincaSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tipo de configuración de la finca
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setFormCrear({
                      ...formCrear,
                      modoGestion: 'basico',
                      irAlMapaTrasCrear: false,
                    })
                  }
                  className={`p-3 rounded-xl border text-left transition-all ${
                    formCrear.modoGestion === 'basico'
                      ? 'border-green-600 bg-green-50/70 ring-1 ring-green-600'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-gray-900">
                    <FiSliders className="h-4 w-4 text-green-600 shrink-0" />
                    <span>Modo Básico</span>
                  </div>
                  <p className="text-[11px] text-gray-600 mt-1">
                    Define el tamaño total y un lote inicial por medida en una sola unidad.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFormCrear({
                      ...formCrear,
                      modoGestion: 'avanzado',
                      irAlMapaTrasCrear: true,
                    })
                  }
                  className={`p-3 rounded-xl border text-left transition-all ${
                    formCrear.modoGestion === 'avanzado'
                      ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                      : 'border-gray-200 bg-white hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-gray-900">
                    <FiCompass className="h-4 w-4 text-blue-600 shrink-0" />
                    <span>Modo Avanzado</span>
                  </div>
                  <p className="text-[11px] text-gray-600 mt-1">
                    Traza perímetro y sub-lotes en el visor satelital o importa/exporta KML/KMZ.
                  </p>
                </button>
              </div>
              <p className="text-[11px] text-amber-700 mt-1.5">
                Nota: el modo de gestión se define al crear la finca.
              </p>
            </div>

            <Input
              label="Nombre de la finca"
              placeholder="Ej. Finca El Porvenir"
              value={formCrear.nombre}
              onChange={(e) => setFormCrear({ ...formCrear, nombre: e.target.value })}
              required
            />

            {formCrear.modoGestion === 'basico' && (
              <div className="p-3.5 rounded-xl bg-green-50/50 border border-green-200 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Tamaño total de la finca"
                    type="number"
                    step="any"
                    min="0.0001"
                    placeholder="Ej. 15"
                    value={formCrear.areaTotal}
                    onChange={(e) => setFormCrear({ ...formCrear, areaTotal: e.target.value })}
                    required
                  />

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Unidad general (finca y lotes)
                    </label>
                    <select
                      value={formCrear.unidadArea}
                      onChange={(e) =>
                        setFormCrear({
                          ...formCrear,
                          unidadArea: e.target.value as UnidadAreaFinca,
                        })
                      }
                      className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-white focus:ring-2 focus:ring-green-500"
                    >
                      <option value="hectareas">Hectáreas (ha)</option>
                      <option value="metros">Metros cuadrados (m²)</option>
                      <option value="kilometros">Kilómetros cuadrados (km²)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-green-200/80 space-y-2.5">
                  <p className="text-xs font-bold text-gray-900">
                    Lote inicial obligatorio *
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      label="Nombre del lote"
                      placeholder="Ej. Lote Cacao 1"
                      value={formCrear.loteNombre}
                      onChange={(e) =>
                        setFormCrear({ ...formCrear, loteNombre: e.target.value })
                      }
                      required
                    />
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Rama
                      </label>
                      <select
                        value={formCrear.loteTipo}
                        onChange={(e) =>
                          setFormCrear({
                            ...formCrear,
                            loteTipo: e.target.value as 'agricultura' | 'ganaderia',
                          })
                        }
                        className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 bg-white"
                      >
                        <option value="agricultura">Agricultura</option>
                        <option value="ganaderia">Ganadería</option>
                      </select>
                    </div>
                    <Input
                      label={`Medida (${formCrear.unidadArea})`}
                      type="number"
                      step="any"
                      min="0.0001"
                      placeholder="Ej. 5"
                      value={formCrear.loteArea}
                      onChange={(e) =>
                        setFormCrear({ ...formCrear, loteArea: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
              </div>
            )}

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

            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600">
              La finca se creará en modo <span className="font-semibold text-gray-800">individual</span>. Si más adelante necesitas personal, podrás crear y asignar cuentas manualmente dentro de la finca.
            </div>

            {formCrear.modoGestion === 'avanzado' && (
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
            )}

            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowCrearModal(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" loading={creandoFinca}>
                {formCrear.modoGestion === 'avanzado' && formCrear.irAlMapaTrasCrear
                  ? 'Continuar a Área →'
                  : 'Crear Finca'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal Editar / Renombrar detalles de la finca */}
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
                Modo de trabajo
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
                <option value="solo">Individual</option>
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