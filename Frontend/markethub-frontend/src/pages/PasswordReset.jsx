import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    setOk("");
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setOk(data.message);
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Forgot password</h2>
      <Alert error={err} ok={ok} />
      <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="btn block">Send reset link</button>
      <p className="muted"><Link to="/login">Back to login</Link></p>
    </form>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    try {
      const { data } = await api.post("/auth/reset-password", {
        token: params.get("token") || "",
        new_password: pw,
      });
      setOk(data.message);
      setTimeout(() => nav("/login"), 1500);
    } catch (ex) {
      setErr(errMsg(ex));
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Reset password</h2>
      <Alert error={err} ok={ok} />
      <Field label="New password" type="password" required minLength={8} maxLength={72}
        value={pw} onChange={(e) => setPw(e.target.value)} />
      <button className="btn block">Reset password</button>
    </form>
  );
}