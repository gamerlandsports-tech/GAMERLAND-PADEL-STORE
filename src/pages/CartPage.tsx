import { Link } from 'react-router-dom';
import { Trash2, Plus, Minus, ArrowRight, ShoppingBag, ArrowLeft } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { formatCurrency } from '@/lib/api';

export function CartPage() {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartDiscountTotal,
    cartTotal,
    updateCartQuantity,
    updateCartLooseQuantity,
    removeFromCart,
  } = useStore();

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <h1 className="font-display font-bold text-3xl text-[#0B1528] mb-2">
        Carrito de Compras ({cartCount})
      </h1>
      <p className="text-sm text-slate-500 mb-8">
        Tus productos permanecen guardados incluso si cerrás y volvés a abrir la página.
      </p>

      {cart.length === 0 ? (
        <div className="bg-[#F4F6F9] rounded-3xl p-12 text-center">
          <ShoppingBag className="w-12 h-12 text-slate-400 mx-auto mb-3" />
          <h2 className="font-display font-bold text-xl text-slate-900 mb-2">
            Todavía no agregaste productos
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            Explorá las categorías de paletas, pelotas, zapatillas e infraestructura para comenzar.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0B1528] text-white text-sm font-bold hover:bg-[#1D63FF] transition"
          >
            Continuar comprando
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {cart.map((item) => {
              const linePacksTotal = item.effectivePrice * item.quantity;
              const lineLooseTotal = item.looseUnitPrice * (item.looseQuantity || 0);
              return (
                <div
                  key={`${item.productId}-${item.variantLabel}`}
                  className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <Link
                      to={`/producto/${item.slug}`}
                      className="w-24 h-24 rounded-xl bg-[#F4F6F9] overflow-hidden shrink-0"
                    >
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <span className="text-[11px] font-bold uppercase text-[#1D63FF]">
                        {item.brand}
                      </span>
                      <Link
                        to={`/producto/${item.slug}`}
                        className="block font-display font-bold text-base text-[#0B1528] hover:text-[#1D63FF]"
                      >
                        {item.name}
                      </Link>
                      {item.variantLabel && (
                        <p className="text-xs text-slate-500 mt-0.5">Opción: {item.variantLabel}</p>
                      )}
                      <p className="text-xs text-slate-500 mt-1">
                        Precio unitario: <strong>{formatCurrency(item.effectivePrice)}</strong>
                        {item.effectivePrice < item.price && (
                          <span className="line-through ml-1.5 text-slate-400">
                            {formatCurrency(item.price)}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="inline-flex items-center border border-slate-200 rounded-xl bg-[#F4F6F9]">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.productId, item.variantLabel, item.quantity - 1)
                          }
                          className="p-2 hover:text-[#1D63FF] cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="px-3 text-sm font-bold">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.productId, item.variantLabel, item.quantity + 1)
                          }
                          className="p-2 hover:text-[#1D63FF] cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-right min-w-[100px]">
                        <p className="font-display font-bold text-base text-[#0B1528]">
                          {formatCurrency(linePacksTotal + lineLooseTotal)}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId, item.variantLabel)}
                        className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Eliminar producto"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Loose Units Selector (+15%) */}
                  {item.allowLooseUnits && (
                    <div className="pt-3 border-t border-slate-100 bg-[#F4F6F9] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#0B1528]">
                          Agregar unidades sueltas{' '}
                          <span className="text-[#1D63FF]">(+15% recargo por unidad)</span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Valor por unidad suelta: <strong>{formatCurrency(item.looseUnitPrice)}</strong>
                          {item.packUnits > 1 ? ` (presentación de ${item.packUnits} u.)` : ''}
                          {item.looseQuantity > 0
                            ? ` · Subtotal sueltas: ${formatCurrency(lineLooseTotal)}`
                            : ''}
                        </p>
                      </div>

                      <div className="inline-flex items-center border border-slate-200 rounded-xl bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLooseQuantity(
                              item.productId,
                              item.variantLabel,
                              item.looseQuantity - 1
                            )
                          }
                          className="p-2 hover:text-[#1D63FF] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-bold">{item.looseQuantity || 0}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLooseQuantity(
                              item.productId,
                              item.variantLabel,
                              (item.looseQuantity || 0) + 1
                            )
                          }
                          className="p-2 hover:text-[#1D63FF] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-bold text-[#1D63FF] hover:underline pt-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Continuar comprando
            </Link>
          </div>

          <div className="lg:col-span-4">
            <div className="bg-[#0B1528] text-white rounded-3xl p-6 sticky top-28 space-y-4">
              <h2 className="font-display font-bold text-xl">Resumen del Pedido</h2>
              <div className="space-y-2.5 text-sm border-t border-white/10 pt-4">
                <div className="flex justify-between text-slate-300">
                  <span>Subtotal productos</span>
                  <span>{formatCurrency(cartSubtotal)}</span>
                </div>
                {cartDiscountTotal > 0 && (
                  <div className="flex justify-between text-lime-400 font-semibold">
                    <span>Descuentos aplicados</span>
                    <span>-{formatCurrency(cartDiscountTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-300">
                  <span>Envío</span>
                  <span className="text-xs text-slate-400">A coordinar</span>
                </div>
                <div className="flex justify-between text-xl font-display font-bold pt-3 border-t border-white/10">
                  <span>Total</span>
                  <span className="text-lime-400">{formatCurrency(cartTotal)}</span>
                </div>
              </div>

              <Link
                to="/checkout"
                className="w-full py-3.5 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition"
              >
                Iniciar proceso de compra
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
