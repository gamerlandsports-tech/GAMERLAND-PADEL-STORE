import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  User as UserIcon,
  Menu,
  X,
  Pencil,
  Eye,
  LayoutDashboard,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch, formatCurrency } from '@/lib/api';
import type { Product } from '@/types/store';

export function Navbar() {
  const {
    user,
    bootstrap,
    cartCount,
    setIsCartOpen,
    logout,
    adminEditMode,
    setAdminEditMode,
    previewAsVisitor,
    setPreviewAsVisitor,
  } = useStore();

  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<{
    products: Product[];
    categories: { id: number; slug: string; name: string; imageUrl: string }[];
  } | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<{
          products: Product[];
          categories: { id: number; slug: string; name: string; imageUrl: string }[];
        }>(`/api/store/search-suggestions?q=${encodeURIComponent(q)}`);
        setSuggestions(res);
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setShowSuggestions(false);
    navigate(`/buscar?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const categories = bootstrap?.categories ?? [];
  const storeName = bootstrap?.settings?.store_name || 'GAMERLAND PADEL STORE';

  return (
    <header className="sticky top-0 z-40 w-full shadow-sm">
      {/* Admin-only Live Toolbar (NEVER rendered for visitors or customers) */}
      {user?.role === 'admin' && (
        <div className="bg-[#060D1A] border-b border-slate-800 text-white px-4 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-lime-400/15 text-lime-300 border border-lime-400/30 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse" />
                Modo Administrador
              </span>
              <span className="text-slate-400 hidden sm:inline">
                Editá secciones y categorías directo en portada o desde el panel completo.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPreviewAsVisitor(false);
                  setAdminEditMode(!adminEditMode);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  adminEditMode && !previewAsVisitor
                    ? 'bg-lime-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                {adminEditMode && !previewAsVisitor ? 'Edición en Vivo: ACTIVA' : 'Edición en Vivo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = !previewAsVisitor;
                  setPreviewAsVisitor(next);
                  if (next) setAdminEditMode(false);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  previewAsVisitor
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                {previewAsVisitor ? 'Viendo como Visitante' : 'Vista Previa'}
              </button>
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium transition"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                Panel Admin
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Top promo strip */}
      <div className="bg-[#0B1528] text-slate-200 text-xs py-1.5 px-4 border-b border-white/10">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <p className="truncate">
            <span className="text-lime-400 font-semibold">PRO PERFORMANCE</span> · Equipamiento técnico, césped sintético y canchas llave en mano
          </p>
          <div className="hidden md:flex items-center gap-4 text-slate-300 shrink-0">
            <Link to="/buscar?onSale=true" className="hover:text-lime-400 transition">
              Ofertas Vigentes
            </Link>
            <span>|</span>
            <Link to="/categoria/canchas-de-padel" className="hover:text-lime-400 transition">
              Asesoramiento a Clubes
            </Link>
          </div>
        </div>
      </div>

      {/* Main Header */}
      <div className="bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 h-16 md:h-20 flex items-center justify-between gap-3 md:gap-6">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            aria-label="Abrir menú"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-10 h-10 rounded-xl bg-[#0B1528] flex items-center justify-center shadow-sm group-hover:bg-[#1D63FF] transition-colors relative overflow-hidden">
              <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
                <path
                  d="M16 4C10.5 4 7 8.2 7 13.8c0 5.4 3.4 9.2 7.8 9.8v4.4h2.4v-4.4C21.6 23 25 19.2 25 13.8 25 8.2 21.5 4 16 4Z"
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                />
                <circle cx="13" cy="12" r="1.3" fill="#A3E635" />
                <circle cx="19" cy="12" r="1.3" fill="#A3E635" />
                <circle cx="16" cy="16" r="1.3" fill="#A3E635" />
              </svg>
            </div>
            <div className="leading-none">
              <span className="font-display font-bold text-base md:text-lg tracking-tight text-[#0B1528] block">
                {storeName.split(' ')[0] || 'GAMERLAND'}
              </span>
              <span className="text-[10px] font-semibold tracking-[0.2em] text-[#1D63FF] uppercase block mt-0.5">
                PADEL STORE
              </span>
            </div>
          </Link>

          {/* Smart Search Bar */}
          <div ref={searchRef} className="hidden md:block flex-1 max-w-xl relative">
            <form onSubmit={handleSearchSubmit} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Buscar paletas, pelotas, marcas, zapatillas, canchas..."
                className="w-full bg-[#F4F6F9] hover:bg-slate-100 focus:bg-white border border-slate-200 focus:border-[#1D63FF] rounded-xl pl-10 pr-24 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition"
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 bg-[#0B1528] hover:bg-[#1D63FF] text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg transition cursor-pointer"
              >
                Buscar
              </button>
            </form>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions && (suggestions.products.length > 0 || suggestions.categories.length > 0) && (
              <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50">
                {suggestions.categories.length > 0 && (
                  <div className="p-3 border-b border-slate-100 bg-slate-50/70">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                      Categorías
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestions.categories.map((cat) => (
                        <Link
                          key={cat.id}
                          to={`/categoria/${cat.slug}`}
                          onClick={() => setShowSuggestions(false)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:border-[#1D63FF] hover:text-[#1D63FF] transition"
                        >
                          {cat.name}
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
                <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                  {suggestions.products.map((p) => (
                    <Link
                      key={p.id}
                      to={`/producto/${p.slug}`}
                      onClick={() => setShowSuggestions(false)}
                      className="flex items-center gap-3 p-3 hover:bg-slate-50 transition"
                    >
                      <img
                        src={p.images[0] || '/images/cat-paletas.jpg'}
                        alt={p.name}
                        className="w-12 h-12 rounded-lg object-cover bg-[#F4F6F9]"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#1D63FF] uppercase">{p.brand}</p>
                        <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-[#0B1528]">
                          {formatCurrency(p.effectivePrice)}
                        </p>
                        {p.hasOffer && (
                          <p className="text-xs text-slate-400 line-through">
                            {formatCurrency(p.price)}
                          </p>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Actions: Account + Cart */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to={user.role === 'admin' ? '/admin' : '/cuenta'}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F4F6F9] hover:bg-slate-200/70 text-slate-900 text-sm font-medium transition"
                >
                  <UserIcon className="w-4 h-4 text-[#1D63FF]" />
                  <span className="hidden sm:inline max-w-[120px] truncate">
                    {user.firstName || user.email.split('@')[0]}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  title="Cerrar sesión"
                  className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-[#0B1528] text-slate-800 text-sm font-semibold transition"
              >
                <UserIcon className="w-4 h-4 text-[#1D63FF]" />
                <span className="hidden sm:inline">Ingresar</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-white text-sm font-semibold transition cursor-pointer"
              aria-label="Abrir carrito"
            >
              <ShoppingBag className="w-4 h-4 text-lime-400" />
              <span className="hidden sm:inline">Carrito</span>
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-lime-400 text-slate-950 text-xs font-bold">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Search */}
        <div className="md:hidden px-4 pb-3">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar productos o marcas..."
              className="w-full bg-[#F4F6F9] border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-[#1D63FF]"
            />
          </form>
        </div>

        {/* Static & Fixed Categories Bar underneath Search (always visible across all viewports) */}
        <nav className="block border-t border-slate-200/80 bg-white">
          <div className="max-w-7xl mx-auto px-4 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1 py-2">
              {categories.map((cat) => {
                const isActive = location.pathname === `/categoria/${cat.slug}`;
                return (
                  <Link
                    key={cat.id}
                    to={`/categoria/${cat.slug}`}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold tracking-wide whitespace-nowrap transition ${
                      isActive
                        ? 'bg-[#0B1528] text-lime-400 shadow-xs'
                        : 'text-slate-700 hover:text-[#1D63FF] hover:bg-blue-50/70'
                    }`}
                  >
                    {cat.name}
                  </Link>
                );
              })}
            </div>
            <Link
              to="/buscar?onSale=true"
              className="px-3 py-1 rounded-full bg-lime-400/25 text-[#0B1528] border border-lime-400/60 text-xs font-bold whitespace-nowrap hover:bg-lime-400 transition shrink-0"
            >
              OFERTAS
            </Link>
          </div>
        </nav>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-2 shadow-lg">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 px-2">
            Categorías
          </p>
          <div className="grid grid-cols-2 gap-2">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/categoria/${cat.slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F4F6F9] hover:bg-blue-50 text-xs font-bold text-slate-800"
              >
                <img src={cat.imageUrl} alt={cat.name} className="w-7 h-7 rounded-md object-cover" />
                <span className="truncate">{cat.name}</span>
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
            <Link
              to="/buscar?onSale=true"
              onClick={() => setMobileMenuOpen(false)}
              className="text-xs font-bold text-[#1D63FF]"
            >
              Ver todas las ofertas
            </Link>
            {user ? (
              <Link
                to={user.role === 'admin' ? '/admin' : '/cuenta'}
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-semibold text-slate-700"
              >
                Mi cuenta ({user.firstName || user.email.split('@')[0]})
              </Link>
            ) : (
              <Link
                to="/registro"
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-semibold text-slate-700"
              >
                Crear cuenta
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
