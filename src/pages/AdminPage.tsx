import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  LayoutTemplate,
  Sparkles,
  ShoppingBag,
  Users,
  Settings,
  Pencil,
  Eye,
  AlertTriangle,
  Trophy,
} from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { apiFetch, formatCurrency } from '@/lib/api';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminStorefrontTab } from './admin/AdminStorefrontTab';
import { AdminPromotionsTab } from './admin/AdminPromotionsTab';
import {
  AdminCustomersTab,
  AdminOrdersTab,
  AdminSettingsTab,
} from './admin/AdminOrdersCustomersTab';
import type { Category } from '@/types/store';

interface AdminStats {
  totalCustomers: number;
  totalProducts: number;
  activeProducts: number;
  sampleProducts: number;
  totalOrders: number;
  totalRevenue: number;
  pendingOrders: number;
  topProducts: { id: number; name: string; brand: string; sales_count: number; stock: number }[];
  lowStock: { id: number; name: string; brand: string; stock: number }[];
  clubs: { club_name: string; members: number }[];
}

export function AdminPage() {
  const { user, authLoading, refreshBootstrap, setAdminEditMode, setPreviewAsVisitor } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const tab = searchParams.get('tab') || 'dashboard';
  const editProductId = searchParams.get('edit') ? Number(searchParams.get('edit')) : null;

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

  const loadAdminCore = async () => {
    const [stRes, catRes] = await Promise.all([
      apiFetch<AdminStats>('/api/admin/stats'),
      apiFetch<{ categories: Category[] }>('/api/admin/categories'),
    ]);
    setStats(stRes);
    setCategories(catRes.categories);
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminCore();
    }
  }, [user]);

  if (authLoading) {
    return <div className="p-12 text-center text-slate-500">Verificando acceso administrativo...</div>;
  }

  if (!user || user.role !== 'admin') {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  const handleDataChanged = async () => {
    await Promise.all([refreshBootstrap(), loadAdminCore()]);
  };

  const tabs = [
    { id: 'dashboard', label: 'Resumen', icon: LayoutDashboard },
    { id: 'products', label: 'Productos', icon: Package },
    { id: 'storefront', label: 'Portada y Categorías', icon: LayoutTemplate },
    { id: 'promotions', label: 'Ofertas', icon: Sparkles },
    { id: 'orders', label: 'Pedidos', icon: ShoppingBag },
    { id: 'customers', label: 'Clientes', icon: Users },
    { id: 'settings', label: 'Configuración', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider mb-1">
            PANEL PRIVADO
          </span>
          <h1 className="font-display font-bold text-3xl text-[#0B1528]">
            Administración de Tienda
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setPreviewAsVisitor(false);
              setAdminEditMode(true);
              navigate('/');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1528] hover:bg-[#1D63FF] text-lime-400 hover:text-white text-xs font-bold transition cursor-pointer"
          >
            <Pencil className="w-4 h-4" />
            Edición en Vivo en Portada
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminEditMode(false);
              setPreviewAsVisitor(true);
              navigate('/');
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#1D63FF]" />
            Vista Previa Visitante
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 mb-6 border-b border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSearchParams({ tab: t.id })}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                active
                  ? 'bg-[#0B1528] text-white shadow-sm'
                  : 'bg-[#F4F6F9] text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-lime-400' : 'text-slate-500'}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Views */}
      {tab === 'dashboard' && stats && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-400">Facturación Pedidos</p>
              <p className="font-display font-bold text-2xl sm:text-3xl text-[#0B1528] mt-1">
                {formatCurrency(stats.totalRevenue)}
              </p>
              <p className="text-xs text-slate-500 mt-1">{stats.totalOrders} pedidos totales</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-400">Pedidos Pendientes</p>
              <p className="font-display font-bold text-2xl sm:text-3xl text-[#1D63FF] mt-1">
                {stats.pendingOrders}
              </p>
              <p className="text-xs text-slate-500 mt-1">Requieren seguimiento</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-400">Productos Activos</p>
              <p className="font-display font-bold text-2xl sm:text-3xl text-[#0B1528] mt-1">
                {stats.activeProducts}
              </p>
              <p className="text-xs text-slate-500 mt-1">De {stats.totalProducts} cargados</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <p className="text-xs font-bold uppercase text-slate-400">Clientes Registrados</p>
              <p className="font-display font-bold text-2xl sm:text-3xl text-[#0B1528] mt-1">
                {stats.totalCustomers}
              </p>
              <p className="text-xs text-slate-500 mt-1">{stats.clubs.length} clubes vinculados</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top Selling */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-display font-bold text-base text-[#0B1528] mb-3">
                Productos Más Vendidos
              </h3>
              <div className="divide-y divide-slate-100 text-sm">
                {stats.topProducts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{p.name}</p>
                      <p className="text-xs text-slate-400">{p.brand}</p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1D63FF] text-xs font-bold shrink-0">
                      {p.sales_count} v.
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Low Stock Alerts */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-display font-bold text-base text-[#0B1528] mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Alertas de Stock Bajo
              </h3>
              {stats.lowStock.length === 0 ? (
                <p className="text-xs text-slate-500">Todos los productos tienen stock saludable.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {stats.lowStock.map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-800">{p.name}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold shrink-0">
                        {p.stock} u.
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Clubs Directory */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-display font-bold text-base text-[#0B1528] mb-3 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-lime-600" />
                Clubes Registrados
              </h3>
              {stats.clubs.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Aún no hay clientes vinculados a un club. Cuando los usuarios completen su club al registrarse, aparecerán aquí.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 text-sm">
                  {stats.clubs.map((c) => (
                    <div key={c.club_name} className="py-2.5 flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{c.club_name}</span>
                      <span className="text-xs font-bold text-[#1D63FF]">
                        {c.members} jugador{c.members === 1 ? '' : 'es'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <AdminProductsTab
          categories={categories}
          initialEditId={editProductId}
          onChanged={handleDataChanged}
        />
      )}

      {tab === 'storefront' && <AdminStorefrontTab onChanged={handleDataChanged} />}

      {tab === 'promotions' && (
        <AdminPromotionsTab categories={categories} onChanged={handleDataChanged} />
      )}

      {tab === 'orders' && <AdminOrdersTab />}

      {tab === 'customers' && <AdminCustomersTab />}

      {tab === 'settings' && <AdminSettingsTab onChanged={handleDataChanged} />}
    </div>
  );
}
