import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    const token = params.get("token");
    if (!token) return setErr("Missing verification token.");
    api.post("/auth/verify-email", { token })
      .then((r) => setOk(r.data.message))
      .catch((e) => setErr(errMsg(e)));
  }, []);

  return (
    <div className="card form">
      <h2>Email verification</h2>
      <Alert error={err} ok={ok} />
      {!err && !ok && <p className="muted">Verifying...</p>}
      <Link className="btn" to="/login">Go to login</Link>
    </div>
  );
}