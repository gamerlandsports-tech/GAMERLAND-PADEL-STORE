import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, MapPin, Trophy, CheckCircle2, ArrowRight } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/context/StoreContext';
import type { User } from '@/types/store';

export function RegisterPage() {
  const navigate = useNavigate();
  const { refreshUser, notify } = useStore();

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    province: '',
    city: '',
    postalCode: '',
    street: '',
    streetNumber: '',
    floorApt: '',
    addressNotes: '',
    clubName: '',
    acceptedTerms: false,
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verifyToken, setVerifyToken] = useState<string | null>(null);

  const update = (field: keyof typeof form, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (!form.acceptedTerms) {
      setError('Debés aceptar los Términos y Condiciones y la Política de Privacidad.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: User; verificationToken: string; message: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(form),
        }
      );
      await refreshUser();
      setVerifyToken(res.verificationToken);
      notify('success', '¡Cuenta registrada con éxito!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al registrar cuenta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEmail = async () => {
    if (!verifyToken) return;
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyToken }),
      });
      await refreshUser();
      notify('success', 'Correo electrónico confirmado correctamente.');
      navigate('/cuenta');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Error al confirmar correo.');
    }
  };

  if (verifyToken) {
    return (
      <div className="max-w-xl mx-auto px-4 py-14">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-lime-400/20 text-[#0B1528] flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-9 h-9 text-lime-600" />
          </div>
          <h1 className="font-display font-bold text-2xl text-[#0B1528] mb-2">
            ¡Bienvenido a GAMERLAND PADEL STORE!
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Tu cuenta fue creada con <strong>{form.email}</strong>. Confirmá tu correo electrónico para activar todas las notificaciones de pedidos.
          </p>
          <div className="p-4 rounded-2xl bg-[#F4F6F9] border border-slate-200 text-xs text-slate-600 mb-6">
            <p className="font-semibold text-slate-800 mb-2">
              Confirmación directa de correo (entorno local sin SMTP externo):
            </p>
            <button
              type="button"
              onClick={handleConfirmEmail}
              className="px-4 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white font-bold transition cursor-pointer"
            >
              Confirmar mi correo ahora
            </button>
          </div>
          <Link to="/" className="text-sm font-bold text-[#1D63FF] hover:underline">
            Ir a la tienda →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="text-center mb-8">
        <span className="inline-block px-3 py-1 rounded-full bg-lime-400/25 text-[#0B1528] text-xs font-extrabold uppercase tracking-wider mb-2">
          NUEVA CUENTA
        </span>
        <h1 className="font-display font-bold text-3xl text-[#0B1528]">Creá tu cuenta de jugador</h1>
        <p className="text-sm text-slate-500 mt-1">
          Guardá tus datos de envío, seguí tus pedidos y vinculá tu club de pádel.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-8"
      >
        {error && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
            {error}
          </div>
        )}

        {/* Section 1: Personal Data */}
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1528] flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
            <UserPlus className="w-5 h-5 text-[#1D63FF]" />
            Datos personales
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={form.firstName}
                onChange={(e) => update('firstName', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Apellido *</label>
              <input
                type="text"
                required
                value={form.lastName}
                onChange={(e) => update('lastName', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo electrónico *
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="ejemplo@correo.com"
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Celular de contacto *
              </label>
              <input
                type="tel"
                required
                value={form.phone}
                onChange={(e) => update('phone', e.target.value)}
                placeholder="+54 9 11 ..."
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña (mín. 8 caracteres) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => update('password', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Confirmar contraseña *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.confirmPassword}
                onChange={(e) => update('confirmPassword', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Location */}
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1528] flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
            <MapPin className="w-5 h-5 text-[#1D63FF]" />
            Datos de ubicación
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Provincia *</label>
              <input
                type="text"
                required
                value={form.province}
                onChange={(e) => update('province', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Localidad *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => update('city', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Código postal *</label>
              <input
                type="text"
                required
                value={form.postalCode}
                onChange={(e) => update('postalCode', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Calle *</label>
              <input
                type="text"
                required
                value={form.street}
                onChange={(e) => update('street', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Número de domicilio *
              </label>
              <input
                type="text"
                required
                value={form.streetNumber}
                onChange={(e) => update('streetNumber', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Piso o departamento (opcional)
              </label>
              <input
                type="text"
                value={form.floorApt}
                onChange={(e) => update('floorApt', e.target.value)}
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dirección complementaria o referencias (opcional)
              </label>
              <input
                type="text"
                value={form.addressNotes}
                onChange={(e) => update('addressNotes', e.target.value)}
                placeholder="Entre calles, horario sugerido, portería..."
                className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Sports & Commercial Data */}
        <div>
          <h2 className="font-display font-bold text-lg text-[#0B1528] flex items-center gap-2 pb-3 border-b border-slate-100 mb-4">
            <Trophy className="w-5 h-5 text-lime-600" />
            Datos deportivos y comerciales
          </h2>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nombre del club al que pertenece (opcional)
            </label>
            <input
              type="text"
              value={form.clubName}
              onChange={(e) => update('clubName', e.target.value)}
              placeholder="Ej: Club Atlético Pádel Norte"
              className="w-full bg-[#F4F6F9] focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl px-3.5 py-2.5 text-sm outline-none"
            />
            <p className="text-xs text-slate-500 mt-1.5">
              Indicá tu club para acceder próximamente a beneficios especiales para socios, profesores y distribuidores.
            </p>
          </div>
        </div>

        {/* Terms & Submit */}
        <div className="pt-4 border-t border-slate-100 space-y-5">
          <label className="flex items-start gap-2.5 cursor-pointer text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.acceptedTerms}
              onChange={(e) => update('acceptedTerms', e.target.checked)}
              className="w-4 h-4 mt-1 accent-[#1D63FF]"
            />
            <span>
              Acepto los{' '}
              <span className="font-semibold text-[#0B1528] underline">Términos y Condiciones</span> y
              la{' '}
              <span className="font-semibold text-[#0B1528] underline">
                Política de Privacidad y Protección de Datos
              </span>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
          >
            {submitting ? 'Registrando cuenta...' : 'Crear mi cuenta'}
            <ArrowRight className="w-4 h-4 text-lime-400" />
          </button>

          <p className="text-center text-sm text-slate-600">
            ¿Ya tenés cuenta?{' '}
            <Link to="/login" className="font-bold text-[#1D63FF] hover:underline">
              Iniciá sesión acá
            </Link>
          </p>
        </div>
      </form>
    </div>
  );
}
