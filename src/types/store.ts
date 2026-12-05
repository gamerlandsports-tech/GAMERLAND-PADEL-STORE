export interface User {
  id: number;
  role: 'customer' | 'admin';
  email: string;
  emailVerified: boolean;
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
  priceAdjustmentPercent?: number;
  pricingLabel?: string;
  createdAt: string;
}

export interface Subcategory {
  id: number;
  categoryId: number;
  slug: string;
  name: string;
  sortOrder: number;
  isActive?: boolean;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  productCount?: number;
  subcategories: Subcategory[];
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  targetUrl: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface HomeSection {
  id: number;
  sectionKey: 'hero' | 'categories' | 'featured' | 'offers' | 'best_sellers' | 'new_arrivals' | 'recommended';
  title: string;
  subtitle: string;
  sortOrder: number;
  isActive: boolean;
  maxItems: number;
}

export interface ProductVariant {
  id: string;
  label: string;
  type: string;
  stock: number;
  price?: number | null;
  basePrice?: number;
  effectivePrice?: number;
  hasOffer?: boolean;
  discountPercent?: number;
}

export interface Product {
  id: number;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  subcategoryId: number | null;
  subcategorySlug: string | null;
  subcategoryName: string | null;
  shortDescription: string;
  description: string;
  price: number;
  promoPrice: number | null;
  effectivePrice: number;
  hasOffer: boolean;
  discountPercent: number;
  activePromotionName: string | null;
  stock: number;
  images: string[];
  specs: Record<string, string>;
  variants: ProductVariant[];
  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isRecommended: boolean;
  isActive: boolean;
  isSample: boolean;
  packUnits: number;
  allowLooseUnits: boolean;
  looseUnitPrice: number;
  looseBasePrice: number;
  salesCount: number;
  createdAt: string;
}

export interface Promotion {
  id: number;
  name: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  scopeType: 'product' | 'category';
  targetProductIds?: number[];
  targetCategoryId: number | null;
  startsAt?: string;
  endsAt: string;
  showOnHome: boolean;
  isActive: boolean;
}

export interface CartItem {
  productId: number;
  slug: string;
  name: string;
  brand: string;
  image: string;
  price: number;
  effectivePrice: number;
  variantLabel: string;
  quantity: number;
  looseQuantity: number;
  packUnits: number;
  allowLooseUnits: boolean;
  looseUnitPrice: number;
  looseBasePrice: number;
  maxStock: number;
}

export interface OrderItem {
  id: number;
  productId: number;
  productSlug?: string;
  productImage?: string;
  productName: string;
  productBrand: string;
  variantLabel: string;
  quantity: number;
  looseQuantity?: number;
  unitPrice: number;
  promoUnitPrice: number | null;
  looseUnitPrice?: number | null;
  lineTotal: number;
  currentPrice?: number;
  currentEffectivePrice?: number;
  packUnits?: number;
  allowLooseUnits?: boolean;
  currentLooseUnitPrice?: number;
  currentLooseBasePrice?: number;
  maxStock?: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: number;
  discountTotal: number;
  total: number;
  shippingAddress: Record<string, string>;
  notes: string;
  clubName?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  createdAt: string;
  items: OrderItem[];
}

export interface StoreBootstrap {
  settings: Record<string, string>;
  banners: Banner[];
  homeSections: HomeSection[];
  categories: Category[];
  activePromotions: Promotion[];
}
