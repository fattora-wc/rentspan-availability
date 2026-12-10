import db from "./db.server";

const DAY = 86400000;
export const MAX_DAYS = 60;

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let d = new Date(start + "T00:00:00Z").getTime();
  const e = new Date(end + "T00:00:00Z").getTime();
  while (d <= e && out.length <= 400) {
    out.push(new Date(d).toISOString().slice(0, 10));
    d += DAY;
  }
  return out;
}

export function validRange(start: string, end: string): string | null {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(start) || !re.test(end)) return "Invalid dates";
  if (end < start) return "End date is before start date";
  if (start < today()) return "Start date is in the past";
  if (daysBetween(start, end).length > MAX_DAYS)
    return `Maximum rental length is ${MAX_DAYS} days`;
  return null;
}

/** Days -> number of active bookings covering that day, for one product. */
export async function bookedCounts(
  shop: string,
  productId: string,
): Promise<Record<string, number>> {
  const bookings = await db.booking.findMany({
    where: { shop, productId, status: "active", endDate: { gte: today() } },
  });
  const counts: Record<string, number> = {};
  for (const b of bookings)
    for (const day of daysBetween(b.startDate, b.endDate))
      counts[day] = (counts[day] || 0) + 1;
  return counts;
}

export async function isAvailable(
  shop: string,
  productId: string,
  units: number,
  start: string,
  end: string,
): Promise<boolean> {
  const counts = await bookedCounts(shop, productId);
  return daysBetween(start, end).every((d) => (counts[d] || 0) < units);
}

export function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

type AdminClient = { graphql: (q: string, o?: { variables?: Record<string, unknown> }) => Promise<Response> };
const lastSync = new Map<string, number>();

/**
 * Turns orders that contain rental line items into bookings. Reads orders through the
 * Admin API (no customer data requested), so no protected customer data approval is needed.
 * Cancelled orders release their dates. Throttled to one sync per shop per 5 seconds.
 */
export async function syncOrders(admin: AdminClient, shop: string, force = false) {
  const now = Date.now();
  if (!force && now - (lastSync.get(shop) || 0) < 5000) return;
  lastSync.set(shop, now);
  const resp = await admin.graphql(`#graphql
    query RecentOrders {
      orders(first: 100, sortKey: CREATED_AT, reverse: true) {
        nodes {
          id name cancelledAt
          lineItems(first: 50) {
            nodes { product { id } customAttributes { key value } }
          }
        }
      }
    }`);
  const { data } = await resp.json();
  for (const o of data?.orders?.nodes || []) {
    const orderId = o.id.split("/").pop() as string;
    for (const li of o.lineItems.nodes) {
      const start = li.customAttributes.find((a: { key: string }) => a.key === "Rental start")?.value;
      const end = li.customAttributes.find((a: { key: string }) => a.key === "Rental end")?.value;
      if (!start || !end || !li.product) continue;
      const productId = li.product.id.split("/").pop() as string;
      const existing = await db.booking.findFirst({ where: { shop, orderId, productId, startDate: start } });
      if (!existing) {
        if (!o.cancelledAt)
          await db.booking.create({
            data: { shop, productId, startDate: start, endDate: end, orderId, orderName: o.name },
          });
      } else if (o.cancelledAt && existing.status === "active") {
        await db.booking.update({ where: { id: existing.id }, data: { status: "cancelled" } });
      }
    }
  }
}
