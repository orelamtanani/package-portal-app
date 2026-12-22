// Monthly subscription each business pays for the Package Portal, through Stripe.
//
// Called by the signed-in portal page. Body: { action, returnTo }
//   status    what the account is subscribed to, read live from Stripe
//   checkout  a Stripe page where the business enters its card and subscribes
//   manage    a Stripe page to change the card, see invoices or cancel
//
// Secrets (Supabase > Edge Functions > Secrets), never in this repository:
//   STRIPE_SECRET_KEY  a test key keeps everything in test mode; a live key charges real cards
//   APP_URLS           optional, comma separated addresses the app is hosted at
import Stripe from "npm:stripe@23.4.0";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

// To change the price, edit this and redeploy. Existing subscribers keep the price they signed up at.
const PLAN = { amount: 18999, currency: "usd", interval: "month" as const };

const PRODUCT = "package_portal";
const PRICE_KEY = `package_portal_${PLAN.interval}_${PLAN.currency}_${PLAN.amount}`;
const APP_URLS = (Deno.env.get("APP_URLS") || "https://orelamtanani.github.io/package-portal-app/")
  .split(",").map((u) => u.trim()).filter(Boolean);

const key = Deno.env.get("STRIPE_SECRET_KEY") || "";
const live = /^(sk|rk)_live_/.test(key);
const stripe = key ? new Stripe(key) : null;
const db = createClient(Deno.env.get("SUPABASE_URL")!, JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"], {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

type User = { id: string; email?: string };

async function savedCustomer(user: User) {
  const { data, error } = await db.from("billing_customers").select("stripe_customer_id")
    .eq("user_id", user.id).eq("livemode", live).maybeSingle();
  if (error) throw error;
  return data ? data.stripe_customer_id as string : null;
}

async function customerFor(s: Stripe, user: User) {
  const saved = await savedCustomer(user);
  if (saved) return saved;
  // The idempotency key makes two quick taps share one Stripe customer.
  const c = await s.customers.create({ email: user.email, metadata: { app: PRODUCT, user_id: user.id } }, {
    idempotencyKey: `package-portal-customer-${user.id}`,
  });
  const { error } = await db.from("billing_customers")
    .upsert({ user_id: user.id, livemode: live, stripe_customer_id: c.id }, { onConflict: "user_id,livemode", ignoreDuplicates: true });
  if (error) throw error;
  return (await savedCustomer(user))!;
}

// The subscription that counts: anything not finished. A half-paid first attempt is not a subscription yet.
async function currentSub(s: Stripe, customer: string) {
  const { data } = await s.subscriptions.list({ customer, status: "all", limit: 20, expand: ["data.default_payment_method"] });
  return data.find((x) => !["canceled", "incomplete", "incomplete_expired"].includes(x.status)) || null;
}

async function cardOf(s: Stripe, customer: string, sub: Stripe.Subscription) {
  let pm = sub.default_payment_method as Stripe.PaymentMethod | null;
  if (!pm) {
    const c = await s.customers.retrieve(customer, { expand: ["invoice_settings.default_payment_method"] });
    pm = c.deleted ? null : c.invoice_settings.default_payment_method as Stripe.PaymentMethod | null;
  }
  return pm?.card ? { brand: pm.card.brand, last4: pm.card.last4 } : null;
}

// The product and price are created in Stripe the first time they are needed, in test and live mode alike.
async function priceId(s: Stripe) {
  const find = async () => (await s.prices.list({ lookup_keys: [PRICE_KEY], active: true, limit: 1 })).data[0]?.id;
  const found = await find();
  if (found) return found;
  try {
    await s.products.create({ id: PRODUCT, name: "Package Portal", description: "Monthly subscription", statement_descriptor: "PACKAGE PORTAL" });
  } catch (e) {
    if ((e as Stripe.errors.StripeError).code !== "resource_already_exists") throw e;
  }
  try {
    const p = await s.prices.create({
      product: PRODUCT, currency: PLAN.currency, unit_amount: PLAN.amount,
      recurring: { interval: PLAN.interval }, lookup_key: PRICE_KEY,
    });
    return p.id;
  } catch (e) {
    const other = await find(); // someone else subscribed at the same moment and created it
    if (other) return other;
    throw e;
  }
}

// The portal's own settings, so other products on the same Stripe account are not affected.
async function manageConfig(s: Stripe) {
  const { data } = await s.billingPortal.configurations.list({ active: true, limit: 100 });
  const mine = data.find((c) => c.metadata?.app === PRODUCT);
  if (mine) return mine.id;
  const c = await s.billingPortal.configurations.create({
    name: "Package Portal",
    metadata: { app: PRODUCT },
    business_profile: { headline: "Package Portal subscription" },
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address"] },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
    },
  });
  return c.id;
}

// Only send people back to an address the app is really hosted at.
function backUrl(returnTo: unknown, mark: string) {
  const asked = String(returnTo || "").replace(/index\.html$/, "");
  return (APP_URLS.includes(asked) ? asked : APP_URLS[0]) + "?billing=" + mark;
}

async function status(s: Stripe | null, user: User) {
  const out = { ready: !!s, test: !live, plan: PLAN, subscription: null as unknown };
  const customer = s && await savedCustomer(user);
  const sub = customer ? await currentSub(s!, customer) : null;
  if (sub) {
    const item = sub.items.data[0];
    out.subscription = {
      status: sub.status,
      amount: item.price.unit_amount,
      currency: item.price.currency,
      renews: item.current_period_end,
      ends: sub.cancel_at ?? (sub.cancel_at_period_end ? item.current_period_end : null),
      card: await cardOf(s!, customer!, sub),
    };
  }
  return out;
}

async function manage(s: Stripe, customer: string, returnTo: unknown) {
  const session = await s.billingPortal.sessions.create({
    customer, configuration: await manageConfig(s), return_url: backUrl(returnTo, "back"),
  });
  return { url: session.url };
}

async function checkout(s: Stripe, user: User, returnTo: unknown) {
  const customer = await customerFor(s, user);
  if (await currentSub(s, customer)) return manage(s, customer, returnTo); // never subscribe twice
  // Close payment pages left open on another device, so only one can be completed.
  const open = await s.checkout.sessions.list({ customer, status: "open", limit: 20 });
  for (const o of open.data) await s.checkout.sessions.expire(o.id);
  const session = await s.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [{ price: await priceId(s), quantity: 1 }],
    allowed_payment_method_types: ["card"],
    subscription_data: { metadata: { app: PRODUCT, user_id: user.id } },
    branding_settings: { display_name: "Package Portal", background_color: "#F4F1EB", button_color: "#2B2723", border_style: "pill" },
    success_url: backUrl(returnTo, "done"),
    cancel_url: backUrl(returnTo, "back"),
  });
  return { url: session.url };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return reply({ error: "Not found." }, 404);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer /i, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return reply({ error: "Please sign in again." }, 401);
    const { action, returnTo } = await req.json().catch(() => ({}));

    if (action === "status") return reply(await status(stripe, user));
    if (!stripe) return reply({ error: "Payments are not set up yet." }, 503);
    if (action === "checkout") return reply(await checkout(stripe, user, returnTo));
    if (action === "manage") {
      const customer = await savedCustomer(user);
      return customer ? reply(await manage(stripe, customer, returnTo)) : reply({ error: "There is no subscription yet." }, 409);
    }
    return reply({ error: "Unknown action." }, 400);
  } catch (e) {
    console.error("billing", e); // details stay in the function log
    return reply({ error: "Could not reach the payment service. Try again in a moment." }, 502);
  }
});
