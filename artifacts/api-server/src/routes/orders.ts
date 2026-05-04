import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import { customAlphabet } from "nanoid";
import { objectStorageClient } from "../lib/objectStorage";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

const router: IRouter = Router();

const orderIdGen = customAlphabet("ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 8);

const CreateOrderBody = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(5).max(40),
  email: z.string().trim().email().max(180).optional().or(z.literal("")),
  description: z.string().trim().min(1).max(2000),
  fabricType: z.string().trim().min(1).max(80),
  placement: z.string().trim().min(1).max(80),
  aiEnhancement: z.boolean().optional().default(false),
  designPath: z.string().trim().regex(/^\/objects\/.+/, "Invalid design path"),
  designFileName: z.string().trim().min(1).max(255),
});

function getPrivateDir(): string {
  const dir = process.env["PRIVATE_OBJECT_DIR"];
  if (!dir) throw new Error("PRIVATE_OBJECT_DIR not set");
  return dir;
}

function parseObjectPath(p: string): { bucketName: string; objectName: string } {
  const path = p.startsWith("/") ? p : `/${p}`;
  const parts = path.split("/");
  if (parts.length < 3) throw new Error("Invalid object path");
  return { bucketName: parts[1], objectName: parts.slice(2).join("/") };
}

router.post("/orders", async (req: Request, res: Response) => {
  const parsed = CreateOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid order data", issues: parsed.error.issues });
    return;
  }

  try {
    const orderId = `MB-${orderIdGen()}`;
    const createdAt = new Date().toISOString();

    const order = {
      orderId,
      createdAt,
      status: "received" as const,
      ...parsed.data,
    };

    const privateDir = getPrivateDir();
    const fullPath = `${privateDir}/orders/${orderId}.json`.replace(/^\//, "");
    const { bucketName, objectName } = parseObjectPath(`/${fullPath}`);
    const file = objectStorageClient.bucket(bucketName).file(objectName);
    await file.save(JSON.stringify(order, null, 2), {
      contentType: "application/json",
      resumable: false,
    });

    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.from("orders").insert({
        order_id: orderId,
        name: parsed.data.name,
        phone: parsed.data.phone,
        email: parsed.data.email || null,
        description: parsed.data.description,
        fabric_type: parsed.data.fabricType,
        placement: parsed.data.placement,
        ai_enhancement: parsed.data.aiEnhancement,
        design_path: parsed.data.designPath,
        design_filename: parsed.data.designFileName,
        status: "received",
      });
      if (error) {
        req.log.error({ err: error, orderId }, "Supabase insert (orders) failed");
      }
    }

    req.log.info({ orderId }, "Design order created");

    res.status(201).json({
      orderId,
      createdAt,
      designUrl: `/api/storage${parsed.data.designPath}`,
    });
  } catch (error) {
    req.log.error({ err: error }, "Failed to create order");
    res.status(500).json({ error: "Failed to create order" });
  }
});

export default router;
