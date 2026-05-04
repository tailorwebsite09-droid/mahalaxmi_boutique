import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import { supabase, isSupabaseConfigured } from "../lib/supabase";

const router: IRouter = Router();

const ContactBody = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().min(1).max(40),
  message: z.string().trim().min(1).max(5000),
});

router.post("/contact", async (req: Request, res: Response) => {
  const parsed = ContactBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid contact data", issues: parsed.error.issues });
    return;
  }

  if (!isSupabaseConfigured || !supabase) {
    req.log.warn("Supabase not configured; contact submission not persisted");
    res.status(202).json({ stored: false });
    return;
  }

  try {
    const { error } = await supabase.from("contacts").insert({
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      message: parsed.data.message,
    });

    if (error) {
      req.log.error({ err: error }, "Supabase insert (contacts) failed");
      res.status(500).json({ error: "Could not save your message" });
      return;
    }

    res.status(201).json({ stored: true });
  } catch (error) {
    req.log.error({ err: error }, "Unexpected error storing contact");
    res.status(500).json({ error: "Could not save your message" });
  }
});

export default router;
