import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { z } from 'zod';
import { dbAll, dbGet, dbRun, seedSampleCatalog, setSetting } from '../db.js';
import { requireAdmin } from '../auth.js';
import { computeProductDTO, getActivePromotions } from '../utils/pricing.js';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Solo se permiten archivos de imagen.'));
  },
});

function slugify(input: string): string {
  return (
    input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `item-${Date.now()}`
  );
}

// Image Upload (Vercel Blob in cloud, local disk in dev/self-hosted)
adminRouter.post('/upload', upload.single('image'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No se recibió ninguna imagen.' });
    return;
  }

  const ext = path.extname(req.file.originalname).toLowerCase() || '.jpg';
  const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.svg'];
  const safeExt = allowed.includes(ext) ? ext : '.jpg';
  const filename = `padel-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (blobToken) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`uploads/${filename}`, req.file.buffer, {
      access: 'public',
      contentType: req.file.mimetype,
      token: blobToken,
    });
    res.json({ url: blob.url });
    return;
  }

  if (process.env.VERCEL) {
    res.status(500).json({
      error:
        'Falta configurar BLOB_READ_WRITE_TOKEN en Vercel (Storage -> Blob) para guardar imágenes en la nube.',
    });
    return;
  }

  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.join(uploadsDir, filename), req.file.buffer);
  res.json({ url: `/uploads/${filename}` });
});

// Dashboard stats
adminRouter.get('/stats', async (_req, res) => {
  const [
    totalCustomersRow,
    totalProductsRow,
    activeProductsRow,
    sampleProductsRow,
    ordersAgg,
    pendingOrdersRow,
    topProducts,
    lowStock,
    clubs,
  ] = await Promise.all([
    dbGet<{ c: number }>("SELECT COUNT(*) as c FROM users WHERE role = 'customer'"),
    dbGet<{ c: number }>('SELECT COUNT(*) as c FROM products'),
    dbGet<{ c: number }>('SELECT COUNT(*) as c FROM products WHERE is_active = 1'),
    dbGet<{ c: number }>('SELECT COUNT(*) as c FROM products WHERE is_sample = 1'),
    dbGet<{ count: number; revenue: number }>(
      "SELECT COUNT(*) as count, COALESCE(SUM(total), 0) as revenue FROM orders WHERE status != 'borrador'"
    ),
    dbGet<{ c: number }>("SELECT COUNT(*) as c FROM orders WHERE status = 'pendiente'"),
    dbAll(
      'SELECT id, name, brand, sales_count, stock, price FROM products ORDER BY sales_count DESC, id ASC LIMIT 5'
    ),
    dbAll(
      'SELECT id, name, brand, stock FROM products WHERE stock <= 5 AND is_active = 1 ORDER BY stock ASC LIMIT 8'
    ),
    dbAll(
      "SELECT club_name, COUNT(*) as members FROM users WHERE club_name != '' AND role = 'customer' GROUP BY club_name ORDER BY members DESC LIMIT 10"
    ),
  ]);

  res.json({
    totalCustomers: Number(totalCustomersRow?.c ?? 0),
    totalProducts: Number(totalProductsRow?.c ?? 0),
    activeProducts: Number(activeProductsRow?.c ?? 0),
    sampleProducts: Number(sampleProductsRow?.c ?? 0),
    totalOrders: Number(ordersAgg?.count ?? 0),
    totalRevenue: Number(ordersAgg?.revenue ?? 0),
    pendingOrders: Number(pendingOrdersRow?.c ?? 0),
    topProducts,
    lowStock,
    clubs,
  });
});

// Products CRUD
adminRouter.get('/products', async (_req, res) => {
  const [activePromos, rows] = await Promise.all([
    getActivePromotions(),
    dbAll(`
      SELECT p.*, c.slug as category_slug, c.name as category_name,
             s.slug as subcategory_slug, s.name as subcategory_name
      FROM products p
      JOIN categories c ON p.category_id = c.id
      LEFT JOIN subcategories s ON p.subcategory_id = s.id
      ORDER BY p.id DESC
    `),
  ]);

  res.json({ products: rows.map((r) => computeProductDTO(r, activePromos)) });
});

const productSchema = z.object({
  name: z.string().trim().min(2),
  sku: z.string().trim().optional().default(''),
  brand: z.string().trim().min(1),
  categoryId: z.number().int().positive(),
  subcategoryId: z.number().int().positive().nullable().optional(),
  shortDescription: z.string().trim().optional().default(''),
  description: z.string().trim().optional().default(''),
  price: z.number().nonnegative(),
  promoPrice: z.number().nonnegative().nullable().optional(),
  stock: z.number().int().nonnegative(),
  images: z.array(z.string()).default([]),
  specs: z.record(z.string()).default({}),
  variants: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        type: z.string(),
        stock: z.number().int().nonnegative(),
        price: z.number().nonnegative().nullable().optional(),
      })
    )
    .default([]),
  isFeatured: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isRecommended: z.boolean().default(false),
  isActive: z.boolean().default(true),
  packUnits: z.number().int().min(1).max(1000).default(1),
  allowLooseUnits: z.boolean().default(false),
});

adminRouter.post('/products', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos de producto inválidos.' });
    return;
  }
  const d = parsed.data;
  const baseSlug = slugify(d.name);
  const existsSlug = await dbGet('SELECT id FROM products WHERE slug = ?', [baseSlug]);
  const slug = existsSlug
    ? `${baseSlug}-${Date.now().toString().slice(-4)}-${Math.floor(10 + Math.random() * 89)}`
    : baseSlug;
  const sku =
    d.sku || `GL-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
  if (d.sku) {
    const existsSku = await dbGet('SELECT id FROM products WHERE sku = ?', [d.sku]);
    if (existsSku) {
      res.status(400).json({
        error: 'Ya existe otro producto con ese SKU. Ingresá uno diferente o dejalo vacío.',
      });
      return;
    }
  }

  const result = await dbRun(
    `INSERT INTO products (
      slug, sku, name, brand, category_id, subcategory_id, short_description, description,
      price, promo_price, stock, images_json, specs_json, variants_json,
      is_featured, is_best_seller, is_new_arrival, is_recommended, is_active, is_sample,
      pack_units, allow_loose_units
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      slug,
      sku,
      d.name,
      d.brand,
      d.categoryId,
      d.subcategoryId ?? null,
      d.shortDescription,
      d.description,
      d.price,
      d.promoPrice ?? null,
      d.stock,
      JSON.stringify(d.images),
      JSON.stringify(d.specs),
      JSON.stringify(d.variants),
      d.isFeatured ? 1 : 0,
      d.isBestSeller ? 1 : 0,
      d.isNewArrival ? 1 : 0,
      d.isRecommended ? 1 : 0,
      d.isActive ? 1 : 0,
      d.packUnits,
      d.allowLooseUnits ? 1 : 0,
    ]
  );

  res.status(201).json({ id: result.lastInsertRowid, slug });
});

adminRouter.put('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' });
    return;
  }
  const d = parsed.data;
  await dbRun(
    `UPDATE products SET
      sku = ?, name = ?, brand = ?, category_id = ?, subcategory_id = ?,
      short_description = ?, description = ?, price = ?, promo_price = ?, stock = ?,
      images_json = ?, specs_json = ?, variants_json = ?,
      is_featured = ?, is_best_seller = ?, is_new_arrival = ?, is_recommended = ?,
      is_active = ?, is_sample = 0, pack_units = ?, allow_loose_units = ?
    WHERE id = ?`,
    [
      d.sku || `GL-${id}`,
      d.name,
      d.brand,
      d.categoryId,
      d.subcategoryId ?? null,
      d.shortDescription,
      d.description,
      d.price,
      d.promoPrice ?? null,
      d.stock,
      JSON.stringify(d.images),
      JSON.stringify(d.specs),
      JSON.stringify(d.variants),
      d.isFeatured ? 1 : 0,
      d.isBestSeller ? 1 : 0,
      d.isNewArrival ? 1 : 0,
      d.isRecommended ? 1 : 0,
      d.isActive ? 1 : 0,
      d.packUnits,
      d.allowLooseUnits ? 1 : 0,
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const inOrders = await dbGet('SELECT 1 FROM order_items WHERE product_id = ?', [id]);
  if (inOrders) {
    await dbRun('UPDATE products SET is_active = 0 WHERE id = ?', [id]);
    res.json({ ok: true, archived: true });
    return;
  }
  await dbRun('DELETE FROM products WHERE id = ?', [id]);
  res.json({ ok: true });
});

adminRouter.post('/products/clear-sample', async (_req, res) => {
  await dbRun(
    'DELETE FROM products WHERE is_sample = 1 AND id NOT IN (SELECT DISTINCT product_id FROM order_items)'
  );
  await dbRun('UPDATE products SET is_active = 0 WHERE is_sample = 1');
  res.json({ ok: true, message: 'Catálogo de muestra limpiado.' });
});

adminRouter.post('/products/restore-sample', async (_req, res) => {
  const existing = Number((await dbGet<{ c: number }>('SELECT COUNT(*) as c FROM products'))?.c ?? 0);
  if (existing === 0) {
    await seedSampleCatalog();
  } else {
    await dbRun('UPDATE products SET is_active = 1 WHERE is_sample = 1');
  }
  res.json({ ok: true });
});

// Categories & Subcategories
adminRouter.get('/categories', async (_req, res) => {
  const [cats, subs] = await Promise.all([
    dbAll('SELECT * FROM categories ORDER BY sort_order ASC, id ASC'),
    dbAll('SELECT * FROM subcategories ORDER BY sort_order ASC, id ASC'),
  ]);

  res.json({
    categories: cats.map((c) => {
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
        subcategories: subs
          .filter((s) => Number(s.category_id) === id)
          .map((s) => ({
            id: Number(s.id),
            categoryId: id,
            slug: String(s.slug),
            name: String(s.name),
            sortOrder: Number(s.sort_order),
            isActive: Boolean(s.is_active),
          })),
      };
    }),
  });
});

adminRouter.post('/categories', async (req, res) => {
  const { name, description, imageUrl, sortOrder, isFeatured, isActive } = req.body;
  if (!name) {
    res.status(400).json({ error: 'El nombre de la categoría es obligatorio.' });
    return;
  }
  const slug = slugify(String(name));
  const result = await dbRun(
    'INSERT INTO categories (slug, name, description, image_url, sort_order, is_featured, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      slug,
      String(name).toUpperCase(),
      String(description ?? ''),
      String(imageUrl ?? '/images/cat-paletas.jpg'),
      Number(sortOrder ?? 99),
      isFeatured ? 1 : 0,
      isActive === false ? 0 : 1,
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

adminRouter.put('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, description, imageUrl, sortOrder, isFeatured, isActive } = req.body;
  await dbRun(
    `UPDATE categories SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      image_url = COALESCE(?, image_url),
      sort_order = COALESCE(?, sort_order),
      is_featured = COALESCE(?, is_featured),
      is_active = COALESCE(?, is_active)
    WHERE id = ?`,
    [
      name !== undefined ? String(name) : null,
      description !== undefined ? String(description) : null,
      imageUrl !== undefined ? String(imageUrl) : null,
      sortOrder !== undefined ? Number(sortOrder) : null,
      isFeatured !== undefined ? (isFeatured ? 1 : 0) : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const hasProducts = await dbGet('SELECT 1 FROM products WHERE category_id = ?', [id]);
  if (hasProducts) {
    res.status(400).json({ error: 'No podés eliminar una categoría que tiene productos asociados.' });
    return;
  }
  await dbRun('DELETE FROM categories WHERE id = ?', [id]);
  res.json({ ok: true });
});

adminRouter.post('/subcategories', async (req, res) => {
  const { categoryId, name, sortOrder } = req.body;
  if (!categoryId || !name) {
    res.status(400).json({ error: 'Categoría y nombre son obligatorios.' });
    return;
  }
  const slug = slugify(String(name));
  const result = await dbRun(
    'INSERT INTO subcategories (category_id, slug, name, sort_order, is_active) VALUES (?, ?, ?, ?, 1)',
    [Number(categoryId), slug, String(name), Number(sortOrder ?? 1)]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

adminRouter.put('/subcategories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, sortOrder, isActive } = req.body;
  await dbRun(
    `UPDATE subcategories SET
      name = COALESCE(?, name),
      sort_order = COALESCE(?, sort_order),
      is_active = COALESCE(?, is_active)
    WHERE id = ?`,
    [
      name !== undefined ? String(name) : null,
      sortOrder !== undefined ? Number(sortOrder) : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/subcategories/:id', async (req, res) => {
  await dbRun('DELETE FROM subcategories WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Banners
adminRouter.get('/banners', async (_req, res) => {
  const rows = await dbAll('SELECT * FROM banners ORDER BY sort_order ASC, id ASC');
  res.json({
    banners: rows.map((b) => ({
      id: Number(b.id),
      title: String(b.title),
      subtitle: String(b.subtitle),
      badgeText: String(b.badge_text ?? ''),
      buttonText: String(b.button_text),
      targetUrl: String(b.target_url),
      imageUrl: String(b.image_url),
      sortOrder: Number(b.sort_order),
      isActive: Boolean(b.is_active),
    })),
  });
});

adminRouter.post('/banners', async (req, res) => {
  const { title, subtitle, badgeText, buttonText, targetUrl, imageUrl, sortOrder, isActive } =
    req.body;
  const result = await dbRun(
    'INSERT INTO banners (title, subtitle, badge_text, button_text, target_url, image_url, sort_order, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      String(title ?? 'Nuevo Banner'),
      String(subtitle ?? ''),
      String(badgeText ?? ''),
      String(buttonText ?? 'Ver Más'),
      String(targetUrl ?? '/categoria/paletas'),
      String(imageUrl ?? '/images/hero-main.jpg'),
      Number(sortOrder ?? 1),
      isActive === false ? 0 : 1,
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

adminRouter.put('/banners/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { title, subtitle, badgeText, buttonText, targetUrl, imageUrl, sortOrder, isActive } =
    req.body;
  await dbRun(
    `UPDATE banners SET
      title = COALESCE(?, title),
      subtitle = COALESCE(?, subtitle),
      badge_text = COALESCE(?, badge_text),
      button_text = COALESCE(?, button_text),
      target_url = COALESCE(?, target_url),
      image_url = COALESCE(?, image_url),
      sort_order = COALESCE(?, sort_order),
      is_active = COALESCE(?, is_active)
    WHERE id = ?`,
    [
      title ?? null,
      subtitle ?? null,
      badgeText ?? null,
      buttonText ?? null,
      targetUrl ?? null,
      imageUrl ?? null,
      sortOrder !== undefined ? Number(sortOrder) : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/banners/:id', async (req, res) => {
  await dbRun('DELETE FROM banners WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Home sections
adminRouter.get('/sections', async (_req, res) => {
  const rows = await dbAll('SELECT * FROM home_sections ORDER BY sort_order ASC, id ASC');
  res.json({
    sections: rows.map((s) => ({
      id: Number(s.id),
      sectionKey: String(s.section_key),
      title: String(s.title),
      subtitle: String(s.subtitle),
      sortOrder: Number(s.sort_order),
      isActive: Boolean(s.is_active),
      maxItems: Number(s.max_items),
    })),
  });
});

adminRouter.put('/sections/reorder', async (req, res) => {
  const order = req.body?.order as { sectionKey: string; sortOrder: number }[] | undefined;
  if (!Array.isArray(order)) {
    res.status(400).json({ error: 'Formato inválido.' });
    return;
  }
  for (const item of order) {
    await dbRun('UPDATE home_sections SET sort_order = ? WHERE section_key = ?', [
      Number(item.sortOrder),
      String(item.sectionKey),
    ]);
  }
  res.json({ ok: true });
});

adminRouter.put('/sections/:key', async (req, res) => {
  const { title, subtitle, sortOrder, isActive, maxItems } = req.body;
  await dbRun(
    `UPDATE home_sections SET
      title = COALESCE(?, title),
      subtitle = COALESCE(?, subtitle),
      sort_order = COALESCE(?, sort_order),
      is_active = COALESCE(?, is_active),
      max_items = COALESCE(?, max_items)
    WHERE section_key = ?`,
    [
      title ?? null,
      subtitle ?? null,
      sortOrder !== undefined ? Number(sortOrder) : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      maxItems !== undefined ? Number(maxItems) : null,
      req.params.key,
    ]
  );
  res.json({ ok: true });
});

// Promotions
adminRouter.get('/promotions', async (_req, res) => {
  const rows = await dbAll('SELECT * FROM promotions ORDER BY id DESC');
  res.json({
    promotions: rows.map((p) => ({
      id: Number(p.id),
      name: String(p.name),
      description: String(p.description ?? ''),
      discountType: String(p.discount_type),
      discountValue: Number(p.discount_value),
      scopeType: String(p.scope_type),
      targetProductIds: JSON.parse(String(p.target_product_ids_json || '[]')),
      targetCategoryId: p.target_category_id != null ? Number(p.target_category_id) : null,
      startsAt: String(p.starts_at),
      endsAt: String(p.ends_at),
      showOnHome: Boolean(p.show_on_home),
      isActive: Boolean(p.is_active),
    })),
  });
});

adminRouter.post('/promotions', async (req, res) => {
  const {
    name,
    description,
    discountType,
    discountValue,
    scopeType,
    targetProductIds,
    targetCategoryId,
    startsAt,
    endsAt,
    showOnHome,
    isActive,
  } = req.body;

  const result = await dbRun(
    `INSERT INTO promotions (
      name, description, discount_type, discount_value, scope_type,
      target_product_ids_json, target_category_id, starts_at, ends_at, show_on_home, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(name),
      String(description ?? ''),
      discountType === 'fixed' ? 'fixed' : 'percent',
      Number(discountValue),
      scopeType === 'category' ? 'category' : 'product',
      JSON.stringify(Array.isArray(targetProductIds) ? targetProductIds : []),
      targetCategoryId ? Number(targetCategoryId) : null,
      String(startsAt),
      String(endsAt),
      showOnHome ? 1 : 0,
      isActive === false ? 0 : 1,
    ]
  );
  res.status(201).json({ id: result.lastInsertRowid });
});

adminRouter.put('/promotions/:id', async (req, res) => {
  const id = Number(req.params.id);
  const {
    name,
    description,
    discountType,
    discountValue,
    scopeType,
    targetProductIds,
    targetCategoryId,
    startsAt,
    endsAt,
    showOnHome,
    isActive,
  } = req.body;

  await dbRun(
    `UPDATE promotions SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      discount_type = COALESCE(?, discount_type),
      discount_value = COALESCE(?, discount_value),
      scope_type = COALESCE(?, scope_type),
      target_product_ids_json = COALESCE(?, target_product_ids_json),
      target_category_id = ?,
      starts_at = COALESCE(?, starts_at),
      ends_at = COALESCE(?, ends_at),
      show_on_home = COALESCE(?, show_on_home),
      is_active = COALESCE(?, is_active)
    WHERE id = ?`,
    [
      name ?? null,
      description ?? null,
      discountType ?? null,
      discountValue !== undefined ? Number(discountValue) : null,
      scopeType ?? null,
      targetProductIds !== undefined ? JSON.stringify(targetProductIds) : null,
      targetCategoryId ? Number(targetCategoryId) : null,
      startsAt ?? null,
      endsAt ?? null,
      showOnHome !== undefined ? (showOnHome ? 1 : 0) : null,
      isActive !== undefined ? (isActive ? 1 : 0) : null,
      id,
    ]
  );
  res.json({ ok: true });
});

adminRouter.delete('/promotions/:id', async (req, res) => {
  await dbRun('DELETE FROM promotions WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
});

// Customers
adminRouter.get('/customers', async (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const rows = await dbAll(`
    SELECT u.*, COUNT(o.id) as orders_count, COALESCE(SUM(o.total), 0) as total_spent
    FROM users u
    LEFT JOIN orders o ON o.user_id = u.id
    WHERE u.role = 'customer'
    GROUP BY u.id
    ORDER BY u.id DESC
  `);

  const mapped = rows
    .map((r) => ({
      id: Number(r.id),
      email: String(r.email),
      emailVerified: Boolean(r.email_verified),
      firstName: String(r.first_name),
      lastName: String(r.last_name),
      phone: String(r.phone),
      province: String(r.province),
      city: String(r.city),
      postalCode: String(r.postal_code),
      street: String(r.street),
      streetNumber: String(r.street_number),
      floorApt: String(r.floor_apt ?? ''),
      addressNotes: String(r.address_notes ?? ''),
      clubName: String(r.club_name ?? ''),
      priceAdjustmentPercent: Number(r.price_adjustment_percent ?? 0),
      pricingLabel: String(r.pricing_label ?? ''),
      ordersCount: Number(r.orders_count ?? 0),
      totalSpent: Number(r.total_spent ?? 0),
      createdAt: String(r.created_at),
    }))
    .filter(
      (c) =>
        !q ||
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.clubName.toLowerCase().includes(q) ||
        c.pricingLabel.toLowerCase().includes(q)
    );

  res.json({ customers: mapped });
});

adminRouter.put('/customers/:id/pricing', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    priceAdjustmentPercent: z.number().min(-95).max(500),
    pricingLabel: z.string().trim().max(50).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Tarifa inválida.' });
    return;
  }

  const existing = await dbGet("SELECT id FROM users WHERE id = ? AND role = 'customer'", [id]);
  if (!existing) {
    res.status(404).json({ error: 'Cliente no encontrado.' });
    return;
  }

  await dbRun(
    "UPDATE users SET price_adjustment_percent = ?, pricing_label = ?, updated_at = datetime('now') WHERE id = ?",
    [parsed.data.priceAdjustmentPercent, parsed.data.pricingLabel, id]
  );

  res.json({ ok: true });
});

// Orders
adminRouter.get('/orders', async (req, res) => {
  const status = String(req.query.status ?? '').trim();
  const sql = `
    SELECT o.*, u.first_name, u.last_name, u.email, u.phone
    FROM orders o
    JOIN users u ON o.user_id = u.id
    ${status ? 'WHERE o.status = ?' : "WHERE o.status != 'borrador'"}
    ORDER BY o.id DESC
  `;
  const rows = await dbAll(sql, status ? [status] : []);

  const orders = await Promise.all(
    rows.map(async (o) => {
      const items = await dbAll('SELECT * FROM order_items WHERE order_id = ?', [Number(o.id)]);
      return {
        id: Number(o.id),
        orderNumber: String(o.order_number),
        status: String(o.status),
        paymentStatus: String(o.payment_status),
        paymentMethod: String(o.payment_method),
        subtotal: Number(o.subtotal),
        discountTotal: Number(o.discount_total),
        total: Number(o.total),
        shippingAddress: JSON.parse(String(o.shipping_address_json || '{}')),
        notes: String(o.notes ?? ''),
        clubName: String(o.club_name ?? ''),
        customerName: `${o.first_name} ${o.last_name}`,
        customerEmail: String(o.email),
        customerPhone: String(o.phone),
        createdAt: String(o.created_at),
        items: items.map((i) => ({
          id: Number(i.id),
          productId: Number(i.product_id),
          productName: String(i.product_name),
          productBrand: String(i.product_brand),
          variantLabel: String(i.variant_label ?? ''),
          quantity: Number(i.quantity),
          looseQuantity: Number(i.loose_quantity ?? 0),
          unitPrice: Number(i.unit_price),
          promoUnitPrice: i.promo_unit_price != null ? Number(i.promo_unit_price) : null,
          looseUnitPrice: i.loose_unit_price != null ? Number(i.loose_unit_price) : null,
          lineTotal: Number(i.line_total),
        })),
      };
    })
  );

  res.json({ orders });
});

adminRouter.put('/orders/:id/status', async (req, res) => {
  const validStatuses = [
    'pendiente',
    'confirmado',
    'en_preparacion',
    'enviado',
    'entregado',
    'cancelado',
  ];
  const status = String(req.body?.status ?? '');
  if (!validStatuses.includes(status)) {
    res.status(400).json({ error: 'Estado de pedido inválido.' });
    return;
  }
  await dbRun("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?", [
    status,
    Number(req.params.id),
  ]);
  res.json({ ok: true });
});

// Store Settings
adminRouter.put('/settings', async (req, res) => {
  const entries = req.body as Record<string, unknown>;
  for (const [key, value] of Object.entries(entries)) {
    if (key === 'jwt_secret') continue;
    await setSetting(key, String(value ?? ''));
  }
  res.json({ ok: true });
});
