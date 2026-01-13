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
 */
export async function verifyStripeSignature(
  payload: string,
  signature: string,
  secret: string
): Promise<boolean> {
  // Parse signature header
  const parts = signature.split(',').reduce(
    (acc, part) => {
      const [key, value] = part.split('=');
      acc[key] = value;
      return acc;
    },
    {} as Record<string, string>
  );

  const timestamp = parts['t'];
  const v1Signature = parts['v1'];

  if (!timestamp || !v1Signature) return false;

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
  const expectedSig = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return v1Signature === expectedSig;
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
