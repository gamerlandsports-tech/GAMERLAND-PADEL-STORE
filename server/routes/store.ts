import { Router } from 'express';
import { z } from 'zod';
import { dbAll, dbGet, withDbTransaction } from '../db.js';
import { getUserPriceAdjustment, requireAuth } from '../auth.js';
import {
  computeProductDTO,
  getActivePromotions,
  type ProductDTO,
  type ProductVariant,
} from '../utils/pricing.js';

export const storeRouter = Router();

const BASE_PRODUCT_SELECT = `
  SELECT p.*, c.slug as category_slug, c.name as category_name,
         s.slug as subcategory_slug, s.name as subcategory_name
  FROM products p
  JOIN categories c ON p.category_id = c.id
  LEFT JOIN subcategories s ON p.subcategory_id = s.id
`;

storeRouter.get('/bootstrap', async (_req, res) => {
  const settingsRows = await dbAll<{ key: string; value: string }>(
    "SELECT key, value FROM store_settings WHERE key != 'jwt_secret'"
  );
  const settings: Record<string, string> = {};
  for (const r of settingsRows) settings[String(r.key)] = String(r.value);

  const bannersRaw = await dbAll('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
  const banners = bannersRaw.map((b) => ({
    id: Number(b.id),
    title: String(b.title),
    subtitle: String(b.subtitle),
    badgeText: String(b.badge_text ?? ''),
    buttonText: String(b.button_text),
    targetUrl: String(b.target_url),
    imageUrl: String(b.image_url),
    sortOrder: Number(b.sort_order),
    isActive: Boolean(b.is_active),
  }));

  const sectionsRaw = await dbAll('SELECT * FROM home_sections ORDER BY sort_order ASC, id ASC');
  const homeSections = sectionsRaw.map((s) => ({
    id: Number(s.id),
    sectionKey: String(s.section_key),
    title: String(s.title),
    subtitle: String(s.subtitle),
    sortOrder: Number(s.sort_order),
    isActive: Boolean(s.is_active),
    maxItems: Number(s.max_items),
  }));

  const categoriesRaw = await dbAll(
    'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
  );
  const subsRaw = await dbAll(
    'SELECT * FROM subcategories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
  );
  const countsRaw = await dbAll<{ category_id: number; count: number }>(
    'SELECT category_id, COUNT(*) as count FROM products WHERE is_active = 1 GROUP BY category_id'
  );
  const countMap = new Map(countsRaw.map((r) => [Number(r.category_id), Number(r.count)]));

  const categories = categoriesRaw.map((c) => {
    const id = Number(c.id);
    return {
      id,
      slug: String(c.slug),
      name: String(c.name),
      description: String(c.description),
      imageUrl: String(c.image_url),
      sortOrder: Number(c.sort_order),
      isFeatured: Boolean(c.is_featured),
      isActive: Boolean(c.is_active),
      productCount: countMap.get(id) ?? 0,
      subcategories: subsRaw
        .filter((s) => Number(s.category_id) === id)
        .map((s) => ({
          id: Number(s.id),
          categoryId: id,
          slug: String(s.slug),
          name: String(s.name),
          sortOrder: Number(s.sort_order),
        })),
    };
  });

  const activePromos = (await getActivePromotions()).map((p) => ({
    id: Number(p.id),
    name: String(p.name),
    description: String(p.description ?? ''),
    discountType: p.discount_type,
    discountValue: Number(p.discount_value),
    scopeType: p.scope_type,
    targetCategoryId: p.target_category_id != null ? Number(p.target_category_id) : null,
    showOnHome: Boolean(p.show_on_home),
    endsAt: String(p.ends_at),
  }));

  res.json({ settings, banners, homeSections, categories, activePromotions: activePromos });
});

storeRouter.get('/home', async (req, res) => {
  const [activePromos, userAdj, rows] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbAll(`${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1 ORDER BY p.id DESC`),
  ]);

  const allProducts = rows.map((r) => computeProductDTO(r, activePromos, userAdj));

  const featured = allProducts.filter((p) => p.isFeatured);
  const offers = allProducts.filter((p) => p.hasOffer);
  const bestSellers = [...allProducts]
    .filter((p) => p.isBestSeller || p.salesCount > 0)
    .sort((a, b) => Number(b.isBestSeller) - Number(a.isBestSeller) || b.salesCount - a.salesCount);
  const newArrivals = allProducts.filter((p) => p.isNewArrival);
  const recommended = allProducts.filter((p) => p.isRecommended);

  res.json({
    featured,
    offers,
    best_sellers: bestSellers,
    new_arrivals: newArrivals,
    recommended,
  });
});

storeRouter.get('/products', async (req, res) => {
  const categorySlug = String(req.query.category ?? '').trim();
  const subcategorySlug = String(req.query.subcategory ?? '').trim();
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const brand = String(req.query.brand ?? '').trim();
  const specFilter = String(req.query.spec ?? '').trim();
  const onSale = req.query.onSale === 'true';
  const inStock = req.query.inStock === 'true';
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
  const sort = String(req.query.sort ?? 'featured');

  const [activePromos, userAdj] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
  ]);

  let query = `${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND c.is_active = 1`;
  const params: (string | number)[] = [];

  if (categorySlug) {
    query += ' AND c.slug = ?';
    params.push(categorySlug);
  }
  if (subcategorySlug) {
    query += ' AND s.slug = ?';
    params.push(subcategorySlug);
  }

  const rows = await dbAll(query, params);
  let products = rows.map((r) => computeProductDTO(r, activePromos, userAdj));

  const availableBrands = Array.from(new Set(products.map((p) => p.brand))).sort();
  const specFacets: Record<string, string[]> = {};
  for (const p of products) {
    for (const [k, v] of Object.entries(p.specs)) {
      if (!specFacets[k]) specFacets[k] = [];
      if (!specFacets[k].includes(v)) specFacets[k].push(v);
    }
  }

  if (q) {
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.subcategoryName ?? '').toLowerCase().includes(q) ||
        p.shortDescription.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q)
    );
  }

  if (brand) {
    products = products.filter((p) => p.brand.toLowerCase() === brand.toLowerCase());
  }

  if (specFilter && specFilter.includes(':')) {
    const [k, v] = specFilter.split(':', 2);
    products = products.filter((p) => p.specs[k] === v);
  }

  if (onSale) {
    products = products.filter((p) => p.hasOffer);
  }
  if (inStock) {
    products = products.filter((p) => p.stock > 0);
  }
  if (minPrice !== null && !Number.isNaN(minPrice)) {
    products = products.filter((p) => p.effectivePrice >= minPrice);
  }
  if (maxPrice !== null && !Number.isNaN(maxPrice)) {
    products = products.filter((p) => p.effectivePrice <= maxPrice);
  }

  switch (sort) {
    case 'price_asc':
      products.sort((a, b) => a.effectivePrice - b.effectivePrice);
      break;
    case 'price_desc':
      products.sort((a, b) => b.effectivePrice - a.effectivePrice);
      break;
    case 'bestsellers':
      products.sort((a, b) => b.salesCount - a.salesCount);
      break;
    case 'newest':
      products.sort((a, b) => b.id - a.id);
      break;
    default:
      products.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.id - a.id);
      break;
  }

  res.json({
    products,
    facets: {
      brands: availableBrands,
      specs: specFacets,
    },
  });
});

storeRouter.get('/products/:slug', async (req, res) => {
  const [activePromos, userAdj, row] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbGet(`${BASE_PRODUCT_SELECT} WHERE p.slug = ? AND p.is_active = 1`, [req.params.slug]),
  ]);

  if (!row) {
    res.status(404).json({ error: 'Producto no encontrado.' });
    return;
  }

  const product = computeProductDTO(row, activePromos, userAdj);

  const relatedRows = await dbAll(
    `${BASE_PRODUCT_SELECT} WHERE p.category_id = ? AND p.id != ? AND p.is_active = 1 ORDER BY p.is_featured DESC, p.sales_count DESC LIMIT 4`,
    [product.categoryId, product.id]
  );

  const related: ProductDTO[] = relatedRows.map((r) => computeProductDTO(r, activePromos, userAdj));
  res.json({ product, related });
});

storeRouter.get('/search-suggestions', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  if (!q || q.length < 2) {
    res.json({ products: [], categories: [] });
    return;
  }
  const [activePromos, userAdj, rows, categories] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
    dbAll(
      `${BASE_PRODUCT_SELECT} WHERE p.is_active = 1 AND (LOWER(p.name) LIKE ? OR LOWER(p.brand) LIKE ? OR LOWER(c.name) LIKE ?) LIMIT 6`,
      [`%${q}%`, `%${q}%`, `%${q}%`]
    ),
    dbAll<{ id: number; slug: string; name: string; image_url: string }>(
      'SELECT id, slug, name, image_url FROM categories WHERE is_active = 1 AND LOWER(name) LIKE ? LIMIT 4',
      [`%${q}%`]
    ),
  ]);

  res.json({
    products: rows.map((r) => computeProductDTO(r, activePromos, userAdj)),
    categories: categories.map((c) => ({
      id: Number(c.id),
      slug: String(c.slug),
      name: String(c.name),
      imageUrl: String(c.image_url),
    })),
  });
});

storeRouter.post('/cart-sync', async (req, res) => {
  const ids = Array.isArray(req.body?.productIds)
    ? (req.body.productIds as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];
  if (ids.length === 0) {
    res.json({ items: [] });
    return;
  }
  const [activePromos, userAdj] = await Promise.all([
    getActivePromotions(),
    getUserPriceAdjustment(req),
  ]);
  const placeholders = ids.map(() => '?').join(',');
  const rows = await dbAll(
    `${BASE_PRODUCT_SELECT} WHERE p.id IN (${placeholders}) AND p.is_active = 1`,
    ids
  );

  res.json({
    items: rows.map((r) => {
      const dto = computeProductDTO(r, activePromos, userAdj);
      return {
        productId: dto.id,
        price: dto.price,
        effectivePrice: dto.effectivePrice,
        stock: dto.stock,
        variants: dto.variants,
      };
    }),
  });
});

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantLabel: z.string().optional().default(''),
        quantity: z.number().int().positive().max(99),
      })
    )
    .min(1, 'El carrito está vacío'),
  notes: z.string().trim().max(500).optional().default(''),
  shippingAddress: z.object({
    firstName: z.string().trim().min(2),
    lastName: z.string().trim().min(2),
    phone: z.string().trim().min(6),
    province: z.string().trim().min(2),
    city: z.string().trim().min(2),
    postalCode: z.string().trim().min(3),
    street: z.string().trim().min(2),
    streetNumber: z.string().trim().min(1),
    floorApt: z.string().optional().default(''),
    addressNotes: z.string().optional().default(''),
  }),
});

storeRouter.post('/orders', requireAuth, async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos de pedido inválidos.' });
    return;
  }

  const userRow = await dbGet<{ club_name: string; price_adjustment_percent: number }>(
    'SELECT club_name, price_adjustment_percent FROM users WHERE id = ?',
    [req.user!.userId]
  );
  const userAdj = Number(userRow?.price_adjustment_percent ?? 0);
  const activePromos = await getActivePromotions();

  try {
    const created = await withDbTransaction(async (tx) => {
      let subtotal = 0;
      let discountTotal = 0;
      const preparedItems: {
        productId: number;
        productName: string;
        productBrand: string;
        variantLabel: string;
        quantity: number;
        unitPrice: number;
        promoUnitPrice: number | null;
        lineTotal: number;
        variants: ProductVariant[];
        currentStock: number;
      }[] = [];

      for (const reqItem of parsed.data.items) {
        const pRow = await tx.get(`${BASE_PRODUCT_SELECT} WHERE p.id = ? AND p.is_active = 1`, [
          reqItem.productId,
        ]);

        if (!pRow) {
          throw new Error(`El producto #${reqItem.productId} ya no está disponible.`);
        }

        const dto = computeProductDTO(pRow, activePromos, userAdj);
        if (dto.stock < reqItem.quantity) {
          throw new Error(
            `Stock insuficiente para "${dto.name}". Disponible: ${dto.stock} unidad(es).`
          );
        }

        const updatedVariants = dto.variants.map((v) => ({ ...v }));
        if (reqItem.variantLabel && updatedVariants.length > 0) {
          const vIdx = updatedVariants.findIndex((v) => v.label === reqItem.variantLabel);
          if (vIdx === -1) {
            throw new Error(`La variante "${reqItem.variantLabel}" no existe para "${dto.name}".`);
          }
          if (updatedVariants[vIdx].stock < reqItem.quantity) {
            throw new Error(
              `Stock insuficiente para "${dto.name}" (${reqItem.variantLabel}). Disponible: ${updatedVariants[vIdx].stock}.`
            );
          }
          updatedVariants[vIdx].stock -= reqItem.quantity;
        }

        const unitPrice = dto.price;
        const effectiveUnit = dto.effectivePrice;
        const lineTotal = effectiveUnit * reqItem.quantity;
        subtotal += unitPrice * reqItem.quantity;
        discountTotal += (unitPrice - effectiveUnit) * reqItem.quantity;

        preparedItems.push({
          productId: dto.id,
          productName: dto.name,
          productBrand: dto.brand,
          variantLabel: reqItem.variantLabel,
          quantity: reqItem.quantity,
          unitPrice,
          promoUnitPrice: effectiveUnit < unitPrice ? effectiveUnit : null,
          lineTotal,
          variants: updatedVariants,
          currentStock: dto.stock,
        });
      }

      const total = subtotal - discountTotal;
      const year = new Date().getFullYear();
      const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
      const orderNumber = `GL-${year}-${randSuffix}-${Date.now().toString().slice(-3)}`;

      const orderRes = await tx.run(
        `INSERT INTO orders (
          order_number, user_id, status, payment_status, payment_method,
          subtotal, discount_total, shipping_total, total, shipping_address_json, notes, club_name
        ) VALUES (?, ?, 'pendiente', 'pendiente_acuerdo', 'acordar_con_tienda', ?, ?, 0, ?, ?, ?, ?)`,
        [
          orderNumber,
          req.user!.userId,
          subtotal,
          discountTotal,
          total,
          JSON.stringify(parsed.data.shippingAddress),
          parsed.data.notes,
          userRow?.club_name ?? '',
        ]
      );

      const orderId = orderRes.lastInsertRowid;
      for (const item of preparedItems) {
        await tx.run(
          `INSERT INTO order_items (
            order_id, product_id, product_name, product_brand, variant_label,
            quantity, unit_price, promo_unit_price, line_total
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.productName,
            item.productBrand,
            item.variantLabel,
            item.quantity,
            item.unitPrice,
            item.promoUnitPrice,
            item.lineTotal,
          ]
        );
        await tx.run(
          `UPDATE products
           SET stock = ?, variants_json = ?, sales_count = sales_count + ?
           WHERE id = ?`,
          [
            item.currentStock - item.quantity,
            JSON.stringify(item.variants),
            item.quantity,
            item.productId,
          ]
        );
      }

      return {
        id: orderId,
        orderNumber,
        status: 'pendiente',
        subtotal,
        discountTotal,
        total,
        items: preparedItems,
      };
    });

    res.status(201).json({
      order: created,
      message: `Pedido ${created.orderNumber} registrado con éxito.`,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo procesar el pedido.' });
  }
});

storeRouter.get('/orders/mine', requireAuth, async (req, res) => {
  const orders = await dbAll('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC', [
    req.user!.userId,
  ]);

  const mapped = await Promise.all(
    orders.map(async (o) => {
      const items = await dbAll('SELECT * FROM order_items WHERE order_id = ?', [Number(o.id)]);
      return {
        id: Number(o.id),
        orderNumber: String(o.order_number),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        paymentMethod: String(o.payment_method),
        subtotal: Number(o.subtotal),
        discountTotal: Number(o.discount_total),
        shippingTotal: Number(o.shipping_total),
        total: Number(o.total),
        shippingAddress: JSON.parse(String(o.shipping_address_json || '{}')),
        notes: String(o.notes ?? ''),
        createdAt: String(o.created_at),
        items: items.map((i) => ({
          id: Number(i.id),
          productId: Number(i.product_id),
          productName: String(i.product_name),
          productBrand: String(i.product_brand),
          variantLabel: String(i.variant_label ?? ''),
          quantity: Number(i.quantity),
          unitPrice: Number(i.unit_price),
          promoUnitPrice: i.promo_unit_price != null ? Number(i.promo_unit_price) : null,
          lineTotal: Number(i.line_total),
        })),
      };
    })
  );

  res.json({ orders: mapped });
});
