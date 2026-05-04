import { Router, type IRouter, type Request, type Response } from "express";
import { z } from "zod";
import {
  generateAdminToken,
  isAdminConfigured,
  requireAdmin,
  verifyPassword,
} from "../lib/adminAuth";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

const router: IRouter = Router();

const PRODUCTS_SETUP_SQL = `create table if not exists public.products (
  id          bigserial primary key,
  image_url   text        not null,
  price       numeric     not null,
  created_at  timestamptz not null default now()
);

create index if not exists products_created_at_idx
  on public.products (created_at desc);

alter table public.products enable row level security;`;

function supabaseProjectRef(): string | null {
  const url = process.env["SUPABASE_URL"];
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    const match = host.match(/^([a-z0-9-]+)\.supabase\.(co|in|net)$/i);
    return match ? (match[1] ?? null) : null;
  } catch {
    return null;
  }
}

const LoginBody = z.object({
  password: z.string().min(1).max(200),
});

router.post("/admin/login", (req: Request, res: Response) => {
  if (!isAdminConfigured) {
    res
      .status(503)
      .json({ error: "Admin login not configured on the server" });
    return;
  }

  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Password is required" });
    return;
  }

  if (!verifyPassword(parsed.data.password)) {
    res.status(401).json({ error: "Incorrect password" });
    return;
  }

  res.json({ token: generateAdminToken() });
});

// Lets the admin UI show a setup banner if the Supabase products table
// hasn't been created yet. Admin only — never leak SQL/project info publicly.
router.get(
  "/admin/setup-status",
  requireAdmin,
  async (_req: Request, res: Response) => {
    const projectRef = supabaseProjectRef();
    const sqlEditorUrl = projectRef
      ? `https://supabase.com/dashboard/project/${projectRef}/sql/new`
      : null;

    if (!isSupabaseConfigured || !supabase) {
      res.json({
        ready: false,
        reason: "Supabase is not configured on the server.",
        setupSql: PRODUCTS_SETUP_SQL,
        sqlEditorUrl,
      });
      return;
    }

    // A real SELECT (not HEAD) reliably surfaces PGRST205 when the table
    // is missing — HEAD requests can swallow the error.
    const { error } = await supabase.from("products").select("id").limit(1);

    if (!error) {
      res.json({ ready: true, sqlEditorUrl });
      return;
    }

    if (error.code === "PGRST205" || error.code === "42P01") {
      res.json({
        ready: false,
        reason:
          "The 'products' table is missing in your Supabase database. Run the SQL below in the Supabase SQL Editor.",
        setupSql: PRODUCTS_SETUP_SQL,
        sqlEditorUrl,
      });
      return;
    }

    res.json({
      ready: false,
      reason: error.message ?? "Unknown Supabase error",
      setupSql: PRODUCTS_SETUP_SQL,
      sqlEditorUrl,
    });
  },
);

export default router;
