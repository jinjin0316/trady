import { ensureCustomerApplication, sendWebhookEvent } from "./webhooks.ts";

// Sends one key event to Svix, so you can check the integration end to end.
const application = await ensureCustomerApplication(
  "demo-user",
  "TRADY demo user"
);

const messageId = await sendWebhookEvent({
  appId: application.id,
  eventType: "listing.created",
  payload: {
    listingId: "listing_demo",
    title: "Demo account listing",
    price: 120000,
  },
});

console.log(
  `Svix accepted webhook message ${messageId} for application ${application.id}.`
);
