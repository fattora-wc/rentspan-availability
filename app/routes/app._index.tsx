import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { syncOrders, today, validRange } from "../rental.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  await syncOrders(admin, session.shop, true);
  const resp = await admin.graphql(`#graphql
    query { products(first: 50) {
      nodes { id title status priceRangeV2 { minVariantPrice { amount currencyCode } } } } }`);
  const { data } = await resp.json();
  const rentals = await db.rentalProduct.findMany({ where: { shop: session.shop } });
  const bookings = await db.booking.findMany({
    where: { shop: session.shop },
    orderBy: { startDate: "asc" },
  });
  const products = (data?.products?.nodes || [])
    .filter((p: { title: string }) => !p.title.startsWith("Rental deposit"))
    .map((p: { id: string; title: string; priceRangeV2: { minVariantPrice: { amount: string; currencyCode: string } } }) => {
      const id = p.id.split("/").pop() as string;
      const r = rentals.find((x) => x.productId === id);
      return {
        id,
        title: p.title,
        price: p.priceRangeV2.minVariantPrice.amount,
        currency: p.priceRangeV2.minVariantPrice.currencyCode,
        enabled: !!r,
        units: r?.units ?? 1,
        deposit: r?.deposit ?? 0,
      };
    });
  const titles: Record<string, string> = {};
  for (const p of products) titles[p.id] = p.title;
  return { products, bookings, titles, today: today() };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const intent = String(form.get("intent"));
  const shop = session.shop;
  if (intent === "saveall") {
    const ids = new Set<string>();
    for (const k of form.keys()) {
      const m = /^units_(.+)$/.exec(k);
      if (m) ids.add(m[1]);
    }
    for (const productId of ids) {
      if (form.get(`enabled_${productId}`) === "on") {
        const units = Math.max(1, parseInt(String(form.get(`units_${productId}`)), 10) || 1);
        const deposit = Math.max(0, parseFloat(String(form.get(`deposit_${productId}`))) || 0);
        await db.rentalProduct.upsert({
          where: { shop_productId: { shop, productId } },
          create: { shop, productId, units, deposit },
          update: { units, deposit },
        });
      } else {
        await db.rentalProduct.deleteMany({ where: { shop, productId } });
      }
    }
  } else if (intent === "save") {
    const productId = String(form.get("productId"));
    if (form.get("enabled") === "on") {
      const units = Math.max(1, parseInt(String(form.get("units")), 10) || 1);
      const deposit = Math.max(0, parseFloat(String(form.get("deposit"))) || 0);
      await db.rentalProduct.upsert({
        where: { shop_productId: { shop, productId } },
        create: { shop, productId, units, deposit },
        update: { units, deposit },
      });
    } else {
      await db.rentalProduct.deleteMany({ where: { shop, productId } });
    }
  } else if (intent === "block") {
    const start = String(form.get("start"));
    const end = String(form.get("end"));
    if (!validRange(start, end))
      await db.booking.create({
        data: { shop, productId: String(form.get("productId")), startDate: start, endDate: end, note: String(form.get("note") || "Manual block") },
      });
  } else if (intent === "cancel") {
    await db.booking.updateMany({
      where: { shop, id: parseInt(String(form.get("id")), 10) },
      data: { status: "cancelled" },
    });
  }
  return null;
};

export default function Index() {
  const { products, bookings, titles, today } = useLoaderData<typeof loader>();
  type P = (typeof products)[number];
  const enabled = products.filter((p: P) => p.enabled);
  return (
    <s-page heading="RentSpan Availability">
      <s-section heading="1. Choose rental products">
        <s-paragraph>
          Tick the products you rent out. Price is per day. Units is how many you own;
          the deposit is charged once at checkout as a separate line.
        </s-paragraph>
        <Form method="post">
          <input type="hidden" name="intent" value="saveall" />
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th>Rental</th><th>Product</th><th>Per day</th><th>Units</th><th>Deposit</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p: P) => (
                <tr key={p.id}>
                  <td><input type="checkbox" name={`enabled_${p.id}`} defaultChecked={p.enabled} /></td>
                  <td>{p.title}</td>
                  <td>{p.price} {p.currency}</td>
                  <td><input type="number" name={`units_${p.id}`} min={1} defaultValue={p.units} style={{ width: 60 }} /></td>
                  <td><input type="number" name={`deposit_${p.id}`} min={0} step="0.01" defaultValue={p.deposit} style={{ width: 90 }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p><button type="submit">Save rental settings</button></p>
        </Form>
      </s-section>

      <s-section heading="2. Bookings and blocked dates">
        <s-paragraph>
          Paid orders add a booking automatically. Block dates by hand for offline bookings or maintenance.
        </s-paragraph>
        {enabled.length > 0 && (
          <Form method="post" style={{ marginBottom: 12 }}>
            <input type="hidden" name="intent" value="block" />
            <select name="productId">
              {enabled.map((p: P) => (<option key={p.id} value={p.id}>{p.title}</option>))}
            </select>{" "}
            <input type="date" name="start" min={today} required />{" "}
            <input type="date" name="end" min={today} required />{" "}
            <input type="text" name="note" placeholder="Note (optional)" />{" "}
            <button type="submit">Block dates</button>
          </Form>
        )}
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}><th>Product</th><th>From</th><th>To</th><th>Source</th><th>Status</th><th></th></tr>
          </thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td>{titles[b.productId] || b.productId}</td>
                <td>{b.startDate}</td>
                <td>{b.endDate}</td>
                <td>{b.orderName || b.note || "Manual"}</td>
                <td>{b.status}</td>
                <td>
                  {b.status === "active" && (
                    <Form method="post">
                      <input type="hidden" name="intent" value="cancel" />
                      <input type="hidden" name="id" value={b.id} />
                      <button type="submit">Release</button>
                    </Form>
                  )}
                </td>
              </tr>
            ))}
            {bookings.length === 0 && (<tr><td colSpan={6}>No bookings yet.</td></tr>)}
          </tbody>
        </table>
      </s-section>

      <s-section heading="3. Add to your storefront">
        <s-paragraph>
          In the theme editor add the app block "Rental date search" to any page, and
          "Rental booking calendar" to the product page template.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
