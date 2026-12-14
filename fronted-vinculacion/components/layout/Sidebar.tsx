'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import {
  FiHome,
  FiFileText,
  FiChevronLeft,
  FiChevronRight,
} from 'react-icons/fi';
import { GiCorn, GiCow } from 'react-icons/gi';

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

export default function Sidebar({ isOpen, setIsOpen }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  const isAdmin = user?.tipo === 'administrador';
  const isCultivos = user?.area === 'cultivos';
  const isGanaderia = user?.area === 'ganaderia';

  const navigation = [
    { name: 'Dashboard', href: '/dashboard', icon: FiHome, show: true },
    {
      name: 'Ganadería',
      href: '/ganado',
      icon: GiCow,
      show: isAdmin || isGanaderia,
    },
    {
      name: 'Cultivos',
      href: '/cultivos',
      icon: GiCorn,
      show: isAdmin || isCultivos,
    },
    { name: 'Reportes', href: '/registros', icon: FiFileText, show: true },
  ].filter((item) => item.show);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-gray-600 bg-opacity-75 z-40 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 h-screen bg-white border-r border-gray-200 transition-all duration-300 ease-in-out ${
          isOpen ? 'w-64' : 'w-20'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex flex-col h-full relative">
          {/* Flecha flotante en el borde para cerrar/abrir la barra lateral en cualquier momento */}
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            title={isOpen ? 'Cerrar barra lateral' : 'Abrir barra lateral'}
            aria-label={isOpen ? 'Cerrar barra lateral' : 'Abrir barra lateral'}
            className="hidden lg:flex items-center justify-center w-7 h-7 rounded-full bg-white border border-gray-300 shadow-sm text-gray-600 hover:text-green-700 hover:border-green-500 hover:bg-green-50 transition-colors absolute -right-3.5 top-6 z-20"
          >
            {isOpen ? (
              <FiChevronLeft className="h-4 w-4" />
            ) : (
              <FiChevronRight className="h-4 w-4" />
            )}
          </button>

          {/* Header con logo que regresa a Inicio (/fincas) */}
          <div className="flex items-center justify-between p-4 border-b min-h-[80px]">
            {isOpen ? (
              <div className="flex items-center justify-between w-full gap-2">
                <Link
                  href="/fincas"
                  onClick={() => setIsOpen(false)}
                  title="Ir a Inicio"
                  className="flex items-center flex-1 min-w-0 group rounded-lg p-1 -ml-1 hover:bg-gray-50 transition-colors"
                >
                  <GiCorn className="h-8 w-8 text-green-600 flex-shrink-0 group-hover:scale-105 transition-transform" />
                  <div className="ml-3 flex-1 min-w-0">
                    <span className="block text-base font-bold text-gray-800 group-hover:text-green-700 leading-tight transition-colors">
                      Sistema Contable
                    </span>
                    <span className="block text-sm font-medium text-green-600 leading-tight">
                      Agropecuario
                    </span>
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Cerrar barra lateral"
                  aria-label="Cerrar barra lateral"
                  className="p-2 rounded-lg text-gray-500 hover:text-green-700 hover:bg-green-50 transition-colors flex-shrink-0"
                >
                  <FiChevronLeft className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <div className="w-full flex flex-col items-center gap-2">
                <Link
                  href="/fincas"
                  title="Ir a Inicio"
                  className="flex justify-center text-gray-500 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <GiCorn className="h-7 w-7 text-green-600" />
                </Link>
                <button
                  type="button"
                  onClick={() => setIsOpen(true)}
                  title="Abrir barra lateral"
                  aria-label="Abrir barra lateral"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-gray-300 bg-gray-50 text-gray-700 hover:text-green-700 hover:bg-green-50 hover:border-green-400 transition-colors"
                >
                  <FiChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-2 py-6 space-y-2 overflow-y-auto">
            {navigation.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className={`flex items-center ${
                    isOpen ? 'px-4' : 'px-3 justify-center'
                  } py-3 text-sm font-medium rounded-lg transition-colors ${
                    isActive
                      ? 'bg-green-50 text-green-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                  title={!isOpen ? item.name : ''}
                >
                  <item.icon
                    className={`h-5 w-5 ${isOpen ? 'mr-3' : ''} ${
                      isActive ? 'text-green-600' : 'text-gray-500'
                    }`}
                  />
                  {isOpen && item.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}