import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env["SUPABASE_URL"];
const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];

let client: SupabaseClient | null = null;

if (url && serviceRoleKey) {
  client = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export const supabase: SupabaseClient | null = client;
export const isSupabaseConfigured: boolean = client !== null;
