import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

// Mandatory compliance webhooks for App Store apps.
// customers/data_request: a shopper asked the merchant for their data.
// customers/redact:      a shopper asked to be erased.
// shop/redact:           the shop uninstalled and its data must be erased.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  if (topic === "CUSTOMERS_DATA_REQUEST") {
    // The app stores no customer profile data. Bookings reference an order id
    // and the rental dates only, so there is nothing to export beyond what the
    // merchant already sees in the app's admin page.
    console.log("data_request: no stored customer profile data for", shop);
  }

  if (topic === "CUSTOMERS_REDACT") {
    const customerId = (payload as { customer?: { id?: number } })?.customer?.id;
    console.log("customers/redact for", shop, "customer", customerId ?? "unknown");
    // Bookings keep the order id, not the customer. Nothing to erase here.
  }

  if (topic === "SHOP_REDACT") {
    await db.booking.deleteMany({ where: { shop } });
    await db.rentalProduct.deleteMany({ where: { shop } });
    await db.session.deleteMany({ where: { shop } });
    console.log("shop/redact: erased app data for", shop);
  }

  return new Response();
};
