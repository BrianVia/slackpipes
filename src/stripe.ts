const STRIPE_API_BASE = 'https://api.stripe.com/v1';

/**
 * Stripe API client for Cloudflare Workers.
 * Uses fetch directly instead of the Stripe SDK for edge compatibility.
 */
export class StripeClient {
  private secretKey: string;

  constructor(secretKey: string) {
    this.secretKey = secretKey;
  }

  private async request<T>(
    method: string,
    endpoint: string,
    body?: Record<string, string>
  ): Promise<T> {
    const response = await fetch(`${STRIPE_API_BASE}/${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body ? new URLSearchParams(body).toString() : undefined,
    });

    if (!response.ok) {
      const error = await response.json() as { error?: { message?: string } };
      throw new Error(error.error?.message || `Stripe API error: ${response.status}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Create a Stripe customer for a workspace.
   */
  async createCustomer(params: {
    email?: string;
    name?: string;
    metadata?: Record<string, string>;
  }): Promise<{ id: string }> {
    const body: Record<string, string> = {};
    if (params.email) body.email = params.email;
    if (params.name) body.name = params.name;
    if (params.metadata) {
      Object.entries(params.metadata).forEach(([key, value]) => {
        body[`metadata[${key}]`] = value;
      });
    }
    return this.request('POST', 'customers', body);
  }

  /**
   * Create a Stripe Checkout session for subscription.
   */
  async createCheckoutSession(params: {
    customer: string;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    metadata?: Record<string, string>;
  }): Promise<{ id: string; url: string }> {
    const body: Record<string, string> = {
      customer: params.customer,
      'line_items[0][price]': params.priceId,
      'line_items[0][quantity]': '1',
      mode: 'subscription',
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
    };

    if (params.metadata) {
      Object.entries(params.metadata).forEach(([key, value]) => {
        body[`metadata[${key}]`] = value;
      });
    }

    return this.request('POST', 'checkout/sessions', body);
  }

  /**
   * Create a Stripe Customer Portal session for subscription management.
   */
  async createPortalSession(params: {
    customer: string;
    returnUrl: string;
  }): Promise<{ url: string }> {
    return this.request('POST', 'billing_portal/sessions', {
      customer: params.customer,
      return_url: params.returnUrl,
    });
  }

  /**
   * Get subscription details.
   */
  async getSubscription(subscriptionId: string): Promise<{
    id: string;
    status: string;
    current_period_end: number;
    items: { data: Array<{ price: { id: string; product: string } }> };
  }> {
    return this.request('GET', `subscriptions/${subscriptionId}`);
  }

  /**
   * Cancel a subscription.
   */
  async cancelSubscription(subscriptionId: string): Promise<{ id: string; status: string }> {
    return this.request('DELETE', `subscriptions/${subscriptionId}`);
  }
}

/**
 * Verify Stripe webhook signature using Web Crypto API.
 * Uses constant-time comparison to prevent timing attacks.
 */
export async function verifyStripeSignature(
  payload: string,
  signature: string,
  secret: string
): Promise<boolean> {
  // Parse signature header - collect ALL v1 signatures (Stripe may include multiple)
  let timestamp: string | undefined;
  const v1Signatures: string[] = [];

  for (const part of signature.split(',')) {
    const [key, value] = part.split('=');
    if (key === 't') timestamp = value;
    if (key === 'v1') v1Signatures.push(value);
  }

  if (!timestamp || v1Signatures.length === 0) return false;

  // Check timestamp is within 5 minutes
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - parseInt(timestamp, 10)) > 300) return false;

  // Compute expected signature
  const signedPayload = `${timestamp}.${payload}`;
  const encoder = new TextEncoder();

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signedPayload));
  const expectedSigBytes = new Uint8Array(sig);

  // Check against any v1 signature using constant-time comparison
  for (const v1Sig of v1Signatures) {
    const providedSigBytes = hexToBytes(v1Sig);
    if (providedSigBytes && timingSafeEqual(expectedSigBytes, providedSigBytes)) {
      return true;
    }
  }

  return false;
}

/**
 * Convert hex string to Uint8Array.
 */
function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0) return null;
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    const byte = parseInt(hex.substring(i, i + 2), 16);
    if (isNaN(byte)) return null;
    bytes[i / 2] = byte;
  }
  return bytes;
}

/**
 * Constant-time comparison to prevent timing attacks.
 */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a[i] ^ b[i];
  }
  return result === 0;
}

/**
 * Map Stripe subscription status to our internal status.
 */
export function mapStripeStatus(stripeStatus: string): string {
  const mapping: Record<string, string> = {
    active: 'active',
    past_due: 'past_due',
    canceled: 'canceled',
    unpaid: 'past_due',
    trialing: 'trialing',
    incomplete: 'none',
    incomplete_expired: 'none',
  };
  return mapping[stripeStatus] || 'none';
}

/**
 * Determine plan from Stripe price ID.
 */
export function getPlanFromPriceId(
  priceId: string,
  proPriceId: string,
  enterprisePriceId: string
): 'free' | 'pro' | 'enterprise' {
  if (priceId === enterprisePriceId) return 'enterprise';
  if (priceId === proPriceId) return 'pro';
  return 'free';
}
