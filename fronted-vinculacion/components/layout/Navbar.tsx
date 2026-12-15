'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { getFincaActivaId } from '@/utils/fincaActiva';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import {
  FiMenu,
  FiLogOut,
  FiSettings,
  FiChevronDown,
  FiChevronRight,
  FiSun,
  FiMoon,
  FiHome,
  FiMap,
  FiUsers,
  FiHelpCircle,
  FiFileText,
  FiSidebar,
  FiUser,
} from 'react-icons/fi';
import { GiCorn, GiCow } from 'react-icons/gi';

interface NavbarProps {
  toggleSidebar: () => void;
}

export default function Navbar({ toggleSidebar }: NavbarProps) {
  const { user, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Subcategorías desplegables dentro de la ayuda
  const [subcatSidebarOpen, setSubcatSidebarOpen] = useState(true);
  const [subcatPerfilOpen, setSubcatPerfilOpen] = useState(true);

  const fincaActivaId = getFincaActivaId();
  const mapaHref = fincaActivaId
    ? `/admin/configurar-mapa?fincaId=${fincaActivaId}`
    : '/admin/configurar-mapa';

  return (
    <>
      <nav className="bg-white shadow-sm border-b sticky top-0 z-30">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            {/* Izquierda: menú móvil + Inicio + rol */}
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={toggleSidebar}
                className="lg:hidden text-gray-500 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-green-500 rounded-lg p-2"
                aria-label="Abrir menú"
              >
                <FiMenu className="h-6 w-6" />
              </button>

              <Link
                href="/fincas"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-700 hover:text-green-700 hover:bg-green-50 transition-colors"
                title="Volver a la pantalla de Inicio"
              >
                <FiHome className="h-4 w-4 text-green-600" />
                <span>Inicio</span>
              </Link>

              <span className="hidden sm:inline-block px-3 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded-full capitalize">
                {user?.tipo}
              </span>
            </div>

            {/* Derecha: Mapa + Tema + Ayuda + Menú de perfil */}
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <Link
                href={mapaHref}
                className="p-2 rounded-lg text-gray-600 hover:text-green-700 hover:bg-green-50 transition-colors"
                title="Mapa de la finca y creación de lotes"
                aria-label="Mapa de la finca y creación de lotes"
              >
                <FiMap className="h-5 w-5" />
              </Link>

              <button
                type="button"
                onClick={toggleTheme}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors"
                title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                aria-label="Alternar modo oscuro o claro"
              >
                {theme === 'dark' ? (
                  <FiSun className="h-5 w-5 text-yellow-500" />
                ) : (
                  <FiMoon className="h-5 w-5 text-gray-600" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="p-2 rounded-lg text-gray-500 hover:text-green-700 hover:bg-green-50 transition-colors"
                title="Guía de íconos de la interfaz"
                aria-label="Ayuda de la interfaz"
              >
                <FiHelpCircle className="h-5 w-5" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center space-x-2.5 text-gray-700 hover:bg-gray-100 px-3 py-2 rounded-lg transition-colors"
                  aria-expanded={userMenuOpen}
                  aria-label="Menú de perfil y opciones"
                >
                  <div className="text-right hidden sm:block">
                    <p className="text-sm font-medium text-gray-700 leading-tight">
                      {user?.nombre}
                    </p>
                    {user?.area && (
                      <p className="text-xs text-gray-500 capitalize">{user?.area}</p>
                    )}
                  </div>
                  <div className="h-8 w-8 rounded-full bg-green-100 flex items-center justify-center">
                    <span className="text-green-600 font-semibold text-xs">
                      {user?.nombre?.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <FiChevronDown className="h-4 w-4 text-gray-500" />
                </button>

                {userMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setUserMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5 z-20">
                      {isAdmin && (
                        <Link
                          href="/usuarios"
                          className="flex items-center px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                          onClick={() => setUserMenuOpen(false)}
                        >
                          <FiUsers className="h-4 w-4 mr-3 text-gray-500" />
                          Usuarios
                        </Link>
                      )}

                      <Link
                        href="/settings"
                        className="flex items-center px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                        onClick={() => setUserMenuOpen(false)}
                      >
                        <FiSettings className="h-4 w-4 mr-3 text-gray-500" />
                        Configuración
                      </Link>

                      <div className="my-1 border-t border-gray-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <FiLogOut className="h-4 w-4 mr-3" />
                        Cerrar Sesión
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Modal de ayuda con subcategorías desplegables */}
      <Modal
        isOpen={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Guía de íconos de la interfaz"
        size="md"
      >
        <div className="space-y-3 text-sm text-gray-700 max-h-[70vh] overflow-y-auto pr-1">
          {/* Controles superiores directos */}
          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 border border-gray-200/70">
            <div className="h-9 w-9 rounded-lg bg-green-100 text-green-700 flex items-center justify-center shrink-0">
              <FiHome className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-xs sm:text-sm">Inicio / Logo</p>
              <p className="text-xs text-gray-600">Regresa a la pantalla principal de tus fincas.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 border border-gray-200/70">
            <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FiMap className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-xs sm:text-sm">Mapa de la finca</p>
              <p className="text-xs text-gray-600">Abre el mapa de la finca seleccionada para trazar área y lotes.</p>
            </div>
          </div>

          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-gray-50 border border-gray-200/70">
            <div className="h-9 w-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <FiSun className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-xs sm:text-sm">Tema claro / oscuro</p>
              <p className="text-xs text-gray-600">Cambia entre modo claro y modo oscuro.</p>
            </div>
          </div>

          {/* Subcategoría 1: Barra lateral */}
          <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSubcatSidebarOpen(!subcatSidebarOpen)}
              className="w-full px-3.5 py-2.5 bg-gray-50 hover:bg-gray-100 flex items-center justify-between text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 font-semibold text-gray-900 text-xs sm:text-sm">
                <FiSidebar className="h-4 w-4 text-green-600" />
                <span>Barra lateral</span>
              </span>
              {subcatSidebarOpen ? (
                <FiChevronDown className="h-4 w-4 text-gray-500" />
              ) : (
                <FiChevronRight className="h-4 w-4 text-gray-500" />
              )}
            </button>

            {subcatSidebarOpen && (
              <div className="p-3 space-y-2 border-t border-gray-100 bg-gray-50/40">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-green-100 text-green-700 flex items-center justify-center shrink-0">
                    <FiHome className="h-3.5 w-3.5" />
                  </span>
                  <span><strong className="text-gray-900">Dashboard:</strong> resumen general de la finca.</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <GiCow className="h-4 w-4" />
                  </span>
                  <span><strong className="text-gray-900">Ganadería:</strong> gestión pecuaria de la finca.</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <GiCorn className="h-4 w-4" />
                  </span>
                  <span><strong className="text-gray-900">Cultivos:</strong> gestión agrícola de la finca.</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <FiFileText className="h-3.5 w-3.5" />
                  </span>
                  <span><strong className="text-gray-900">Reportes:</strong> consulta de registros y reportes.</span>
                </div>
              </div>
            )}
          </div>

          {/* Subcategoría 2: Menú de perfil */}
          <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setSubcatPerfilOpen(!subcatPerfilOpen)}
              className="w-full px-3.5 py-2.5 bg-gray-50 hover:bg-gray-100 flex items-center justify-between text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 font-semibold text-gray-900 text-xs sm:text-sm">
                <FiUser className="h-4 w-4 text-green-600" />
                <span>Menú de perfil</span>
              </span>
              {subcatPerfilOpen ? (
                <FiChevronDown className="h-4 w-4 text-gray-500" />
              ) : (
                <FiChevronRight className="h-4 w-4 text-gray-500" />
              )}
            </button>

            {subcatPerfilOpen && (
              <div className="p-3 space-y-2 border-t border-gray-100 bg-gray-50/40">
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <FiUsers className="h-3.5 w-3.5" />
                  </span>
                  <span><strong className="text-gray-900">Usuarios:</strong> administración de cuentas y accesos.</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-gray-200 text-gray-700 flex items-center justify-center shrink-0">
                    <FiSettings className="h-3.5 w-3.5" />
                  </span>
                  <span><strong className="text-gray-900">Configuración:</strong> ajustes de cuenta y sistema.</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs">
                  <span className="h-7 w-7 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <FiLogOut className="h-3.5 w-3.5" />
                  </span>
                  <span><strong className="text-gray-900">Cerrar sesión:</strong> sale de la cuenta actual.</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t">
            <Button type="button" onClick={() => setHelpOpen(false)}>
              Entendido
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}