import { useEffect, useMemo, useState } from "react";
import api, { errMsg, money, when } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

/* ============================================================
   CATEGORIES
   - Form on top (max-width), list below (scrollable)
   - Tree view: root categories, children indented with └ + sub badge
   ============================================================ */

function Categories() {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ name: "", description: "", parent_id: "" });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .get("/categories")
      .then((r) => setList(r.data))
      .catch((e) => setErr(errMsg(e)));

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    setBusy(true);
    try {
      await api.post("/categories", {
        name: f.name,
        description: f.description || null,
        parent_id: f.parent_id || null,
      });
      setF({ name: "", description: "", parent_id: "" });
      setOk("Category created.");
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(false);
  };

  const remove = async (c) => {
    const childCount = list.filter((x) => x.parent_id === c.id).length;
    const msg = childCount
      ? `"${c.name}" has ${childCount} sub-categor${
          childCount === 1 ? "y" : "ies"
        }. Deleting it may orphan them. Continue?`
      : `Delete "${c.name}"?`;
    if (!confirm(msg)) return;
    try {
      await api.delete(`/categories/${c.id}`);
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  const roots = useMemo(() => list.filter((c) => !c.parent_id), [list]);
  const childrenOf = (id) => list.filter((c) => c.parent_id === id);

  return (
    <div className="stack">
      <form className="card" onSubmit={create} style={{ maxWidth: 560 }}>
        <h3>New category</h3>
        <Alert error={err} ok={ok} />
        <Field
          label="Name"
          required
          value={f.name}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
        <Field
          label="Description"
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
        />
        <div className="field">
          <label>Parent category (optional)</label>
          <select
            value={f.parent_id}
            onChange={(e) => setF({ ...f, parent_id: e.target.value })}
          >
            <option value="">None (top level)</option>
            {roots.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn" disabled={busy}>
          {busy ? "Creating..." : "Create"}
        </button>
      </form>

      <div className="card">
        <div className="between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>All categories</h3>
          <span className="font-code muted" style={{ fontSize: 12 }}>
            {roots.length} top-level · {list.length} total
          </span>
        </div>

        {list.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No categories yet.
          </p>
        ) : (
          <div style={{ maxHeight: 520, overflowY: "auto", paddingRight: 4 }}>
            {roots.map((root) => {
              const kids = childrenOf(root.id);
              return (
                <div
                  key={root.id}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ color: "var(--white)" }}>
                        {root.name}
                      </strong>
                      <div
                        className="font-code muted"
                        style={{ fontSize: 11, marginTop: 2 }}
                      >
                        /{root.slug}
                      </div>
                    </div>
                    <button
                      className="btn danger small"
                      onClick={() => remove(root)}
                    >
                      Delete
                    </button>
                  </div>

                  {kids.length > 0 && (
                    <div style={{ marginTop: 8, paddingLeft: 20 }}>
                      {kids.map((child) => (
                        <div
                          key={child.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "6px 0",
                            borderTop: "1px dashed var(--border)",
                          }}
                        >
                          <div
                            style={{
                              minWidth: 0,
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <span
                              className="font-code muted"
                              style={{ fontSize: 12 }}
                            >
                              └
                            </span>
                            <span style={{ fontSize: 14 }}>{child.name}</span>
                            <span
                              className="badge"
                              style={{ fontSize: 10, padding: "1px 8px" }}
                            >
                              sub
                            </span>
                          </div>
                          <button
                            className="btn danger small"
                            onClick={() => remove(child)}
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   COUPONS
   ============================================================ */

function Coupons() {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ code: "", discount_percent: 10 });
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .get("/coupons")
      .then((r) => setList(r.data))
      .catch((e) => setErr(errMsg(e)));

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    setBusy(true);
    try {
      await api.post("/coupons", {
        code: f.code,
        discount_percent: Number(f.discount_percent),
      });
      setF({ code: "", discount_percent: 10 });
      setOk("Coupon created.");
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(false);
  };

  const deactivate = async (c) => {
    try {
      await api.patch(`/coupons/${c.coupon_id}/deactivate`);
      load();
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  return (
    <div className="stack">
      <form className="card" onSubmit={create} style={{ maxWidth: 560 }}>
        <h3>New coupon</h3>
        <Alert error={err} ok={ok} />
        <Field
          label="Code (letters, numbers, - and _)"
          required
          minLength={3}
          maxLength={30}
          value={f.code}
          onChange={(e) => setF({ ...f, code: e.target.value })}
        />
        <Field
          label="Discount %"
          type="number"
          min="1"
          max="100"
          required
          value={f.discount_percent}
          onChange={(e) => setF({ ...f, discount_percent: e.target.value })}
        />
        <button className="btn" disabled={busy}>
          {busy ? "Creating..." : "Create"}
        </button>
      </form>

      <div className="card">
        <div className="between" style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>All coupons</h3>
          <span className="font-code muted" style={{ fontSize: 12 }}>
            {list.length} total
          </span>
        </div>
        {list.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No coupons yet.
          </p>
        ) : (
          <div style={{ maxHeight: 520, overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}></th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.coupon_id}>
                    <td>
                      <strong>{c.code}</strong>
                    </td>
                    <td>{c.discount_percent}%</td>
                    <td>
                      <span className={`badge ${c.is_active ? "" : "off"}`}>
                        {c.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {c.is_active && (
                        <button
                          className="btn danger small"
                          onClick={() => deactivate(c)}
                        >
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   VENDORS — approve / reject
   Backend enum values are lowercase: pending / approved / rejected
   ============================================================ */

const VENDOR_FILTERS = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["", "All"],
];

function vendorStatusBadge(s) {
  const cls =
    s === "approved" ? "PAID" : s === "rejected" ? "CANCELLED" : "PENDING_PAYMENT";
  const label = s ? s.charAt(0).toUpperCase() + s.slice(1) : "Unknown";
  return <span className={`badge ${cls}`}>{label}</span>;
}

function Vendors() {
  const [filter, setFilter] = useState("pending");
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = async () => {
    setErr("");
    try {
      const { data } = await api.get("/admin/vendors", {
        params: filter ? { status: filter } : {},
      });
      setList(data);
    } catch (e) {
      setErr(errMsg(e));
      setList([]);
    }
  };

  useEffect(() => {
    setList(null);
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const act = async (v, action) => {
    setErr("");
    setOk("");
    setBusyId(v.user_id);
    try {
      if (action === "approve") {
        await api.patch(`/admin/vendors/${v.user_id}/approve`);
        setOk(`${v.store_name} approved.`);
      } else {
        const reason = prompt(
          `Reason for rejecting ${v.store_name}? (optional)`,
          ""
        );
        if (reason === null) {
          setBusyId(null);
          return;
        }
        await api.patch(`/admin/vendors/${v.user_id}/reject`, null, {
          params: reason ? { reason } : {},
        });
        setOk(`${v.store_name} rejected.`);
      }
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusyId(null);
  };

  return (
    <>
      <Alert error={err} ok={ok} />

      <div className="chips">
        {VENDOR_FILTERS.map(([v, label]) => (
          <button
            key={v || "all"}
            className={`chip ${filter === v ? "on" : ""}`}
            onClick={() => setFilter(v)}
          >
            {label}
          </button>
        ))}
      </div>

      {list === null ? (
        <p className="muted">Loading...</p>
      ) : list.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: "center" }}>
          <p className="muted" style={{ margin: 0 }}>
            No {filter || "matching"} vendors.
          </p>
        </div>
      ) : (
        <div style={{ maxHeight: 600, overflowY: "auto" }}>
          {list.map((v) => (
            <div
              key={v.user_id}
              className="card"
              style={{ marginBottom: 12, padding: 16 }}
            >
              <div className="between" style={{ alignItems: "start" }}>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <strong style={{ fontSize: 15, color: "var(--white)" }}>
                      {v.store_name}
                    </strong>
                    {vendorStatusBadge(v.status)}
                    {v.category && (
                      <span
                        className="badge"
                        style={{ fontSize: 10, padding: "1px 8px" }}
                      >
                        {v.category}
                      </span>
                    )}
                  </div>
                  <div
                    className="muted"
                    style={{ fontSize: 13, marginTop: 6 }}
                  >
                    {v.username} · {v.email}
                    {v.website && (
                      <>
                        {" · "}
                        <a
                          href={v.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: "var(--cyan)" }}
                        >
                          {v.website.replace(/^https?:\/\//, "")}
                        </a>
                      </>
                    )}
                  </div>
                  <div
                    className="font-code muted"
                    style={{ fontSize: 11, marginTop: 4 }}
                  >
                    applied {when(v.created_at)}
                    {v.approved_at && ` · approved ${when(v.approved_at)}`}
                    {v.rejected_at && ` · rejected ${when(v.rejected_at)}`}
                  </div>
                </div>

                <div className="row">
                  {v.status !== "approved" && (
                    <button
                      className="btn green small"
                      disabled={busyId === v.user_id}
                      onClick={() => act(v, "approve")}
                    >
                      {busyId === v.user_id ? "..." : "Approve"}
                    </button>
                  )}
                  {v.status !== "rejected" && (
                    <button
                      className="btn danger small"
                      disabled={busyId === v.user_id}
                      onClick={() => act(v, "reject")}
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>

              {v.about && (
                <p
                  className="muted"
                  style={{
                    fontSize: 13,
                    margin: "12px 0 0",
                    paddingTop: 12,
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  {v.about}
                </p>
              )}

              {v.rejection_reason && (
                <p
                  className="font-code"
                  style={{
                    fontSize: 12,
                    color: "var(--danger)",
                    margin: "8px 0 0",
                  }}
                >
                  reason: {v.rejection_reason}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/* ============================================================
   ORDERS
   ============================================================ */

function AllOrders() {
  const [orders, setOrders] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .get("/admin/orders", { params: { limit: 200 } })
      .then((r) => setOrders(r.data))
      .catch((e) => {
        setErr(errMsg(e));
        setOrders([]);
      });
  }, []);

  if (orders === null) return <p className="muted">Loading...</p>;

  return (
    <div className="card">
      <Alert error={err} />
      {orders.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          No orders yet.
        </p>
      ) : (
        <div style={{ maxHeight: 600, overflowY: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Status</th>
                <th>Items</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.order_id}>
                  <td>#{o.order_id.slice(0, 8)}</td>
                  <td>{when(o.created_at)}</td>
                  <td>
                    <span className={`badge ${o.status}`}>
                      {o.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td>{o.items.length}</td>
                  <td>{money(o.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   PAGE
   ============================================================ */

export default function Admin() {
  const [tab, setTab] = useState("categories");
  const tabs = [
    ["categories", "Categories"],
    ["coupons", "Coupons"],
    ["vendors", "Vendors"],
    ["orders", "Orders"],
  ];
  return (
    <>
      <h1>Admin</h1>
      <div className="tabs">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            className={`chip ${tab === k ? "on" : ""}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "categories" && <Categories />}
      {tab === "coupons" && <Coupons />}
      {tab === "vendors" && <Vendors />}
      {tab === "orders" && <AllOrders />}
    </>
  );
}