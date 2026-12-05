import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail, ArrowRight, KeyRound } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { User } from '@/types/store';

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get('redirect') || '';
  const { refreshUser, notify } = useStore();

  const [mode, setMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [generatedTokenHint, setGeneratedTokenHint] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await refreshUser();
      notify('success', `¡Hola de nuevo, ${res.user.firstName}!`);
      if (redirect) {
        navigate(redirect);
      } else if (res.user.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/cuenta');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string; resetToken?: string }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        }
      );
      if (res.resetToken) {
        setGeneratedTokenHint(res.resetToken);
        setResetToken(res.resetToken);
      }
      notify('info', res.message);
      setMode('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al solicitar recuperación.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: resetToken,
          password: newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      notify('success', res.message);
      setGeneratedTokenHint(null);
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-7 sm:p-8">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#0B1528] text-lime-400 flex items-center justify-center mx-auto mb-3">
            {mode === 'login' ? <Lock className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
          </div>
          <h1 className="font-display font-bold text-2xl text-[#0B1528]">
            {mode === 'login'
              ? 'Ingresar a tu cuenta'
              : mode === 'forgot'
              ? 'Recuperar contraseña'
              : 'Nueva contraseña'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {mode === 'login'
              ? 'Accedé a tu historial de pedidos, perfil y carrito guardado'
              : 'Restablecé el acceso de forma segura'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl pl-10 pr-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-700">Contraseña</label>
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="text-xs font-semibold text-[#1D63FF] hover:underline cursor-pointer"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl pl-10 pr-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              {loading ? 'Ingresando...' : 'Iniciar Sesión'}
              <ArrowRight className="w-4 h-4 text-lime-400" />
            </button>

            <p className="text-center text-xs text-slate-600 pt-2">
              ¿No tenés cuenta?{' '}
              <Link to="/registro" className="font-bold text-[#1D63FF] hover:underline">
                Registrate gratis
              </Link>
            </p>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo registrado
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#1D63FF]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0B1528] text-white font-bold text-sm cursor-pointer"
            >
              {loading ? 'Generando...' : 'Enviar código de recuperación'}
            </button>
            <button
              type="button"
              onClick={() => setMode('login')}
              className="w-full text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Volver al inicio de sesión
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            {generatedTokenHint && (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                Código generado para prueba local: <strong className="break-all">{generatedTokenHint}</strong>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Código / Token</label>
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Confirmar nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0B1528] text-white font-bold text-sm cursor-pointer"
            >
              Guardar nueva contraseña
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
