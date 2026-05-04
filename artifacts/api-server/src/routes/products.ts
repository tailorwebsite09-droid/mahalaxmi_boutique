import { Router, type IRouter, type Request, type Response } from "express";
import multer from "multer";
import { customAlphabet } from "nanoid";
import { supabase, isSupabaseConfigured } from "../lib/supabase";
import {
  PRODUCTS_BUCKET,
  getProductsPublicUrl,
} from "../lib/supabaseStorage";
import { requireAdmin } from "../lib/adminAuth";

const router: IRouter = Router();

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error("Only image files are allowed (JPG, PNG, WEBP, GIF)"));
      return;
    }
    cb(null, true);
  },
});

const idGen = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 10);

interface ProductRow {
  id: number;
  image_url: string;
  price: number;
  created_at: string;
}

interface ProductDto {
  id: number;
  imageUrl: string;
  price: number;
  createdAt: string;
}

function toDto(row: ProductRow): ProductDto {
  return {
    id: row.id,
    imageUrl: row.image_url,
    price: Number(row.price),
    createdAt: row.created_at,
  };
}

// Public — design grid on the homepage.
router.get("/products", async (req: Request, res: Response) => {
  if (!isSupabaseConfigured || !supabase) {
    res.json({ products: [] });
    return;
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    // Treat "table doesn't exist yet" as "no products" so the UI keeps working
    // before the owner has run the schema SQL.
    if (error.code === "PGRST205" || error.code === "42P01") {
      req.log.warn(
        "products table missing in Supabase — returning empty list",
      );
      res.json({ products: [] });
      return;
    }
    req.log.error({ err: error }, "Failed to fetch products");
    res.status(500).json({ error: "Could not load designs" });
    return;
  }

  res.json({
    products: ((data ?? []) as ProductRow[]).map(toDto),
  });
});

// Admin only — upload an image + price and create a product.
router.post(
  "/admin/products",
  requireAdmin,
  upload.single("image"),
  async (req: Request, res: Response) => {
    if (!isSupabaseConfigured || !supabase) {
      res.status(503).json({ error: "Database not configured" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: "An image file is required" });
      return;
    }

    const priceRaw = (req.body?.price ?? "").toString().trim();
    const price = Number(priceRaw);
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: "A valid price is required" });
      return;
    }

    try {
      const ext =
        req.file.mimetype === "image/png"
          ? "png"
          : req.file.mimetype === "image/webp"
            ? "webp"
            : req.file.mimetype === "image/gif"
              ? "gif"
              : "jpg";
      const objectName = `${Date.now()}-${idGen()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from(PRODUCTS_BUCKET)
        .upload(objectName, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: false,
        });

      if (uploadErr) {
        req.log.error({ err: uploadErr }, "Supabase storage upload failed");
        res.status(500).json({ error: "Image upload failed" });
        return;
      }

      const imageUrl = getProductsPublicUrl(objectName);

      const { data, error: insertErr } = await supabase
        .from("products")
        .insert({ image_url: imageUrl, price })
        .select("*")
        .single();

      if (insertErr || !data) {
        req.log.error({ err: insertErr }, "Supabase insert (products) failed");
        // Best-effort cleanup so we don't leave an orphan file behind.
        await supabase.storage.from(PRODUCTS_BUCKET).remove([objectName]);
        if (
          insertErr?.code === "PGRST205" ||
          insertErr?.code === "42P01"
        ) {
          res.status(503).json({
            error:
              "The 'products' table is missing in Supabase. Open the setup banner on this page to create it, then try again.",
            needsSetup: true,
          });
          return;
        }
        res.status(500).json({ error: "Could not save the design" });
        return;
      }

      res.status(201).json({ product: toDto(data as ProductRow) });
    } catch (err) {
      req.log.error({ err }, "Unexpected error creating product");
      res.status(500).json({ error: "Could not save the design" });
    }
  },
);

// Admin only — delete a design.
router.delete(
  "/admin/products/:id",
  requireAdmin,
  async (req: Request, res: Response) => {
    if (!isSupabaseConfigured || !supabase) {
      res.status(503).json({ error: "Database not configured" });
      return;
    }

    const id = Number(req.params["id"]);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const { data: existing, error: fetchErr } = await supabase
      .from("products")
      .select("image_url")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr) {
      req.log.error({ err: fetchErr }, "Lookup product before delete failed");
      res.status(500).json({ error: "Could not delete the design" });
      return;
    }

    if (existing?.image_url) {
      try {
        const url = new URL(existing.image_url);
        const marker = `/object/public/${PRODUCTS_BUCKET}/`;
        const idx = url.pathname.indexOf(marker);
        if (idx >= 0) {
          const objectName = url.pathname.slice(idx + marker.length);
          await supabase.storage.from(PRODUCTS_BUCKET).remove([objectName]);
        }
      } catch (e) {
        req.log.warn({ err: e }, "Failed to remove product image from storage");
      }
    }

    const { error: delErr } = await supabase.from("products").delete().eq("id", id);
    if (delErr) {
      req.log.error({ err: delErr }, "Failed to delete product");
      res.status(500).json({ error: "Could not delete the design" });
      return;
    }

    res.json({ ok: true });
  },
);

export default router;
