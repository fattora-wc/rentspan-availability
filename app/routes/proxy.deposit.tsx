import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { isAvailable, json, syncOrders, validRange } from "../rental.server";

// POST /apps/rentspan/deposit  { product_id, start, end }
// Re-checks availability, then returns the variant to add to the cart as the deposit line.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.public.appProxy(request);
  if (!admin || !session) return json({ error: "App not installed" }, 400);
  await syncOrders(admin, session.shop);
  const body = await request.json();
  const productId = String(body.product_id || "");
  const err = validRange(body.start, body.end);
  if (err) return json({ error: err }, 400);
  const rental = await db.rentalProduct.findUnique({
    where: { shop_productId: { shop: session.shop, productId } },
  });
  if (!rental) return json({ error: "Not a rental product" }, 404);
  if (!(await isAvailable(session.shop, productId, rental.units, body.start, body.end)))
    return json({ error: "Those dates were just booked. Pick other dates." }, 409);
  if (rental.deposit <= 0) return json({ variantId: null, amount: 0 });

  const existing = await db.depositProduct.findUnique({
    where: { shop_amount: { shop: session.shop, amount: rental.deposit } },
  });
  if (existing) return json({ variantId: existing.variantId, amount: rental.deposit });

  const amount = rental.deposit.toFixed(2);
  const created = await (
    await admin.graphql(
      `#graphql
      mutation($product: ProductCreateInput!) {
        productCreate(product: $product) {
          product { id variants(first: 1) { nodes { id } } }
          userErrors { field message }
        }
      }`,
      {
        variables: {
          product: {
            title: `Rental deposit (${amount})`,
            status: "ACTIVE",
            productType: "Rental deposit",
            tags: ["rentspan-deposit"],
          },
        },
      },
    )
  ).json();
  const product = created.data?.productCreate?.product;
  if (!product) return json({ error: "Could not create deposit product", detail: created }, 500);
  const variantId = product.variants.nodes[0].id;
  const upd = await (
    await admin.graphql(
      `#graphql
      mutation($pid: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkUpdate(productId: $pid, variants: $variants) {
          userErrors { field message }
        }
      }`,
      {
        variables: {
          pid: product.id,
          variants: [
            { id: variantId, price: amount, inventoryPolicy: "CONTINUE", taxable: false },
          ],
        },
      },
    )
  ).json();
  const pubs = await (
    await admin.graphql(`#graphql
      query { publications(first: 20) { nodes { id name } } }`)
  ).json();
  const online = pubs.data?.publications?.nodes?.find((p: { name: string }) =>
    /online store/i.test(p.name),
  );
  if (online) {
    await admin.graphql(
      `#graphql
      mutation($id: ID!, $input: [PublicationInput!]!) {
        publishablePublish(id: $id, input: $input) { userErrors { message } }
      }`,
      { variables: { id: product.id, input: [{ publicationId: online.id }] } },
    );
  }
  const vid = variantId.split("/").pop() as string;
  await db.depositProduct.create({
    data: {
      shop: session.shop,
      amount: rental.deposit,
      productId: product.id.split("/").pop() as string,
      variantId: vid,
    },
  });
  return json({ variantId: vid, amount: rental.deposit, errors: upd.data?.productVariantsBulkUpdate?.userErrors });
};
