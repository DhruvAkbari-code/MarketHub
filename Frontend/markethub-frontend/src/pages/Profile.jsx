import { useEffect, useState } from "react";
import { useAuth } from "../AuthContext";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";
import VendorPolicies from "./VendorPolicies";

const EMPTY = {
  label: "Home",
  full_name: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  is_default: false,
};

const pick = (a) => ({
  label: a.label,
  full_name: a.full_name,
  phone: a.phone,
  line1: a.line1,
  line2: a.line2 || "",
  city: a.city,
  state: a.state,
  postal_code: a.postal_code,
  is_default: a.is_default,
});

/* ============================================================
   Avatar
   ============================================================ */

function BigAvatar({ user }) {
  if (user.profile_picture) {
    return (
      <img
        className="avatar-lg"
        src={user.profile_picture}
        alt=""
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span className="avatar-lg">
      {user.username?.[0]?.toUpperCase() || "?"}
    </span>
  );
}

/* ============================================================
   Personal details
   ============================================================ */

function PersonalDetails({ user }) {
  const { reload } = useAuth();
  const [f, setF] = useState({ username: user.username, phone: user.phone || "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);

  const setPhone = (e) => {
    setOk("");
    setF({ ...f, phone: e.target.value.replace(/\D/g, "").slice(0, 10) });
  };

  const save = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    if (f.phone && f.phone.length !== 10) {
      setErr("Phone number must be exactly 10 digits");
      return;
    }
    setSaving(true);
    try {
      await api.patch("/user/me", { username: f.username, phone: f.phone || null });
      await reload();
      setOk("Changes saved.");
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setSaving(false);
  };

  return (
    <form className="card" onSubmit={save}>
      <p className="tag">// personal_details</p>
      <Alert error={err} ok={ok} />
      <div className="form-grid">
        <Field
          label="Username"
          required
          minLength={3}
          maxLength={30}
          pattern="[A-Za-z0-9_]+"
          title="Letters, numbers and underscores only"
          value={f.username}
          onChange={(e) => setF({ ...f, username: e.target.value })}
        />
        <div className="field">
          <label>Phone (10 digits)</label>
          <input
            type="tel"
            inputMode="numeric"
            placeholder="9876543210"
            value={f.phone}
            onChange={setPhone}
            maxLength={10}
          />
        </div>
      </div>
      <div className="field">
        <label>Email (cannot be changed)</label>
        <input
          value={user.email}
          disabled
          style={{ opacity: 0.6, cursor: "not-allowed" }}
        />
      </div>
      <button className="btn" disabled={saving}>
        {saving ? "Saving..." : "Save changes"}
      </button>
    </form>
  );
}

/* ============================================================
   Store details — vendors only
   Read-only view of the vendor's store: name, email, description,
   plus category / website / status from /vendor/profile.
   ============================================================ */

function StoreDetails() {
  const { user, vendorProfile, vendorProfileError, reload } = useAuth();

  if (!vendorProfile) {
    if (vendorProfileError) {
      return (
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <p className="muted" style={{ marginBottom: 16 }}>
            Could not load your store info.
            <br />
            <span className="font-code" style={{ fontSize: 12 }}>
              {vendorProfileError}
            </span>
          </p>
          <button className="btn outline" onClick={reload}>
            Retry
          </button>
        </div>
      );
    }
    return (
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <p className="muted" style={{ margin: 0 }}>Loading store info...</p>
      </div>
    );
  }

  const statusCls =
    vendorProfile.status === "approved"
      ? "green"
      : vendorProfile.status === "rejected"
      ? "off"
      : "warn";

  const applied = vendorProfile.created_at
    ? new Date(vendorProfile.created_at).toLocaleString()
    : "—";
  const approved = vendorProfile.approved_at
    ? new Date(vendorProfile.approved_at).toLocaleString()
    : null;
  const rejected = vendorProfile.rejected_at
    ? new Date(vendorProfile.rejected_at).toLocaleString()
    : null;

  return (
    <div className="card">
      <p className="tag green">// my_store</p>

      <div className="form-grid">
        <div className="field">
          <label>Store name</label>
          <input value={vendorProfile.store_name || ""} disabled />
        </div>
        <div className="field">
          <label>Email</label>
          <input value={user?.email || ""} disabled />
        </div>
      </div>

      <div className="field">
        <label>Description</label>
        <textarea
          rows={3}
          value={vendorProfile.about || ""}
          disabled
          style={{ resize: "none", opacity: 0.9 }}
        />
      </div>

      <div className="form-grid">
        <div className="field">
          <label>Category</label>
          <input value={vendorProfile.category || "—"} disabled />
        </div>
        <div className="field">
          <label>Website</label>
          <input value={vendorProfile.website || "—"} disabled />
        </div>
      </div>

      <div
        className="row"
        style={{ alignItems: "center", gap: 10, marginTop: 4 }}
      >
        <span className="muted" style={{ fontSize: 13 }}>Status</span>
        <span
          className={`badge ${statusCls}`}
          style={{ textTransform: "capitalize" }}
        >
          {vendorProfile.status}
        </span>
        <span className="font-code muted" style={{ fontSize: 11 }}>
          applied {applied}
          {approved && ` · approved ${approved}`}
          {rejected && ` · rejected ${rejected}`}
        </span>
      </div>

      {vendorProfile.status === "rejected" &&
        vendorProfile.rejection_reason && (
          <p
            className="font-code"
            style={{
              fontSize: 12,
              color: "var(--danger)",
              marginTop: 12,
              marginBottom: 0,
            }}
          >
            reason: {vendorProfile.rejection_reason}
          </p>
        )}

      {vendorProfile.status === "pending" && (
        <p
          className="muted"
          style={{ fontSize: 13, marginTop: 12, marginBottom: 0 }}
        >
          Your store is awaiting admin approval. You can create and edit
          products once you're approved.
        </p>
      )}
    </div>
  );
}

/* ============================================================
   Password
   ============================================================ */

function ChangePassword() {
  const [f, setF] = useState({
    current_password: "",
    new_password: "",
    confirm: "",
  });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    if (f.new_password !== f.confirm) {
      setErr("New passwords do not match");
      return;
    }
    setSaving(true);
    try {
      await api.post("/user/change-password", {
        current_password: f.current_password,
        new_password: f.new_password,
      });
      setF({ current_password: "", new_password: "", confirm: "" });
      setOk("Password updated.");
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setSaving(false);
  };

  return (
    <form className="card" onSubmit={save}>
      <p className="tag">// change_password</p>
      <Alert error={err} ok={ok} />
      <Field
        label="Current password"
        type="password"
        required
        value={f.current_password}
        onChange={(e) => setF({ ...f, current_password: e.target.value })}
      />
      <Field
        label="New password (min 8 characters)"
        type="password"
        required
        minLength={8}
        maxLength={72}
        value={f.new_password}
        onChange={(e) => setF({ ...f, new_password: e.target.value })}
      />
      <Field
        label="Confirm new password"
        type="password"
        required
        minLength={8}
        maxLength={72}
        value={f.confirm}
        onChange={(e) => setF({ ...f, confirm: e.target.value })}
      />
      <button className="btn" disabled={saving}>
        {saving ? "Updating..." : "Update password"}
      </button>
    </form>
  );
}

/* ============================================================
   Addresses
   ============================================================ */

function AddressBook() {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | "new" | id
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get("/user/addresses");
      setList(data);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setDigits = (k, max) => (e) =>
    setF({ ...f, [k]: e.target.value.replace(/\D/g, "").slice(0, max) });

  const openNew = () => {
    setErr("");
    setOk("");
    setF({ ...EMPTY, is_default: list.length === 0 });
    setEditing("new");
  };
  const openEdit = (a) => {
    setErr("");
    setOk("");
    setF(pick(a));
    setEditing(a.id);
  };
  const close = () => {
    setEditing(null);
    setF(EMPTY);
  };

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    setSaving(true);
    try {
      const body = { ...f, line2: f.line2 || null };
      if (editing === "new") await api.post("/user/addresses", body);
      else await api.put(`/user/addresses/${editing}`, body);
      close();
      await load();
      setOk("Address saved.");
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setSaving(false);
  };

  const makeDefault = async (a) => {
    setErr("");
    try {
      await api.put(`/user/addresses/${a.id}`, {
        ...pick(a),
        line2: a.line2 || null,
        is_default: true,
      });
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  const remove = async (a) => {
    if (!confirm("Remove this address?")) return;
    try {
      await api.delete(`/user/addresses/${a.id}`);
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  if (loading) return <p className="muted">Loading...</p>;

  if (editing) {
    return (
      <form className="card" onSubmit={submit}>
        <p className="tag">
          {editing === "new" ? "// add_address" : "// edit_address"}
        </p>
        <Alert error={err} />
        <div className="form-grid">
          <Field
            label="Label (Home, Office...)"
            required
            maxLength={30}
            value={f.label}
            onChange={set("label")}
          />
          <Field
            label="Full name"
            required
            minLength={2}
            maxLength={100}
            value={f.full_name}
            onChange={set("full_name")}
          />
        </div>
        <div className="field">
          <label>Phone (10 digits)</label>
          <input
            type="tel"
            inputMode="numeric"
            required
            minLength={10}
            maxLength={10}
            value={f.phone}
            onChange={setDigits("phone", 10)}
          />
        </div>
        <Field
          label="Address line 1"
          required
          minLength={3}
          maxLength={150}
          value={f.line1}
          onChange={set("line1")}
        />
        <Field
          label="Address line 2 (optional)"
          maxLength={150}
          value={f.line2}
          onChange={set("line2")}
        />
        <div className="form-grid three">
          <Field label="City" required value={f.city} onChange={set("city")} />
          <Field label="State" required value={f.state} onChange={set("state")} />
          <div className="field">
            <label>Postal code (6 digits)</label>
            <input
              inputMode="numeric"
              required
              minLength={6}
              maxLength={6}
              value={f.postal_code}
              onChange={setDigits("postal_code", 6)}
            />
          </div>
        </div>
        <label
          className="row"
          style={{ marginBottom: 14, fontFamily: "var(--code)", fontSize: 12 }}
        >
          <input
            type="checkbox"
            checked={f.is_default}
            onChange={(e) => setF({ ...f, is_default: e.target.checked })}
          />
          Use as my default address
        </label>
        <div className="row">
          <button className="btn" disabled={saving}>
            {saving ? "Saving..." : "Save address"}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="stack">
      <Alert error={err} ok={ok} />
      <div className="between">
        <p className="tag" style={{ margin: 0 }}>
          // addresses ({list.length}/10)
        </p>
        <button
          className="btn"
          onClick={openNew}
          disabled={list.length >= 10}
        >
          + Add address
        </button>
      </div>

      {list.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: 40 }}>
          <p className="muted font-code">No addresses yet. Add your first one.</p>
        </div>
      ) : (
        <div className="address-grid">
          {list.map((a) => (
            <div
              key={a.id}
              className={`address-card ${a.is_default ? "default" : ""}`}
            >
              <div className="between">
                <strong>{a.label}</strong>
                {a.is_default && <span className="badge">default</span>}
              </div>
              <div style={{ marginTop: 8 }}>{a.full_name}</div>
              <div className="muted">
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ""}
              </div>
              <div className="muted">
                {a.city}, {a.state} {a.postal_code}
              </div>
              <div
                className="font-code muted"
                style={{ marginTop: 6, fontSize: 12 }}
              >
                {a.phone}
              </div>
              <div
                className="row font-code"
                style={{ marginTop: 14, gap: 14, fontSize: 12 }}
              >
                <button
                  type="button"
                  className="link-like"
                  onClick={() => openEdit(a)}
                >
                  edit
                </button>
                {!a.is_default && (
                  <button
                    type="button"
                    className="link-like"
                    onClick={() => makeDefault(a)}
                    style={{ color: "var(--emerald)" }}
                  >
                    make default
                  </button>
                )}
                <button
                  type="button"
                  className="link-like"
                  onClick={() => remove(a)}
                  style={{ color: "var(--danger)" }}
                >
                  remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Page shell
   ============================================================ */

export default function Profile() {
  const { user } = useAuth();
  const [tab, setTab] = useState("details");

  if (!user) return <p className="muted">Loading...</p>;

  const isVendor = user.role === "vendor";

  const tabs = [
    { id: "details", label: "Personal details", icon: "👤" },
    { id: "addresses", label: "Addresses", icon: "📍" },
    { id: "security", label: "Password", icon: "🔒" },
    ...(isVendor
      ? [
          { id: "store", label: "My store", icon: "🏪" },
          // { id: "policies", label: "Policies", icon: "📄" },
        ]
      : []),
  ];

  return (
    <>
      <header className="profile-header bg-grid">
        <div className="profile-header-inner">
          <BigAvatar user={user} />
          <div>
            <p className="tag">// account</p>
            <h1 style={{ margin: "4px 0 6px" }}>{user.username}</h1>
            <p
              className="font-code muted"
              style={{ margin: 0, fontSize: 13 }}
            >
              {user.email}
            </p>
            <div className="row" style={{ marginTop: 10 }}>
              <span className="badge">{user.role}</span>
              <span
                className={`badge ${user.email_verified ? "green" : "warn"}`}
              >
                {user.email_verified
                  ? "✔ email verified"
                  : "email not verified"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="profile-layout">
        <nav className="side-nav">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`side-nav-item ${tab === t.id ? "on" : ""}`}
              onClick={() => setTab(t.id)}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <div>
          {tab === "details" && <PersonalDetails user={user} />}
          {tab === "addresses" && <AddressBook />}
          {tab === "security" && <ChangePassword />}
          {tab === "store" && isVendor && <StoreDetails />}
          {tab === "policies" && isVendor && <VendorPolicies />}
        </div>
      </div>
    </>
  );
}