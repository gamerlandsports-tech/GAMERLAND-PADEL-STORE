import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import type { CartItem, Order, Product, StoreBootstrap, User } from '@/types/store';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface StoreContextValue {
  user: User | null;
  authLoading: boolean;
  bootstrap: StoreBootstrap | null;
  bootstrapLoading: boolean;
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  cartDiscountTotal: number;
  cartTotal: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (product: Product, quantity?: number, variantLabel?: string) => boolean;
  updateCartQuantity: (productId: number, variantLabel: string, quantity: number) => void;
  updateCartLooseQuantity: (productId: number, variantLabel: string, looseQuantity: number) => void;
  removeFromCart: (productId: number, variantLabel: string) => void;
  clearCart: () => void;
  activeDraftId: number | null;
  setActiveDraftId: (id: number | null) => void;
  loadDraftIntoCart: (order: Order) => void;
  refreshUser: () => Promise<void>;
  refreshBootstrap: () => Promise<void>;
  logout: () => Promise<void>;
  adminEditMode: boolean;
  setAdminEditMode: (val: boolean) => void;
  previewAsVisitor: boolean;
  setPreviewAsVisitor: (val: boolean) => void;
  isAdminOverlayVisible: boolean;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);
const CART_STORAGE_KEY = 'gamerland_padel_cart_v1';
const DRAFT_ID_STORAGE_KEY = 'gamerland_padel_draft_id_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState<StoreBootstrap | null>(null);
  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [adminEditMode, setAdminEditMode] = useState(false);
  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_ID_STORAGE_KEY);
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (activeDraftId) localStorage.setItem(DRAFT_ID_STORAGE_KEY, String(activeDraftId));
      else localStorage.removeItem(DRAFT_ID_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [activeDraftId]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved) as Partial<CartItem>[];
      return parsed.map((i) => ({
        productId: Number(i.productId),
        slug: String(i.slug ?? ''),
        name: String(i.name ?? ''),
        brand: String(i.brand ?? ''),
        image: String(i.image ?? '/images/cat-paletas.jpg'),
        price: Number(i.price ?? 0),
        effectivePrice: Number(i.effectivePrice ?? 0),
        variantLabel: String(i.variantLabel ?? ''),
        quantity: Number(i.quantity ?? 1),
        looseQuantity: Number(i.looseQuantity ?? 0),
        packUnits: Number(i.packUnits ?? 1),
        allowLooseUnits: Boolean(i.allowLooseUnits),
        looseUnitPrice: Number(i.looseUnitPrice ?? 0),
        looseBasePrice: Number(i.looseBasePrice ?? i.looseUnitPrice ?? 0),
        maxStock: Number(i.maxStock ?? 99),
      }));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: 'success' | 'error' | 'info', text: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, text }]);
      setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: User | null }>('/api/auth/me');
      setUser(data.user);
      if (data.user?.role !== 'admin') {
        setAdminEditMode(false);
        setPreviewAsVisitor(false);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await apiFetch<StoreBootstrap>('/api/store/bootstrap');
      setBootstrap(data);
    } catch {
      // ignore
    } finally {
      setBootstrapLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    refreshBootstrap();
  }, [refreshUser, refreshBootstrap]);

  // Sync saved cart prices whenever logged-in user or their pricing tier changes
  useEffect(() => {
    if (cart.length === 0) return;
    const productIds = Array.from(new Set(cart.map((i) => i.productId)));
    apiFetch<{
      items: {
        productId: number;
        price: number;
        effectivePrice: number;
        packUnits: number;
        allowLooseUnits: boolean;
        looseUnitPrice: number;
        looseBasePrice: number;
        stock: number;
        variants: { label: string; stock: number; basePrice?: number; effectivePrice?: number }[];
      }[];
    }>('/api/store/cart-sync', {
      method: 'POST',
      body: JSON.stringify({ productIds }),
    })
      .then((res) => {
        const byId = new Map(res.items.map((x) => [x.productId, x]));
        setCart((prev) =>
          prev.map((item) => {
            const fresh = byId.get(item.productId);
            if (!fresh) return item;
            const vObj = fresh.variants.find((v) => v.label === item.variantLabel);
            const maxStock = vObj ? Math.min(fresh.stock, vObj.stock) : fresh.stock;
            return {
              ...item,
              price: vObj?.basePrice ?? fresh.price,
              effectivePrice: vObj?.effectivePrice ?? fresh.effectivePrice,
              packUnits: fresh.packUnits,
              allowLooseUnits: fresh.allowLooseUnits,
              looseUnitPrice: fresh.looseUnitPrice,
              looseBasePrice: fresh.looseBasePrice,
              maxStock,
            };
          })
        );
      })
      .catch(() => {
        // ignore network hiccup on sync
      });
  }, [user?.id, user?.priceAdjustmentPercent]);

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setAdminEditMode(false);
    setPreviewAsVisitor(false);
    notify('info', 'Sesión cerrada correctamente.');
  }, [notify]);

  const addToCart = useCallback(
    (product: Product, quantity = 1, variantLabel = ''): boolean => {
      const chosenVariant =
        variantLabel || (product.variants.length > 0 ? product.variants[0].label : '');
      const variantObj = product.variants.find((v) => v.label === chosenVariant);
      const maxStock = variantObj ? Math.min(product.stock, variantObj.stock) : product.stock;
      const unitBasePrice = variantObj?.basePrice ?? product.price;
      const unitEffectivePrice = variantObj?.effectivePrice ?? product.effectivePrice;

      if (maxStock <= 0) {
        notify('error', `Sin stock disponible para "${product.name}".`);
        return false;
      }

      let addedOk = true;
      setCart((prev) => {
        const idx = prev.findIndex(
          (item) => item.productId === product.id && item.variantLabel === chosenVariant
        );
        if (idx >= 0) {
          const nextQty = prev[idx].quantity + quantity;
          if (nextQty > maxStock) {
            addedOk = false;
            return prev;
          }
          const copy = [...prev];
          copy[idx] = {
            ...copy[idx],
            quantity: nextQty,
            price: unitBasePrice,
            effectivePrice: unitEffectivePrice,
            packUnits: product.packUnits,
            allowLooseUnits: product.allowLooseUnits,
            looseUnitPrice: product.looseUnitPrice,
            looseBasePrice: product.looseBasePrice,
            maxStock,
          };
          return copy;
        }
        if (quantity > maxStock) {
          addedOk = false;
          return prev;
        }
        return [
          ...prev,
          {
            productId: product.id,
            slug: product.slug,
            name: product.name,
            brand: product.brand,
            image: product.images[0] || '/images/cat-paletas.jpg',
            price: unitBasePrice,
            effectivePrice: unitEffectivePrice,
            variantLabel: chosenVariant,
            quantity,
            looseQuantity: 0,
            packUnits: product.packUnits,
            allowLooseUnits: product.allowLooseUnits,
            looseUnitPrice: product.looseUnitPrice,
            looseBasePrice: product.looseBasePrice,
            maxStock,
          },
        ];
      });

      if (!addedOk) {
        notify('error', `Stock insuficiente. Máximo disponible: ${maxStock} unidad(es).`);
        return false;
      }
      notify('success', `"${product.name}" agregado al carrito.`);
      return true;
    },
    [notify]
  );

  const updateCartQuantity = useCallback(
    (productId: number, variantLabel: string, quantity: number) => {
      const nextQty = Math.max(0, quantity);
      setCart((prev) =>
        prev
          .map((item) => {
            if (item.productId === productId && item.variantLabel === variantLabel) {
              if (nextQty > item.maxStock) {
                notify('error', `Stock máximo disponible: ${item.maxStock}.`);
                return item;
              }
              return { ...item, quantity: nextQty };
            }
            return item;
          })
          .filter((item) => item.quantity + item.looseQuantity > 0)
      );
    },
    [notify]
  );

  const updateCartLooseQuantity = useCallback(
    (productId: number, variantLabel: string, looseQuantity: number) => {
      const nextLoose = Math.max(0, looseQuantity);
      setCart((prev) =>
        prev
          .map((item) => {
            if (item.productId === productId && item.variantLabel === variantLabel) {
              return { ...item, looseQuantity: nextLoose };
            }
            return item;
          })
          .filter((item) => item.quantity + item.looseQuantity > 0)
      );
    },
    []
  );

  const removeFromCart = useCallback((productId: number, variantLabel: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantLabel === variantLabel))
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setActiveDraftId(null);
  }, []);

  const loadDraftIntoCart = useCallback(
    (order: Order) => {
      const nextCart: CartItem[] = order.items.map((i) => ({
        productId: i.productId,
        slug: i.productSlug || String(i.productId),
        name: i.productName,
        brand: i.productBrand,
        image: i.productImage || '/images/cat-paletas.jpg',
        price: i.currentPrice ?? i.unitPrice,
        effectivePrice: i.currentEffectivePrice ?? i.promoUnitPrice ?? i.unitPrice,
        variantLabel: i.variantLabel,
        quantity: i.quantity,
        looseQuantity: i.looseQuantity ?? 0,
        packUnits: i.packUnits ?? 1,
        allowLooseUnits: Boolean(i.allowLooseUnits),
        looseUnitPrice: i.currentLooseUnitPrice ?? i.looseUnitPrice ?? 0,
        looseBasePrice: i.currentLooseBasePrice ?? i.looseUnitPrice ?? 0,
        maxStock: i.maxStock ?? 99,
      }));
      setCart(nextCart);
      setActiveDraftId(order.id);
      notify('info', `Pedido guardado #${order.orderNumber} cargado para editar o confirmar.`);
    },
    [notify]
  );

  const cartCount = useMemo(
    () => cart.reduce((acc, i) => acc + i.quantity + (i.looseQuantity || 0), 0),
    [cart]
  );
  const cartSubtotal = useMemo(
    () =>
      cart.reduce(
        (acc, i) =>
          acc + i.price * i.quantity + (i.looseBasePrice || i.looseUnitPrice) * (i.looseQuantity || 0),
        0
      ),
    [cart]
  );
  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (acc, i) =>
          acc + i.effectivePrice * i.quantity + i.looseUnitPrice * (i.looseQuantity || 0),
        0
      ),
    [cart]
  );
  const cartDiscountTotal = cartSubtotal - cartTotal;

  const isAdminOverlayVisible = user?.role === 'admin' && adminEditMode && !previewAsVisitor;

  return (
    <StoreContext.Provider
      value={{
        user,
        authLoading,
        bootstrap,
        bootstrapLoading,
        cart,
        cartCount,
        cartSubtotal,
        cartDiscountTotal,
        cartTotal,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        updateCartQuantity,
        updateCartLooseQuantity,
        removeFromCart,
        clearCart,
        activeDraftId,
        setActiveDraftId,
        loadDraftIntoCart,
        refreshUser,
        refreshBootstrap,
        logout,
        adminEditMode,
        setAdminEditMode,
        previewAsVisitor,
        setPreviewAsVisitor,
        isAdminOverlayVisible,
        notify,
        toasts,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore debe usarse dentro de StoreProvider');
  return ctx;
}
