import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Info,
  Lock,
  MapPin,
  ShieldCheck,
  BookmarkCheck,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch, formatCurrency } from '@/lib/api';

const REQUIRED_FIELDS: { key: keyof ShippingState; label: string }[] = [
  { key: 'email', label: 'Correo electrónico' },
  { key: 'firstName', label: 'Nombre' },
  { key: 'lastName', label: 'Apellido' },
  { key: 'phone', label: 'Celular' },
  { key: 'province', label: 'Provincia' },
  { key: 'city', label: 'Localidad' },
  { key: 'postalCode', label: 'Código postal' },
  { key: 'street', label: 'Calle' },
  { key: 'streetNumber', label: 'Número' },
];

interface ShippingState {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  street: string;
  streetNumber: string;
  floorApt: string;
  addressNotes: string;
  clubName: string;
}

export function CheckoutPage() {
  const {
    user,
    bootstrap,
    cart,
    cartSubtotal,
    cartDiscountTotal,
    cartTotal,
    clearCart,
    activeDraftId,
    setActiveDraftId,
    refreshUser,
    notify,
  } = useStore();

  const [shipping, setShipping] = useState<ShippingState>({
    email: '',
    firstName: '',
    lastName: '',
    phone: '',
    province: '',
    city: '',
    postalCode: '',
    street: '',
    streetNumber: '',
    floorApt: '',
    addressNotes: '',
    clubName: '',
  });
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [createdOrder, setCreatedOrder] = useState<{
    orderNumber: string;
    total: number;
    isDraft?: boolean;
  } | null>(null);

  useEffect(() => {
    if (user) {
      setShipping({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        province: user.province,
        city: user.city,
        postalCode: user.postalCode,
        street: user.street,
        streetNumber: user.streetNumber,
        floorApt: user.floorApt,
        addressNotes: user.addressNotes,
        clubName: user.clubName,
      });
    }
  }, [user]);

  if (createdOrder) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg p-8">
          <div className="w-16 h-16 rounded-2xl bg-lime-400/25 flex items-center justify-center mx-auto mb-4">
            {createdOrder.isDraft ? (
              <BookmarkCheck className="w-9 h-9 text-[#1D63FF]" />
            ) : (
              <CheckCircle2 className="w-9 h-9 text-lime-600" />
            )}
          </div>
          <span className="inline-block px-3 py-1 rounded-full bg-[#0B1528] text-lime-400 text-xs font-bold mb-3">
            {createdOrder.isDraft ? 'PEDIDO GUARDADO (SIN CONFIRMAR)' : 'PEDIDO CONFIRMADO'}
          </span>
          <h1 className="font-display font-bold text-2xl text-[#0B1528] mb-2">
            {createdOrder.isDraft
              ? 'Tu pedido quedó guardado para editar o confirmar después'
              : `¡Gracias por tu pedido, ${shipping.firstName}!`}
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            {createdOrder.isDraft ? 'Borrador' : 'Pedido'}{' '}
            <strong className="text-[#0B1528]">#{createdOrder.orderNumber}</strong> por un total de{' '}
            <strong className="text-[#0B1528]">{formatCurrency(createdOrder.total)}</strong>.
          </p>
          <div className="p-4 rounded-2xl bg-[#F4F6F9] text-xs text-slate-600 mb-6">
            {createdOrder.isDraft
              ? 'Podés modificar cantidades, agregar más artículos o completar tus datos y confirmarlo desde "Mis Pedidos" todas las veces que quieras.'
              : `Nuestro equipo comercial se comunicará al ${shipping.phone} o a ${shipping.email} para coordinar el pago y la entrega.`}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/cuenta"
              className="px-5 py-2.5 rounded-xl bg-[#0B1528] text-white text-sm font-bold"
            >
              {createdOrder.isDraft ? 'Editar o confirmar en Mis Pedidos' : 'Ver mis pedidos'}
            </Link>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-800 text-sm font-semibold"
            >
              Seguir explorando
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display font-bold text-2xl mb-2">Tu carrito está vacío</h1>
        <Link to="/" className="text-sm font-bold text-[#1D63FF] underline">
          Volver a la tienda
        </Link>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
          <Lock className="w-10 h-10 text-[#1D63FF] mx-auto mb-3" />
          <h1 className="font-display font-bold text-2xl text-[#0B1528] mb-2">
            Ingresá o registrate con tu correo para guardar o confirmar tu pedido
          </h1>
          <p className="text-sm text-slate-500 mb-6">
            Tu carrito queda guardado de forma segura mientras ingresás o creás tu cuenta.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/login?redirect=/checkout"
              className="px-6 py-3 rounded-xl bg-[#0B1528] text-white text-sm font-bold hover:bg-[#1D63FF] transition"
            >
              Iniciar sesión
            </Link>
            <Link
              to="/registro"
              className="px-6 py-3 rounded-xl bg-lime-400 text-slate-950 text-sm font-bold hover:bg-lime-300 transition"
            >
              Registrarme por correo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    setMissingFields([]);
    try {
      const res = await apiFetch<{
        order: { orderNumber: string; total: number };
        message: string;
      }>('/api/store/orders/draft', {
        method: 'POST',
        body: JSON.stringify({
          draftOrderId: activeDraftId ?? undefined,
          items: cart.map((i) => ({
            productId: i.productId,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
            looseQuantity: i.looseQuantity || 0,
          })),
          notes,
          shippingAddress: shipping,
        }),
      });
      clearCart();
      setCreatedOrder({ ...res.order, isDraft: true });
      notify('success', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo guardar el pedido.');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = REQUIRED_FIELDS.filter((f) => !shipping[f.key]?.trim()).map((f) => f.label);
    if (missing.length > 0) {
      setMissingFields(missing);
      notify(
        'error',
        'Completá todos los datos obligatorios antes de confirmar el pedido, o guardalo como borrador.'
      );
      return;
    }
    setMissingFields([]);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        order: { orderNumber: string; total: number };
        message: string;
      }>('/api/store/orders', {
        method: 'POST',
        body: JSON.stringify({
          draftOrderId: activeDraftId ?? undefined,
          items: cart.map((i) => ({
            productId: i.productId,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
            looseQuantity: i.looseQuantity || 0,
          })),
          notes,
          shippingAddress: shipping,
        }),
      });
      clearCart();
      await refreshUser();
      setCreatedOrder(res.order);
      notify('success', res.message);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'No se pudo confirmar el pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="font-display font-bold text-3xl text-[#0B1528]">Finalizar Pedido</h1>
        {activeDraftId && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-xs font-bold text-[#1D63FF]">
            <span>Editando pedido guardado #{activeDraftId}</span>
            <button
              type="button"
              onClick={() => setActiveDraftId(null)}
              className="underline text-slate-600 cursor-pointer"
            >
              Crear como pedido nuevo
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmitOrder} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#1D63FF] shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed">
              <p className="font-bold text-[#0B1528] mb-0.5">
                Coordinación comercial directa (sin cobro online activo)
              </p>
              <p>
                {bootstrap?.settings?.payment_notice ||
                  'Confirmá tu pedido y coordinamos el pago y envío directamente.'}
              </p>
            </div>
          </div>

          {missingFields.length > 0 && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold mb-1">
                  Para confirmar tu pedido necesitás completar todos los datos obligatorios:
                </p>
                <p>{missingFields.join(', ')}.</p>
                <p className="mt-1 text-slate-700">
                  Si todavía no los tenés a mano, podés hacer clic en{' '}
                  <strong>Guardar pedido para después</strong> y completarlo más tarde.
                </p>
              </div>
            </div>
          )}

          {/* Shipping & Contact Form */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-[#0B1528] flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#1D63FF]" />
                Datos obligatorios para confirmar el pedido
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Al confirmar, estos datos también se guardarán automáticamente en tu perfil.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo electrónico *
                </label>
                <input
                  type="email"
                  value={shipping.email}
                  onChange={(e) => setShipping({ ...shipping, email: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre *</label>
                <input
                  type="text"
                  value={shipping.firstName}
                  onChange={(e) => setShipping({ ...shipping, firstName: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Apellido *</label>
                <input
                  type="text"
                  value={shipping.lastName}
                  onChange={(e) => setShipping({ ...shipping, lastName: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Celular *</label>
                <input
                  type="text"
                  value={shipping.phone}
                  onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Club (opcional)
                </label>
                <input
                  type="text"
                  value={shipping.clubName}
                  onChange={(e) => setShipping({ ...shipping, clubName: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Provincia *</label>
                <input
                  type="text"
                  value={shipping.province}
                  onChange={(e) => setShipping({ ...shipping, province: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Localidad *</label>
                <input
                  type="text"
                  value={shipping.city}
                  onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Código Postal *
                </label>
                <input
                  type="text"
                  value={shipping.postalCode}
                  onChange={(e) => setShipping({ ...shipping, postalCode: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Calle *</label>
                <input
                  type="text"
                  value={shipping.street}
                  onChange={(e) => setShipping({ ...shipping, street: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Número *</label>
                <input
                  type="text"
                  value={shipping.streetNumber}
                  onChange={(e) => setShipping({ ...shipping, streetNumber: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Piso / Depto (opcional)
                </label>
                <input
                  type="text"
                  value={shipping.floorApt}
                  onChange={(e) => setShipping({ ...shipping, floorApt: e.target.value })}
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Notas adicionales del pedido (opcional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Horario preferido, consulta por envío o facturación..."
                  className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="lg:col-span-5">
          <div className="bg-[#0B1528] text-white rounded-3xl p-6 sticky top-28 space-y-4">
            <h2 className="font-display font-bold text-xl">Tu Pedido</h2>
            <div className="divide-y divide-white/10 max-h-64 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div
                  key={`${item.productId}-${item.variantLabel}`}
                  className="py-3 flex justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-xs text-slate-400">
                      {item.quantity} u. {item.variantLabel ? `· ${item.variantLabel}` : ''}
                      {(item.looseQuantity || 0) > 0
                        ? ` + ${item.looseQuantity} unid. suelta(s) (${formatCurrency(item.looseUnitPrice)} c/u)`
                        : ''}
                    </p>
                  </div>
                  <span className="font-bold shrink-0">
                    {formatCurrency(
                      item.effectivePrice * item.quantity +
                        item.looseUnitPrice * (item.looseQuantity || 0)
                    )}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal</span>
                <span>{formatCurrency(cartSubtotal)}</span>
              </div>
              {cartDiscountTotal > 0 && (
                <div className="flex justify-between text-lime-400 font-semibold">
                  <span>Descuentos</span>
                  <span>-{formatCurrency(cartDiscountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-xl font-display font-bold pt-2 border-t border-white/10">
                <span>Total</span>
                <span className="text-lime-400">{formatCurrency(cartTotal)}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="submit"
                disabled={submitting || savingDraft}
                className="w-full py-3.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-display font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <ShieldCheck className="w-5 h-5" />
                {submitting ? 'Confirmando pedido...' : 'Confirmar Pedido'}
              </button>

              <button
                type="button"
                disabled={submitting || savingDraft}
                onClick={handleSaveDraft}
                className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <BookmarkCheck className="w-4 h-4 text-lime-400" />
                {savingDraft
                  ? 'Guardando borrador...'
                  : activeDraftId
                  ? 'Actualizar pedido guardado (sin confirmar)'
                  : 'Guardar pedido para después (sin confirmar)'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
