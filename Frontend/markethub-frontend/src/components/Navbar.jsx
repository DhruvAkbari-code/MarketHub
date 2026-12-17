import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import api from "../api";

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => { setOpen(false); }, [loc.pathname]);

  useEffect(() => {
    if (!user) return setCount(0);
    const load = () => api.get("/cart").then((r) => setCount(r.data.total_items)).catch(() => {});
    load();
    window.addEventListener("cart-changed", load);
    return () => window.removeEventListener("cart-changed", load);
  }, [user]);

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link to="/" className="brand">
          <span className="c">&lt;/&gt;</span>market<span className="e">_</span>hub
        </Link>

        <button className={`burger ${open ? "open" : ""}`} onClick={() => setOpen(!open)} aria-label="Menu">
          <span /><span /><span />
        </button>

        <nav className={`nav-links ${open ? "open" : ""}`}>
          <NavLink to="/products">Shop</NavLink>

          {user && (
            <>
              <NavLink to="/wishlist">Wishlist</NavLink>
              <NavLink to="/cart">
                🛒 Cart{count > 0 && <span key={count} className="count">{count}</span>}
              </NavLink>
              <NavLink to="/orders">Orders</NavLink>

              {/* {(user.role === "support" || user.role === "admin") && (
                <NavLink to="/support/policies" style={{ color: "var(--emerald)" }}>
                  Policy Center
                </NavLink>
              )} */}

              <NavLink to="/support-chat" style={{ color: "var(--cyan)" }}>
                Support
              </NavLink>
            </>
          )}

          {user?.role === "vendor" && (
            <>
              <NavLink to="/vendor" end style={{ color: "var(--emerald)" }}>My store</NavLink>
              <NavLink to="/vendor/orders">Vendor orders</NavLink>
            </>
          )}
          {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}

          <span className="spacer" />

          {user ? (
            <>
              <NavLink to="/profile" className="user-link">
                {user.profile_picture ? (
                  <img
                    src={user.profile_picture}
                    alt=""
                    referrerPolicy="no-referrer"
                    style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover" }}
                  />
                ) : (
                  <span className="avatar">{user.username?.[0]?.toUpperCase()}</span>
                )}
                <span style={{ fontSize: 14 }}>{user.username}</span>
              </NavLink>
              <button className="btn outline small" onClick={() => { logout(); nav("/login"); }}>
                Log out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="btn small">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}