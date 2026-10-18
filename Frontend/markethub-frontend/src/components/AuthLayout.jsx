import { Link } from "react-router-dom";
import Terminal from "./Terminal";

const panels = {
  login: {
    tag: "// welcome_back",
    heading: "Your setup is waiting.",
    text: "Log in to track your orders, save your favorite gear and pick up right where you left off.",
    emojis: ["💻", "🎧"],
    lines: [
      { text: "$ markethub login", color: "white" },
      { text: "✔ secure connection", color: "green" },
      { text: "✔ loading your wishlist", color: "green" },
      { text: "→ welcome back, dev", color: "cyan" },
    ],
    points: [],
  },
  register: {
    tag: "// join_the_hub",
    heading: "Build the setup you've always wanted.",
    text: "Create a free account for keyboards, laptops, circuits and everything a developer loves.",
    emojis: ["⌨️", "🖱️"],
    lines: [
      { text: "$ markethub register", color: "white" },
      { text: "→ creating your account...", color: "cyan" },
      { text: "✔ welcome to market_hub", color: "green" },
    ],
    points: ["Save your favorite gear", "Track every order", "Get notified on new drops"],
  },
  vendor: {
    tag: "// for_sellers",
    heading: "Turn your gear into a store.",
    text: "Sell straight to thousands of developers. Tell us about your store and we'll handle the rest.",
    emojis: ["🔌", "🏎️"],
    lines: [
      { text: "$ markethub vendor --apply", color: "white" },
      { text: "✔ store details received", color: "green" },
      { text: "→ ready to start selling", color: "cyan" },
    ],
    points: ["List products in minutes", "Reach developers worldwide", "Manage your own store"],
  },
};

export default function AuthLayout({ variant = "login", title, subtitle, role, children }) {
  const p = panels[variant];
  return (
    <div className="auth">
      <section className="auth-side bg-grid">
        <span className="blob c anim-float" />
        <span className="blob v anim-float" />
        <span className="ring" />
        <div>
          <p className={`tag ${variant === "vendor" ? "green" : ""}`}>{p.tag}</p>
          <h2>{p.heading}</h2>
          <p className="muted" style={{ fontSize: 15 }}>{p.text}</p>
          {p.points.length > 0 && (
            <ul className="checklist">{p.points.map((x) => <li key={x}>{x}</li>)}</ul>
          )}
          <div style={{ marginTop: 40 }}>
            <Terminal lines={p.lines} emojis={p.emojis} />
          </div>
        </div>
      </section>

      <section className="auth-main">
        <div className="page">
          <h1>{title}</h1>
          <p className="muted" style={{ margin: "0 0 24px", fontSize: 14 }}>{subtitle}</p>
          {role && (
            <div className="role-switch">
              {role === "customer" ? <span className="on">Customer</span> : <Link to="/register">Customer</Link>}
              {role === "vendor" ? <span className="on green">Vendor</span> : <Link to="/register-vendor">Vendor</Link>}
            </div>
          )}
          {children}
        </div>
      </section>
    </div>
  );
}