// Deletes the signed-in business's account for good: its photos and videos, then the account itself.
// Its rows in public tables go with the account (foreign keys to auth.users, on delete cascade).
//
// When the monthly subscription goes live, cancel it here first: deleting the account does not stop Stripe from charging.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"], {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

// Files are flat in one folder per account, named after the user id.
async function emptyFolder(bucket: string, folder: string) {
  while (true) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: 100 });
    if (error) throw error;
    if (!data.length) return;
    const { data: gone, error: e } = await db.storage.from(bucket).remove(data.map((f) => `${folder}/${f.name}`));
    if (e) throw e;
    if (!gone.length) throw new Error(`could not delete files in ${bucket}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "method" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
  // The account to delete comes only from the verified sign-in, never from the request body.
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return reply({ error: "sign in" }, 401);
  try {
    for (const bucket of ["results", "videos"]) await emptyFolder(bucket, user.id);
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return reply({ deleted: true });
  } catch (e) {
    console.error("delete-account", user.id, e);
    return reply({ error: "not deleted" }, 500);
  }
});
