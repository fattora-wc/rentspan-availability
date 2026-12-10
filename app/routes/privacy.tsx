export default function Privacy() {
  return (
    <main style={{ maxWidth: 720, margin: "40px auto", padding: "0 20px", fontFamily: "system-ui, sans-serif", lineHeight: 1.6 }}>
      <h1>RentSpan Availability - Privacy Policy</h1>
      <p>Last updated: 10 December 2026</p>

      <h2>What the app stores</h2>
      <p>
        When a merchant installs RentSpan Availability, the app stores the shop domain and an access
        token issued by Shopify. When a rental order is paid, the app stores the order id, the order
        name, the rented product, and the rental start and end dates, so it can block those dates for
        other shoppers. Merchants can also block dates by hand, and those entries are stored the same way.
      </p>

      <h2>What the app does not store</h2>
      <p>
        The app does not store customer names, email addresses, phone numbers, shipping addresses or
        payment details. It does not sell or share data with third parties, and it does not use data
        for advertising.
      </p>

      <h2>Why the data is used</h2>
      <p>
        Only to show which rental dates are available and to keep the calendar and deposits correct
        for the merchant's own store.
      </p>

      <h2>Retention and deletion</h2>
      <p>
        Data is kept while the app is installed. When the app is uninstalled, Shopify sends a shop
        redaction request and the app deletes its stored bookings, rental settings and access tokens
        for that shop. A shopper who wants their data exported or erased can contact the merchant, who
        can use the same redaction flow, or contact us at the address below.
      </p>

      <h2>Contact</h2>
      <p>zemh7191@gmail.com</p>
    </main>
  );
}
