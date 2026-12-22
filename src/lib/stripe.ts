import Stripe from "stripe";
import { brandName } from "./format";

let client: Stripe | null = null;

export function stripe(): Stripe {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Missing STRIPE_SECRET_KEY environment variable.");
  client = new Stripe(key);
  return client;
}

// Our payment and card pages on Stripe: our own name at the top, and a plain card
// form (no Link pop-up asking the owner for a text code). If Stripe refuses the
// extras for any reason, the page is made without them so paying never breaks.
export async function checkoutSession(params: Stripe.Checkout.SessionCreateParams) {
  try {
    return await stripe().checkout.sessions.create({
      ...params,
      branding_settings: { display_name: brandName() },
      wallet_options: { link: { display: "never" } },
    });
  } catch (e) {
    console.error("checkout extras refused, retrying plain", e);
    return await stripe().checkout.sessions.create(params);
  }
}
