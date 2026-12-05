import { dbAll } from '../db.js';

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

export interface PromotionRow {
  id: number;
  name: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  scope_type: 'product' | 'category';
  target_product_ids_json: string;
  target_category_id: number | null;
  starts_at: string;
  ends_at: string;
  show_on_home: number;
  is_active: number;
}

export interface ProductDTO {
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

export async function getActivePromotions(): Promise<PromotionRow[]> {
  const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
  return dbAll<PromotionRow>(
    `SELECT * FROM promotions
     WHERE is_active = 1
       AND replace(substr(starts_at, 1, 19), 'T', ' ') <= ?
       AND replace(substr(ends_at, 1, 19), 'T', ' ') >= ?`,
    [nowIso, nowIso]
  );
}

function applyDiscountsAndUserTier(
  rawBasePrice: number,
  directPromo: number | null,
  activePromos: PromotionRow[],
  productId: number,
  categoryId: number,
  userAdjustmentPercent: number,
  allowFixedAndDirectPromo: boolean
) {
  let catalogBestPrice =
    allowFixedAndDirectPromo && directPromo !== null && directPromo < rawBasePrice
      ? directPromo
      : rawBasePrice;
  let activePromotionName: string | null = null;

  for (const promo of activePromos) {
    let applies = false;
    if (promo.scope_type === 'category' && promo.target_category_id === categoryId) {
      applies = true;
    } else if (promo.scope_type === 'product') {
      try {
        const ids = JSON.parse(promo.target_product_ids_json) as number[];
        if (ids.includes(productId)) applies = true;
      } catch {
        applies = false;
      }
    }
    if (!applies) continue;
    if (!allowFixedAndDirectPromo && promo.discount_type === 'fixed') continue;

    const discounted =
      promo.discount_type === 'percent'
        ? Math.max(0, Math.round(rawBasePrice * (1 - promo.discount_value / 100)))
        : Math.max(0, rawBasePrice - promo.discount_value);

    if (discounted < catalogBestPrice) {
      catalogBestPrice = discounted;
      activePromotionName = promo.name;
    }
  }

  let basePrice = rawBasePrice;
  let bestPrice = catalogBestPrice;

  if (userAdjustmentPercent > 0) {
    const factor = 1 + userAdjustmentPercent / 100;
    basePrice = Math.round(rawBasePrice * factor);
    bestPrice = Math.round(catalogBestPrice * factor);
  } else if (userAdjustmentPercent < 0) {
    const factor = 1 + userAdjustmentPercent / 100;
    bestPrice = Math.max(0, Math.round(catalogBestPrice * factor));
  }

  const hasOffer = bestPrice < basePrice;
  const discountPercent = hasOffer ? Math.round(((basePrice - bestPrice) / basePrice) * 100) : 0;

  return { basePrice, bestPrice, hasOffer, discountPercent, activePromotionName };
}

export function computeProductDTO(
  row: Record<string, unknown>,
  activePromos: PromotionRow[],
  userAdjustmentPercent = 0
): ProductDTO {
  const rawBasePrice = Number(row.price);
  const directPromo = row.promo_price != null ? Number(row.promo_price) : null;
  const productId = Number(row.id);
  const categoryId = Number(row.category_id);

  const mainPricing = applyDiscountsAndUserTier(
    rawBasePrice,
    directPromo,
    activePromos,
    productId,
    categoryId,
    userAdjustmentPercent,
    true
  );

  let images: string[] = [];
  let specs: Record<string, string> = {};
  let rawVariants: ProductVariant[] = [];
  try {
    images = JSON.parse(String(row.images_json || '[]'));
  } catch {
    images = [];
  }
  try {
    specs = JSON.parse(String(row.specs_json || '{}'));
  } catch {
    specs = {};
  }
  try {
    rawVariants = JSON.parse(String(row.variants_json || '[]'));
  } catch {
    rawVariants = [];
  }

  const variants: ProductVariant[] = rawVariants.map((v) => {
    if (v.price != null && Number(v.price) >= 0) {
      const vp = applyDiscountsAndUserTier(
        Number(v.price),
        null,
        activePromos,
        productId,
        categoryId,
        userAdjustmentPercent,
        false
      );
      return {
        ...v,
        price: Number(v.price),
        basePrice: vp.basePrice,
        effectivePrice: vp.bestPrice,
        hasOffer: vp.hasOffer,
        discountPercent: vp.discountPercent,
      };
    }
    return {
      ...v,
      price: null,
      basePrice: mainPricing.basePrice,
      effectivePrice: mainPricing.bestPrice,
      hasOffer: mainPricing.hasOffer,
      discountPercent: mainPricing.discountPercent,
    };
  });

  return {
    id: productId,
    slug: String(row.slug),
    sku: String(row.sku ?? ''),
    name: String(row.name),
    brand: String(row.brand),
    categoryId,
    categorySlug: String(row.category_slug ?? ''),
    categoryName: String(row.category_name ?? ''),
    subcategoryId: row.subcategory_id != null ? Number(row.subcategory_id) : null,
    subcategorySlug: row.subcategory_slug ? String(row.subcategory_slug) : null,
    subcategoryName: row.subcategory_name ? String(row.subcategory_name) : null,
    shortDescription: String(row.short_description),
    description: String(row.description),
    price: mainPricing.basePrice,
    promoPrice: directPromo,
    effectivePrice: mainPricing.bestPrice,
    hasOffer: mainPricing.hasOffer,
    discountPercent: mainPricing.discountPercent,
    activePromotionName: mainPricing.activePromotionName,
    stock: Number(row.stock),
    images,
    specs,
    variants,
    isFeatured: Boolean(row.is_featured),
    isBestSeller: Boolean(row.is_best_seller),
    isNewArrival: Boolean(row.is_new_arrival),
    isRecommended: Boolean(row.is_recommended),
    isActive: Boolean(row.is_active),
    isSample: Boolean(row.is_sample),
    packUnits: Math.max(1, Number(row.pack_units ?? 1)),
    allowLooseUnits: Boolean(row.allow_loose_units),
    looseUnitPrice: Math.round(
      (mainPricing.bestPrice / Math.max(1, Number(row.pack_units ?? 1))) * 1.15
    ),
    looseBasePrice: Math.round(
      (mainPricing.basePrice / Math.max(1, Number(row.pack_units ?? 1))) * 1.15
    ),
    salesCount: Number(row.sales_count ?? 0),
    createdAt: String(row.created_at),
  };
}
