import { Link, useNavigate } from 'react-router-dom';
import { X, Trash2, Plus, Minus, ShoppingBag, ArrowRight } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { formatCurrency } from '@/lib/api';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartSubtotal,
    cartDiscountTotal,
    cartTotal,
    isCartOpen,
    setIsCartOpen,
    updateCartQuantity,
    updateCartLooseQuantity,
    removeFromCart,
  } = useStore();
  const navigate = useNavigate();

  if (!isCartOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0B1528]/55 backdrop-blur-xs transition-opacity"
        onClick={() => setIsCartOpen(false)}
      />

      {/* Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0B1528] text-white">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-lime-400" />
            <h2 className="font-display font-bold text-lg">Tu Carrito ({cartCount})</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            className="p-1.5 rounded-lg hover:bg-white/10 transition cursor-pointer"
            aria-label="Cerrar carrito"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-16 h-16 rounded-2xl bg-[#F4F6F9] flex items-center justify-center mb-4">
                <ShoppingBag className="w-8 h-8 text-slate-400" />
              </div>
              <p className="font-display font-semibold text-slate-900 mb-1">
                Tu carrito está vacío
              </p>
              <p className="text-sm text-slate-500 max-w-xs mb-6">
                Explorá nuestras categorías de paletas, pelotas, zapatillas e infraestructura para pádel.
              </p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/categoria/paletas');
                }}
                className="px-5 py-2.5 rounded-xl bg-[#0B1528] text-white text-sm font-semibold hover:bg-[#1D63FF] transition cursor-pointer"
              >
                Explorar Paletas
              </button>
            </div>
          ) : (
            cart.map((item) => {
              const linePacksTotal = item.effectivePrice * item.quantity;
              const lineLooseTotal = item.looseUnitPrice * (item.looseQuantity || 0);
              return (
                <div
                  key={`${item.productId}-${item.variantLabel}`}
                  className="p-3.5 rounded-2xl border border-slate-200 bg-[#F9FAFC] space-y-3"
                >
                  <div className="flex gap-3.5">
                    <Link
                      to={`/producto/${item.slug}`}
                      onClick={() => setIsCartOpen(false)}
                      className="w-20 h-20 rounded-xl bg-[#F4F6F9] overflow-hidden shrink-0"
                    >
                      <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-bold uppercase text-[#1D63FF]">{item.brand}</p>
                      <Link
                        to={`/producto/${item.slug}`}
                        onClick={() => setIsCartOpen(false)}
                        className="text-sm font-semibold text-slate-900 hover:text-[#1D63FF] line-clamp-1"
                      >
                        {item.name}
                      </Link>
                      {item.variantLabel && (
                        <p className="text-xs text-slate-500 mt-0.5">{item.variantLabel}</p>
                      )}

                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-slate-200 bg-white rounded-lg">
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantLabel, item.quantity - 1)
                            }
                            className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateCartQuantity(item.productId, item.variantLabel, item.quantity + 1)
                            }
                            className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="text-right">
                          <p className="text-sm font-bold text-[#0B1528]">
                            {formatCurrency(linePacksTotal + lineLooseTotal)}
                          </p>
                          {item.effectivePrice < item.price && item.quantity > 0 && (
                            <p className="text-[11px] text-slate-400 line-through">
                              {formatCurrency(item.price * item.quantity)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId, item.variantLabel)}
                      className="text-slate-400 hover:text-rose-600 self-start p-1 cursor-pointer"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Loose Units Selector (+15%) */}
                  {item.allowLooseUnits && (
                    <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2 text-xs bg-white rounded-xl p-2.5">
                      <div>
                        <p className="font-bold text-[#0B1528]">
                          Unidades sueltas <span className="text-[#1D63FF]">(+15%)</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatCurrency(item.looseUnitPrice)} c/u
                          {item.looseQuantity > 0
                            ? ` · Subtotal: ${formatCurrency(lineLooseTotal)}`
                            : ''}
                        </p>
                      </div>
                      <div className="inline-flex items-center border border-slate-200 bg-[#F4F6F9] rounded-lg">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLooseQuantity(
                              item.productId,
                              item.variantLabel,
                              item.looseQuantity - 1
                            )
                          }
                          className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2.5 text-xs font-bold">{item.looseQuantity || 0}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCartLooseQuantity(
                              item.productId,
                              item.variantLabel,
                              (item.looseQuantity || 0) + 1
                            )
                          }
                          className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Summary Footer */}
        {cart.length > 0 && (
          <div className="p-5 border-t border-slate-200 bg-white space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatCurrency(cartSubtotal)}</span>
              </div>
              {cartDiscountTotal > 0 && (
                <div className="flex justify-between text-lime-700 font-semibold">
                  <span>Descuentos aplicados</span>
                  <span>-{formatCurrency(cartDiscountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#0B1528] pt-2 border-t border-slate-100">
                <span>Total estimado</span>
                <span>{formatCurrency(cartTotal)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Link
                to="/carrito"
                onClick={() => setIsCartOpen(false)}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
              >
                Ver carrito
              </Link>
              <Link
                to="/checkout"
                onClick={() => setIsCartOpen(false)}
                className="py-2.5 px-4 rounded-xl bg-lime-400 hover:bg-lime-300 text-slate-950 text-center text-sm font-bold inline-flex items-center justify-center gap-1.5 transition"
              >
                Iniciar compra
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
