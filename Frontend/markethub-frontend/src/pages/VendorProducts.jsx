import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg, money } from "../api";
import { useAuth } from "../AuthContext";
import Alert from "../components/Alert";

export default function VendorProducts() {
  const { loading, user, vendorProfile, vendorProfileError, isApprovedVendor, reload } = useAuth();
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");

  const load = () =>
    api
      .get("/products/me", { params: { limit: 100 } })
      .then((r) => setList(r.data))
      .catch((e) => {
        setErr(errMsg(e));
        setList([]);
      });

  useEffect(() => {
    load();
  }, []);

  const toggle = async (p) => {
    setErr("");
    try {
      await api.patch(`/products/${p.id}`, { is_active: !p.is_active });
      load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  // only block on the auth loading flag
  if (loading) return <p className="muted">Loading...</p>;

  const statusKnown = vendorProfile !== null;
  const status = vendorProfile?.status;
  const isPendingOrRejected = statusKnown && !isApprovedVendor;

  return (
    <>
      <div className="between">
        <h1>My products</h1>
        {isApprovedVendor ? (
          <Link className="btn" to="/vendor/products/new">
            + New product
          </Link>
        ) : statusKnown ? (
          <span className="badge warn">
            {status === "rejected" ? "Rejected" : "Pending approval"}
          </span>
        ) : (
          <span className="badge">Status unknown</span>
        )}
      </div>

      {/* status banner */}
      {isPendingOrRejected && (
        <div
          className="alert error"
          style={{ marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap" }}
        >
          <strong style={{ textTransform: "capitalize" }}>
            Store status: {status}
          </strong>
          <span>
            {status === "rejected"
              ? vendorProfile.rejection_reason
                ? `Reason: ${vendorProfile.rejection_reason}`
                : "Your store was rejected. Contact support."
              : "You can create products only after an admin approves your store."}
          </span>
        </div>
      )}

      {/* status fetch failed — show retry */}
      {user?.role === "vendor" && vendorProfile === null && (
        <div
          className="alert error"
          style={{ marginBottom: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}
        >
          <strong>Could not load your store status.</strong>
          {vendorProfileError && (
            <span className="muted" style={{ fontSize: 12 }}>
              {vendorProfileError}
            </span>
          )}
          <button className="btn outline small" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      <Alert error={err} />

      {list === null ? (
        <p className="muted">Loading...</p>
      ) : list.length === 0 ? (
        <p className="muted">
          {isApprovedVendor
            ? "You haven't added any products yet."
            : "Products will appear here once your store is approved."}
        </p>
      ) : (
        <div className="card">
          <table>
            <thead>
              <tr>
                <th></th>
                <th>Name</th>
                <th>Variants</th>
                <th>Price from</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id}>
                  <td style={{ width: 56 }}>
                    <div className="thumb" style={{ width: 48, height: 48, fontSize: 18 }}>
                      {p.images[0] ? <img src={p.images[0].url} alt="" /> : "🌿"}
                    </div>
                  </td>
                  <td>{p.name}</td>
                  <td>{p.variants.length}</td>
                  <td>{money(Math.min(...p.variants.map((v) => Number(v.price))))}</td>
                  <td>
                    <span className={`badge ${p.is_active ? "" : "off"}`}>
                      {p.is_active ? "Active" : "Hidden"}
                    </span>
                  </td>
                  <td>
                    <div className="row">
                      <Link className="btn outline small" to={`/vendor/products/${p.id}`}>
                        Manage
                      </Link>
                      {isApprovedVendor && (
                        <button className="btn outline small" onClick={() => toggle(p)}>
                          {p.is_active ? "Hide" : "Show"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}