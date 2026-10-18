import { Link } from "react-router-dom";

const columns = [
  {
    title: "Shop",
    links: [
      ["All products", "/"],
      ["Wishlist", "/wishlist"],
      ["Cart", "/cart"],
    ],
  },
  {
    title: "Account",
    links: [
      ["Log in", "/login"],
      ["Sign up", "/register"],
      ["Orders", "/orders"],
      ["Profile", "/profile"],
    ],
  },
  {
    title: "Sell",
    links: [
      ["Become a vendor", "/register-vendor"],
      ["Vendor dashboard", "/vendor"],
    ],
  },
];

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer-grid">
        <div>
          <Link
            to="/"
            className="brand font-code"
            style={{ fontWeight: 700, fontSize: 18, color: "#fff", display: "flex", gap: 8, alignItems: "center" }}
          >
            <span style={{ color: "var(--cyan)" }}>&lt;/&gt;</span>
            market<span style={{ color: "var(--emerald)" }}>_</span>hub
          </Link>
          <p>
            Gear built for developers. Laptops, keyboards, circuits and everything on your desk.
          </p>
        </div>
        {columns.map((c) => (
          <div key={c.title}>
            <h4>{c.title}</h4>
            <ul>
              {c.links.map(([label, to]) => (
                <li key={label}><Link to={to}>{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="footer-bottom">
        © {new Date().getFullYear()} market_hub — built by devs, for devs
      </div>
    </footer>
  );
}