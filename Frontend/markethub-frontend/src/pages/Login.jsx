import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { errMsg } from "../api";
import Alert from "../components/Alert";
import AuthLayout from "../components/AuthLayout";
import Field from "../components/Field";
import GoogleButton from "../components/GoogleButton";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const role = await login(f.email, f.password);
      const home = role === "vendor" ? "/vendor" : role === "admin" ? "/admin" : "/";
      nav(loc.state?.from || home, { replace: true });
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(false);
  };

  return (
    <AuthLayout variant="login" title="Welcome back" subtitle="Log in to continue to your market_hub account.">
      <Alert error={err} />
      <GoogleButton text="signin_with" onError={setErr} />
      <div className="divider">or</div>
      <form onSubmit={submit}>
        <Field label="email" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="password" type="password" required minLength={8} value={f.password}
          onChange={(e) => setF({ ...f, password: e.target.value })} />
        <div style={{ textAlign: "right", marginBottom: 14 }}>
          <Link to="/forgot-password" className="font-code" style={{ fontSize: 12 }}>Forgot password?</Link>
        </div>
        <button className="btn block" disabled={busy}>{busy ? "Logging in..." : "Log in"}</button>
      </form>
      <p className="muted" style={{ textAlign: "center", marginTop: 22, fontSize: 14 }}>
        New to market_hub? <Link to="/register">Create an account</Link>
      </p>
    </AuthLayout>
  );
}