import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import AuthLayout from "../components/AuthLayout";
import Field from "../components/Field";
import GoogleButton from "../components/GoogleButton";

export default function Register({ vendor = false }) {
  const [f, setF] = useState({
    email: "",
    username: "",
    password: "",
    phone: "",
    store_name: "",
    category: "",
    website: "",
    about: "",
  });
  const [cats, setCats] = useState([]);
  const [err, setErr] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!vendor) return;
    api
      .get("/categories")
      .then((r) => setCats(r.data))
      .catch(() => {});
  }, [vendor]);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);

    const body = {
      email: f.email,
      username: f.username,
      password: f.password,
    };
    if (f.phone) body.phone = f.phone;

    if (vendor) {
      body.store_name = f.store_name;
      body.category = f.category;
      body.about = f.about;
      if (f.website) body.website = f.website;
    }

    try {
      await api.post(
        vendor ? "/auth/register/vendor" : "/auth/register",
        body
      );
      setSuccess(true);
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(false);
  };

  /* ---------- success state ---------- */
  if (success) {
    return (
      <AuthLayout
        variant={vendor ? "vendor" : "register"}
        title="Check your email 📬"
        subtitle={
          vendor
            ? "Verify your email, then log in. Your store goes live once we approve your application."
            : "We sent a verification link to your inbox. Click it to activate your account."
        }
      >
        <Link
          to="/login"
          className={`${vendor ? "btn green" : "btn"} block`}
        >
          Go to login
        </Link>
      </AuthLayout>
    );
  }

  /* ---------- vendor form ---------- */
  if (vendor) {
    return (
      <AuthLayout
        variant="vendor"
        role="vendor"
        wide
        title="Create a vendor account"
        subtitle="Set up your login and tell us about your store."
      >
        <Alert error={err} />
        <form onSubmit={submit}>
          <p className="tag green">// account</p>
          <div className="form-grid">
            <Field
              label="username"
              required
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]+"
              title="Letters, numbers and underscores only"
              value={f.username}
              onChange={set("username")}
            />
            <Field
              label="phone (optional)"
              type="tel"
              value={f.phone}
              onChange={set("phone")}
            />
          </div>
          <Field
            label="email"
            type="email"
            required
            value={f.email}
            onChange={set("email")}
          />
          <Field
            label="password (min 8 characters)"
            type="password"
            required
            minLength={8}
            maxLength={72}
            value={f.password}
            onChange={set("password")}
          />

          <p className="tag green" style={{ marginTop: 18 }}>
            // store
          </p>
          <div className="form-grid">
            <Field
              label="store name"
              required
              minLength={2}
              value={f.store_name}
              onChange={set("store_name")}
            />
            <div className="field">
              <label>main category</label>
              {cats.length > 0 ? (
                <select
                  required
                  value={f.category}
                  onChange={set("category")}
                >
                  <option value="" disabled>
                    Select category
                  </option>
                  {cats.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  placeholder="e.g. Electronics"
                  value={f.category}
                  onChange={set("category")}
                />
              )}
            </div>
          </div>
          <Field
            label="website (optional)"
            type="url"
            value={f.website}
            onChange={set("website")}
          />
          <div className="field">
            <label>about your store (min 10 characters)</label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={f.about}
              onChange={set("about")}
            />
          </div>

          <button className="btn green block" disabled={busy}>
            {busy ? "Creating account..." : "Create vendor account"}
          </button>
        </form>

        <p
          className="muted"
          style={{ textAlign: "center", marginTop: 24, fontSize: 14 }}
        >
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </AuthLayout>
    );
  }

  /* ---------- customer form ---------- */
  return (
    <AuthLayout
      variant="register"
      role="customer"
      title="Create your account"
      subtitle="Join market_hub and get the best gear for your setup."
    >
      <Alert error={err} />
      <GoogleButton text="signup_with" onError={setErr} />
      <div className="divider">or</div>
      <form onSubmit={submit}>
        <Field
          label="username"
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_]+"
          title="Letters, numbers and underscores only"
          value={f.username}
          onChange={set("username")}
        />
        <Field
          label="email"
          type="email"
          required
          value={f.email}
          onChange={set("email")}
        />
        <Field
          label="phone (optional, 10 digits)"
          type="tel"
          value={f.phone}
          onChange={set("phone")}
        />
        <Field
          label="password (min 8 characters)"
          type="password"
          required
          minLength={8}
          maxLength={72}
          value={f.password}
          onChange={set("password")}
        />
        <button className="btn block" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
      </form>

      <p
        className="muted"
        style={{ textAlign: "center", marginTop: 22, fontSize: 14 }}
      >
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthLayout>
  );
}