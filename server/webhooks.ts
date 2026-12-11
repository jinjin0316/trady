import { Svix } from "svix";

/**
 * Key events TRADY sends to customer webhook endpoints.
 *
 * Keep this list in sync with the event types you create in Svix.
 */
export const KEY_EVENTS = [
  "listing.created",
  "trade.completed",
  "chat.message.received",
] as const;

export type KeyEvent = (typeof KEY_EVENTS)[number];

let client: Svix | undefined;

/**
 * Returns the shared Svix client.
 *
 * The client is made with SVIX_API_KEY from the environment. Run this code on
 * the server only: the API key must never reach the browser bundle.
 */
export function getSvixClient(): Svix {
  if (client) {
    return client;
  }

  const apiKey = process.env.SVIX_API_KEY;
  if (!apiKey) {
    throw new Error(
      "SVIX_API_KEY is not set. Copy .env.example to .env.local and add your Svix API key."
    );
  }

  client = new Svix(apiKey);
  return client;
}

/**
 * Gets the Svix application of a user, or creates it.
 *
 * Pass the user id from your own database as the uid, so you do not have to
 * store Svix ids.
 */
export function ensureCustomerApplication(userId: string, name: string) {
  return getSvixClient().application.getOrCreate({ uid: userId, name });
}

export interface WebhookEventInput {
  /** Svix application id or uid of the user that receives the event. */
  appId: string;
  eventType: KeyEvent;
  /** Event data. The event type is added as the top-level `type` key. */
  payload: Record<string, unknown>;
  /** Unique id of this event. Svix uses it to drop duplicates. */
  eventId?: string;
}

/**
 * Sends one key event through Svix.
 *
 * Svix signs the message to the Standard Webhooks spec, delivers it to the
 * user's endpoints and retries failed deliveries.
 *
 * @returns the Svix message id of the sent webhook.
 */
export async function sendWebhookEvent({
  appId,
  eventType,
  payload,
  eventId,
}: WebhookEventInput): Promise<string> {
  const svix = getSvixClient();

  const message = await svix.message.create(appId, {
    eventType,
    eventId: eventId ?? crypto.randomUUID(),
    payload: { type: eventType, ...payload },
  });

  return message.id;
}
