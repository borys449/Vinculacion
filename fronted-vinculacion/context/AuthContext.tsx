'use client';

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import {
  authService,
  LoginData,
  RegistroData,
  Usuario,
} from '@/services/auth.service';
import { clearFincaActivaId } from '@/utils/fincaActiva';

interface AuthContextType {
  user: Usuario | null;
  loading: boolean;
  login: (data: LoginData) => Promise<void>;
  registro: (data: RegistroData) => Promise<void>;
  logout: () => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<Usuario | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const checkAuth = async () => {
      const savedUser = localStorage.getItem('user');

      if (savedUser) {
        try {
          setUser(JSON.parse(savedUser));
        } catch {
          localStorage.removeItem('user');
        }
      }

      try {
        const response = await authService.getMe();
        if (response?.success && response.data) {
          setUser(response.data);
          localStorage.setItem('user', JSON.stringify(response.data));
        } else if (!savedUser) {
          setUser(null);
        }
      } catch (error) {
        const apiError = axios.isAxiosError(error) ? error : null;
        const status = apiError?.response?.status;
        if (status === 401) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          setUser(null);
        } else if (!apiError?.response) {
          console.warn('No se pudo verificar la sesión porque la API no está disponible.');
        } else {
          console.error('Error verificando autenticación:', error);
        }
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (data: LoginData) => {
    try {
      const response = await authService.login(data);
      if (response.success) {
        if (response.token) {
          localStorage.setItem('token', response.token);
        } else {
          localStorage.removeItem('token');
        }
        localStorage.setItem('user', JSON.stringify(response.data));
        setUser(response.data);
        router.replace('/fincas');
      }
    } catch (error: unknown) {
      const apiError = axios.isAxiosError(error) ? error : null;
      const message = (apiError?.response?.data as { message?: string } | undefined)?.message;
      if (message) throw new Error(message);
      if (!apiError?.response) {
        throw new Error('No hay conexión con el servidor. El backend debe estar disponible en el puerto 8080.');
      }
      throw new Error('Error al iniciar sesión');
    }
  };

  const registro = async (data: RegistroData) => {
    try {
      const response = await authService.registro(data);
      if (response.success) {
        if (response.token) {
          localStorage.setItem('token', response.token);
        }
        localStorage.setItem('user', JSON.stringify(response.data));
        setUser(response.data);
        router.replace('/fincas');
      }
    } catch (error: unknown) {
      const apiError = axios.isAxiosError(error) ? error : null;
      const message = (apiError?.response?.data as { message?: string } | undefined)?.message;
      throw new Error(message || 'Error al registrar usuario');
    }
  };

  const logout = () => {
    authService.logout();
    clearFincaActivaId();
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    router.replace('/login');
  };

  const value = {
    user,
    loading,
    login,
    registro,
    logout,
    isAuthenticated: !!user,
    isAdmin: user?.tipo === 'administrador',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
