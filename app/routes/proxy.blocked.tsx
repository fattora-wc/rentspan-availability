import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { bookedCounts, json, syncOrders } from "../rental.server";

// GET /apps/rentspan/blocked?product_id=123
// Days that are fully booked (for the calendar) + rental settings.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.public.appProxy(request);
  if (!admin || !session) return json({ error: "App not installed" }, 400);
  await syncOrders(admin, session.shop);
  const productId = new URL(request.url).searchParams.get("product_id") || "";
  const rental = await db.rentalProduct.findUnique({
    where: { shop_productId: { shop: session.shop, productId } },
  });
  if (!rental) return json({ rental: false });
  const counts = await bookedCounts(session.shop, productId);
  const blocked = Object.keys(counts)
    .filter((d) => counts[d] >= rental.units)
    .sort();
  return json({ rental: true, units: rental.units, deposit: rental.deposit, blocked });
};
