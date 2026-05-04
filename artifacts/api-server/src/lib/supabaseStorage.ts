import { supabase, isSupabaseConfigured } from "./supabase";
import { logger } from "./logger";

export const PRODUCTS_BUCKET = "products";

/**
 * Ensures the `products` storage bucket exists and is publicly readable.
 * Idempotent; safe to call on every server start.
 */
export async function ensureProductsBucket(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    logger.warn("Supabase not configured; skipping products bucket setup");
    return;
  }

  try {
    const { data, error } = await supabase.storage.getBucket(PRODUCTS_BUCKET);
    if (data) {
      if (!data.public) {
        const { error: updErr } = await supabase.storage.updateBucket(
          PRODUCTS_BUCKET,
          { public: true },
        );
        if (updErr) {
          logger.error({ err: updErr }, "Failed to make products bucket public");
        } else {
          logger.info("Updated products bucket to public");
        }
      }
      return;
    }

    // getBucket returns an error when the bucket is missing; create it.
    if (error) {
      const { error: createErr } = await supabase.storage.createBucket(
        PRODUCTS_BUCKET,
        {
          public: true,
          fileSizeLimit: 10 * 1024 * 1024, // 10 MB per design image
          allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/gif"],
        },
      );
      if (createErr) {
        logger.error({ err: createErr }, "Failed to create products bucket");
      } else {
        logger.info("Created public products bucket");
      }
    }
  } catch (err) {
    logger.error({ err }, "Unexpected error setting up products bucket");
  }
}

/**
 * Returns the public URL for an object stored in the products bucket.
 */
export function getProductsPublicUrl(objectPath: string): string {
  if (!supabase) throw new Error("Supabase not configured");
  return supabase.storage.from(PRODUCTS_BUCKET).getPublicUrl(objectPath).data
    .publicUrl;
}
