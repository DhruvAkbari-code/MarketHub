import { useEffect, useState } from "react";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

export default function SupportPolicies() {
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = () =>
    api
      .get("/support/policies")
      .then((r) => setPolicies(r.data))
      .catch((e) => setErr(errMsg(e)));

  useEffect(() => {
    load();
  }, []);

  const handleRemove = async (policyId) => {
    if (!confirm("Are you sure you want to delete this policy?")) return;
    try {
      await api.delete(`/support/policies/${policyId}`);
      load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  if (loading) return <p className="muted">Loading...</p>;

  return (
    <div>
      <Alert error={err} />

      <div className="mb-6">
        <h2 className="text-xl font-bold text-white mb-4">Vendor Policies</h2>
        {policies.length === 0 ? (
          <p className="text-muted/60">No policies yet.</p>
        ) : (
          <div className="space-y-4">
            {policies.map((p) => (
              <div
                key={p.id}
                className="p-6 rounded-lg border border-gray-800 bg-gray-950/50"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="text-semibold text-white">{p.title}</h3>
                    <p className="text-sm text-muted/60 mt-1">
                      {p.chunk_count} chunks · {when(p.created_at)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRemove(p.id)}
                    className="text-danger text-sm hover:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-8 max-w-2xl mx-auto">
        <h3 className="text-xl font-bold text-white mb-4">Add New Policy</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const title = (e.target).title.value;
            const content = (e.target).content.value;
            api
              .post("/support/policies", { title, content })
              .then(() => {
                load();
                // reset form
                e.target.reset();
              })
              .catch((e) => setErr(errMsg(e)));
          }}
        >
          <Field label="Title" required value={""} />
          <Field
            label="Content"
            value={""}
            asChild
          >
            <textarea
              className="w-full bg-gray-900/50 border border-gray-700 rounded-lg px-4 py-3 text-white resize-min h-[200px] focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 transition-colors"
              rows={4}
              placeholder="Paste the full policy text..."
            ></textarea>
          </Field>
          <button type="submit" className="mt-4 bg-cyan-600 hover:bg-cyan-500 text-white font-medium rounded-lg px-6 py-3 transition-colors">
            Create Policy
          </button>
        </form>
      </div>
    </div>
  );
}