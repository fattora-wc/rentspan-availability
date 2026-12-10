import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isAvailable, json, syncOrders, validRange } from "../rental.server";

// GET /apps/rentspan/availability?start=YYYY-MM-DD&end=YYYY-MM-DD
// Date-first search: which rental products are free for the whole range.
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.public.appProxy(request);
  if (!admin || !session) return json({ error: "App not installed" }, 400);
  await syncOrders(admin, session.shop);
  const url = new URL(request.url);
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";
  const err = validRange(start, end);
  if (err) return json({ error: err }, 400);

  const rentals = await db.rentalProduct.findMany({
    where: { shop: session.shop },
  });
  if (!rentals.length) return json({ start, end, products: [] });

  const resp = await admin.graphql(
    `#graphql
    query Rentals($ids: [ID!]!) {
      nodes(ids: $ids) {
        ... on Product {
          id title handle status
          featuredImage { url altText }
          priceRangeV2 { minVariantPrice { amount currencyCode } }
        }
      }
    }`,
    {
      variables: {
        ids: rentals.map((r) => `gid://shopify/Product/${r.productId}`),
      },
    },
  );
  const { data } = await resp.json();
  const products = [];
  for (const node of data?.nodes || []) {
    if (!node || node.status !== "ACTIVE") continue;
    const pid = node.id.split("/").pop();
    const rental = rentals.find((r) => r.productId === pid)!;
    const free = await isAvailable(session.shop, pid, rental.units, start, end);
    products.push({
      id: pid,
      title: node.title,
      handle: node.handle,
      image: node.featuredImage?.url || null,
      pricePerDay: node.priceRangeV2.minVariantPrice.amount,
      currency: node.priceRangeV2.minVariantPrice.currencyCode,
      deposit: rental.deposit,
      available: free,
    });
  }
  return json({ start, end, products });
};
