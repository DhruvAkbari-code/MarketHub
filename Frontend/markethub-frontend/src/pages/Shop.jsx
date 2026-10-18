import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import ProductCard from "../components/ProductCard";
import Terminal from "../components/Terminal";
import Typewriter from "../components/Typewriter";

const terminalLines = [
  { text: '$ markethub search "mechanical keyboard"', color: "white" },
  { text: "✔ 128 items found", color: "green" },
  { text: "✔ 42 verified vendors", color: "green" },
  { text: "$ markethub ship --fast", color: "white" },
  { text: "→ delivering to your desk...", color: "cyan" },
];

const steps = [
  { cmd: "register", title: "Create your account", text: "Sign up with your email or Google in seconds." },
  { cmd: "browse", title: "Find your gear", text: "Search by category, brand or vendor and compare specs." },
  { cmd: "deploy", title: "Get it delivered", text: "Order securely and track it all the way to your desk." },
];

const features = [
  { icon: "🧪", title: "Real specs", text: "Listings show the details devs actually care about." },
  { icon: "✅", title: "Verified vendors", text: "Every vendor is reviewed before they can sell." },
  { icon: "🔒", title: "Secure checkout", text: "Your payment is protected on every order." },
  { icon: "🚀", title: "Fast shipping", text: "Quick, trackable delivery on all orders." },
];

const perks = [
  "List products in minutes",
  "Reach thousands of developers",
  "Manage your own store",
];

const CATEGORY_ICONS = {
  laptops: "💻", laptop: "💻",
  keyboards: "⌨️", keyboard: "⌨️",
  mice: "🖱️", mouse: "🖱️",
  headphones: "🎧", audio: "🎧",
  circuits: "🔌", chips: "🔌",
  "rc-cars": "🏎️", rc: "🏎️",
  phones: "📱", phone: "📱",
  screens: "🖥️", monitors: "🖥️",
  stands: "📲", accessories: "📲",
};
const iconFor = (c) =>
  CATEGORY_ICONS[c.slug] || CATEGORY_ICONS[c.name?.toLowerCase()] || "🔌";

export default function Shop() {
  const nav = useNavigate();
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/products", { params: { limit: 100 } });
        setProducts(data);
      } catch (e) {
        setErr(errMsg(e));
      }
      setLoading(false);
    })();
    api.get("/categories").then((r) => setCats(r.data)).catch(() => {});
  }, []);

  // navigate to the products page with the query — the actual filtering lives there
  const goSearch = (e) => {
    e.preventDefault();
    const needle = q.trim();
    nav(needle ? `/products?q=${encodeURIComponent(needle)}` : "/products");
  };

  return (
    <>
      {/* HERO */}
      <section className="hero bg-grid">
        <span className="blob c anim-float" />
        <span className="blob v anim-float" />
        <div className="hero-inner">
          <div>
            <span className="pill"><i /> new drops every week</span>
            <h1>
              Gear up for your next{" "}
              <span style={{ display: "block", minHeight: "1.2em" }}>
                <Typewriter words={["laptop.", "keyboard.", "headphones.", "circuit.", "setup."]} />
              </span>
            </h1>
            <p className="lead">
              Market Hub is the marketplace made for developers. Everything a techie loves, from one place.
            </p>
            <form className="search-box" onSubmit={goSearch}>
              <span className="prompt">&gt;</span>
              <input
                placeholder="search mechanical keyboard..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn small" type="submit">Search</button>
            </form>
            <div className="row" style={{ marginTop: 24 }}>
              <Link to="/products" className="btn outline">Shop now</Link>
            </div>
          </div>
          <div className="terminal-wrap" style={{ position: "relative" }}>
            <Terminal lines={terminalLines} />
          </div>
        </div>
      </section>

      {/* TICKER */}
      {cats.length > 0 && (
        <div className="ticker">
          <div className="anim-marquee">
            {[...cats, ...cats].map((c, i) => (
              <span key={i}>{c.name}</span>
            ))}
          </div>
        </div>
      )}



      {/* FEATURED PRODUCTS */}
      <section className="section-wide section-tinted">
        <div className="section">
          <div className="between">
            <div>
              <p className="tag">// featured</p>
              <h2 style={{ marginTop: 8 }}>New drops</h2>
            </div>
            <Link to="/products" className="font-code" style={{ fontSize: 14 }}>view all →</Link>
          </div>
          <Alert error={err} />
          {loading ? (
            <div className="grid" style={{ marginTop: 40 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ "--i": i }} />
              ))}
            </div>
          ) : products.length === 0 ? (
            <p className="muted" style={{ marginTop: 24 }}>No products yet.</p>
          ) : (
            <div className="grid" style={{ marginTop: 40 }}>
              {products.slice(0, 4).map((p, i) => (
                <ProductCard key={p.id} p={p} i={i} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="section" id="how-it-works">
        <div className="section-centered">
          <p className="tag">// how_it_works</p>
          <h2 style={{ marginTop: 8 }}>Three commands to your setup</h2>
        </div>
        <div
          className="grid"
          style={{ marginTop: 48, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}
        >
          {steps.map((s, i) => (
            <div key={s.title} className="card" style={{ padding: 32 }}>
              <p className="font-code" style={{ fontSize: 14, color: "var(--emerald)", margin: 0 }}>
                0{i + 1} / {s.cmd}()
              </p>
              <h3 style={{ marginTop: 16, fontSize: 18 }}>{s.title}</h3>
              <p className="muted" style={{ marginTop: 8, lineHeight: 1.6, fontSize: 14 }}>
                {s.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="section-wide section-tinted" id="features">
        <div className="section">
          <div className="section-centered">
            <p className="tag">// why_us</p>
            <h2 style={{ marginTop: 8 }}>Built for developers</h2>
          </div>
          <div
            className="grid"
            style={{ marginTop: 48, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}
          >
            {features.map((f) => (
              <div key={f.title} className="card" style={{ padding: 24 }}>
                <div style={{ fontSize: 30 }}>{f.icon}</div>
                <h3 style={{ marginTop: 16, fontSize: 16 }}>{f.title}</h3>
                <p className="muted" style={{ marginTop: 8, fontSize: 14, lineHeight: 1.6 }}>
                  {f.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BECOME A VENDOR CTA */}
      <section className="section" id="sell">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 40,
            alignItems: "center",
            border: "1px solid rgba(52,211,153,.2)",
            background:
              "linear-gradient(135deg, rgba(52,211,153,.1) 0%, rgba(15,23,42,1) 50%, rgba(34,211,238,.1) 100%)",
            borderRadius: 24,
            padding: 48,
            overflow: "hidden",
          }}
        >
          <div>
            <p className="tag green">// for_sellers</p>
            <h2 style={{ marginTop: 8 }}>Got gear to sell?</h2>
            <p className="muted" style={{ marginTop: 12 }}>
              Become a Market Hub vendor and sell straight to developers.
            </p>
            <ul className="checklist">
              {perks.map((p) => <li key={p}>{p}</li>)}
            </ul>
            <Link
              to="/register-vendor"
              className="btn green"
              style={{ marginTop: 32 }}
            >
              Become a vendor
            </Link>
          </div>
          <pre
            className="font-code"
            style={{
              background: "rgba(2,6,23,.8)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              padding: 20,
              fontSize: 14,
              lineHeight: 1.7,
              color: "var(--text)",
              overflowX: "auto",
              margin: 0,
            }}
          >
{`const vendor = {
  store: "your_store",
  sells: ["keyboards", "mice"],
  status: "ready to ship",
};`}
          </pre>
        </div>
      </section>
    </>
  );
}