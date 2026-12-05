import { Link } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Info, X, ShieldCheck, Truck, Award } from 'lucide-react';
import { useStore } from '@/context/StoreContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-start gap-2.5 p-3.5 rounded-2xl shadow-xl border text-sm font-medium backdrop-blur-md transition-all ${
            t.type === 'success'
              ? 'bg-[#0B1528] text-white border-lime-400/50'
              : t.type === 'error'
              ? 'bg-rose-950 text-white border-rose-500/50'
              : 'bg-slate-900 text-white border-blue-400/50'
          }`}
        >
          {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-lime-400 shrink-0 mt-0.5" />}
          {t.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />}
          <span className="flex-1 leading-snug">{t.text}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Footer() {
  const { bootstrap } = useStore();
  const categories = bootstrap?.categories ?? [];
  const storeName = bootstrap?.settings?.store_name || 'GAMERLAND PADEL STORE';

  return (
    <footer className="bg-[#060D1A] text-slate-300 mt-20">
      {/* Trust Strip */}
      <div className="border-b border-white/10 bg-[#0B1528]">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-lime-400" />
            </div>
            <div>
              <p className="font-display font-bold text-white text-sm">Especialistas en Pádel</p>
              <p className="text-xs text-slate-400">Equipamiento oficial e infraestructura para clubes</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-lime-400" />
            </div>
            <div>
              <p className="font-display font-bold text-white text-sm">Despachos a todo el país</p>
              <p className="text-xs text-slate-400">Embalaje protegido y seguimiento de pedidos</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-lime-400" />
            </div>
            <div>
              <p className="font-display font-bold text-white text-sm">Compra Segura & Clubes</p>
              <p className="text-xs text-slate-400">Stock real verificado y atención personalizada</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer */}
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div>
          <h3 className="font-display font-bold text-white text-lg mb-3">{storeName}</h3>
          <p className="text-sm text-slate-400 leading-relaxed">
            Tienda especializada en paletas, pelotas, indumentaria técnica, césped sintético y canchas de pádel profesionales.
          </p>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-3">
            Categorías
          </h4>
          <ul className="space-y-2 text-sm">
            {categories.slice(0, 4).map((c) => (
              <li key={c.id}>
                <Link to={`/categoria/${c.slug}`} className="hover:text-lime-400 transition">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-3">
            Infraestructura & Más
          </h4>
          <ul className="space-y-2 text-sm">
            {categories.slice(4).map((c) => (
              <li key={c.id}>
                <Link to={`/categoria/${c.slug}`} className="hover:text-lime-400 transition">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-display font-bold text-white text-sm uppercase tracking-wider mb-3">
            Mi Cuenta
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/registro" className="hover:text-lime-400 transition">
                Crear cuenta / Registrar club
              </Link>
            </li>
            <li>
              <Link to="/login" className="hover:text-lime-400 transition">
                Iniciar sesión
              </Link>
            </li>
            <li>
              <Link to="/carrito" className="hover:text-lime-400 transition">
                Carrito de compras
              </Link>
            </li>
            <li>
              <Link to="/cuenta" className="hover:text-lime-400 transition">
                Historial de pedidos
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 py-5 px-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {storeName}. Todos los derechos reservados.
      </div>
    </footer>
  );
}
