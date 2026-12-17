import { useEffect, useState } from "react";
import api, { errMsg, when } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

export default function VendorPolicies() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const [form, setForm] = useState({ title: "", content: "" });
  const [file, setFile] = useState(null);
  const [fileTitle, setFileTitle] = useState("");
  const [fileKey, setFileKey] = useState(0); // changing it resets the file input

  const load = () =>
    api
      .get("/vendor/policies")
      .then((r) => setPolicies(r.data))
      .catch((e) => setErr(errMsg(e)))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
  }, []);

  const run = async (fn, successMessage) => {
    setErr("");
    setOk("");
    setBusy(true);
    try {
      await fn();
      setOk(successMessage);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post("/vendor/policies", {
        title: form.title.trim(),
        content: form.content.trim(),
      });
      setForm({ title: "", content: "" });
    }, "Policy saved. Customers can now ask about it.");
  };

  const handleUpload = (e) => {
    e.preventDefault();
    if (!file) return;
    run(async () => {
      const fd = new FormData();
      fd.append("file", file);
      if (fileTitle.trim()) fd.append("title", fileTitle.trim());
      await api.post("/vendor/policies/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFile(null);
      setFileTitle("");
      setFileKey((k) => k + 1);
    }, "File uploaded. Customers can now ask about it.");
  };

  const toggleActive = (p) =>
    run(
      () => api.put(`/vendor/policies/${p.id}`, { is_active: !p.is_active }),
      p.is_active ? "Policy hidden from customers." : "Policy is visible again."
    );

  const remove = (p) => {
    if (!window.confirm(`Delete "${p.title}"?`)) return;
    run(() => api.delete(`/vendor/policies/${p.id}`), "Policy deleted.");
  };

  if (loading) return <p className="muted">Loading...</p>;

  return (
    <div className="stack">
      <Alert error={err} ok={ok} />

      <div className="card">
        <p className="tag green">// store_policies ({policies.length})</p>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
          Return, refund, shipping and warranty rules. MarketHub Care answers
          customer questions from these.
        </p>

        {policies.length === 0 ? (
          <p className="muted font-code">
            No policies yet. Add your first one below.
          </p>
        ) : (
          <div className="address-grid">
            {policies.map((p) => (
              <div key={p.id} className="address-card">
                <div className="between">
                  <strong>{p.title}</strong>
                  {!p.is_active && <span className="badge warn">hidden</span>}
                </div>
                <div
                  className="font-code muted"
                  style={{ marginTop: 6, fontSize: 12 }}
                >
                  {p.chunk_count} chunks · {when(p.created_at)}
                  {p.source_filename ? ` · ${p.source_filename}` : ""}
                </div>
                <div
                  className="row font-code"
                  style={{ marginTop: 14, gap: 14, fontSize: 12 }}
                >
                  <button
                    type="button"
                    className="link-like"
                    disabled={busy}
                    onClick={() => toggleActive(p)}
                    style={{ color: "var(--emerald)" }}
                  >
                    {p.is_active ? "hide" : "show"}
                  </button>
                  <button
                    type="button"
                    className="link-like"
                    disabled={busy}
                    onClick={() => remove(p)}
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

      <form className="card" onSubmit={handleUpload}>
        <p className="tag">// upload_file</p>
        <div className="field">
          <label>Policy file (.txt, .md or text-based .pdf, up to 2 MB)</label>
          <input
            key={fileKey}
            type="file"
            accept=".txt,.md,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <Field
          label="Title (optional, defaults to the file name)"
          maxLength={200}
          value={fileTitle}
          onChange={(e) => setFileTitle(e.target.value)}
        />
        <button className="btn" disabled={busy || !file}>
          {busy ? "Working..." : "Upload"}
        </button>
      </form>

      <form className="card" onSubmit={handleCreate}>
        <p className="tag">// paste_text</p>
        <Field
          label="Title (e.g. Return policy)"
          required
          maxLength={200}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <div className="field">
          <label>Policy text</label>
          <textarea
            rows={8}
            required
            placeholder="Paste the full policy text..."
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
          />
        </div>
        <button className="btn" disabled={busy}>
          {busy ? "Saving..." : "Save policy"}
        </button>
      </form>
    </div>
  );
}