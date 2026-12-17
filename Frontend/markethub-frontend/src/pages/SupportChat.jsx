import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import api, { errMsg } from "../api";

const SUGGESTIONS = [
  "What are my orders?",
  "What is the status of all orders?",
];

const timeLabel = (ts) =>
  new Date(ts)
    .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    .toLowerCase();

// Self-contained styles (no Tailwind needed). Change --sc-accent to re-theme.
const CSS = `
.sc-page{--sc-accent:#6ee7b7;--sc-accent-soft:rgba(110,231,183,.12);--sc-accent-line:rgba(110,231,183,.35);
  --sc-border:#1f2937;--sc-card:rgba(17,24,39,.6);--sc-deep:#070b14;--sc-text:#e5e7eb;--sc-muted:#6b7280;
  max-width:760px;margin:0 auto;padding:24px 16px;color:var(--sc-text);font-size:14px}
.sc-page *{box-sizing:border-box}
.sc-notice{margin-bottom:12px;padding:10px 14px;border-radius:10px;border:1px solid rgba(234,179,8,.35);
  background:rgba(234,179,8,.1);color:#fde047;font-size:13px}
.sc-card{display:flex;flex-direction:column;height:max(520px,calc(100vh - 220px));overflow:hidden;
  border:1px solid var(--sc-border);border-radius:16px;background:var(--sc-card)}
.sc-head{display:flex;align-items:center;gap:12px;padding:16px 20px;border-bottom:1px solid var(--sc-border)}
.sc-head h2{margin:0;font-size:16px;font-weight:600;color:#fff}
.sc-head p{margin:2px 0 0;font-size:12px;color:var(--sc-muted)}
.sc-bot{display:flex;align-items:center;justify-content:center;flex-shrink:0;border-radius:12px;
  border:1px solid var(--sc-accent-line);background:var(--sc-accent-soft);color:var(--sc-accent)}
.sc-bot.lg{width:40px;height:40px}
.sc-bot.sm{width:32px;height:32px;border-radius:50%}
.sc-bot svg{width:20px;height:20px;display:block}
.sc-bot.sm svg{width:16px;height:16px}
.sc-chips{display:flex;flex-wrap:wrap;gap:8px;padding:12px 20px;border-bottom:1px solid var(--sc-border);background:rgba(3,7,18,.4)}
.sc-chip{cursor:pointer;padding:5px 12px;border-radius:999px;border:1px solid #374151;background:#111827;
  color:#d1d5db;font-size:12px;font-family:inherit;transition:all .15s}
.sc-chip:hover:not(:disabled){border-color:var(--sc-accent-line);color:var(--sc-accent)}
.sc-chip:disabled{opacity:.5;cursor:not-allowed}
.sc-msgs{flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:20px;background:rgba(3,7,18,.6)}
.sc-empty{margin:auto;text-align:center;color:var(--sc-muted);font-size:13px}
.sc-row{display:flex;gap:12px;align-items:flex-end}
.sc-row.user{justify-content:flex-end;align-items:flex-start}
.sc-col{display:flex;flex-direction:column;max-width:75%}
.sc-row.user .sc-col{align-items:flex-end}
.sc-bubble{padding:10px 16px;border-radius:12px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
.sc-bubble.user{background:var(--sc-accent);color:#0b1220;font-weight:500}
.sc-bubble.ai{background:var(--sc-deep);border:1px solid var(--sc-border);color:#f3f4f6}
.sc-bubble.err{background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);color:#fca5a5}
.sc-time{margin-top:4px;font-size:11px;color:var(--sc-muted)}
.sc-me{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:32px;height:32px;border-radius:50%;
  background:var(--sc-accent);color:#0b1220;font-size:12px;font-weight:700}
.sc-dots{display:flex;gap:5px;padding:14px 16px;border-radius:12px;background:var(--sc-deep);border:1px solid var(--sc-border)}
.sc-dots span{width:6px;height:6px;border-radius:50%;background:var(--sc-accent);animation:sc-bounce 1s infinite}
.sc-dots span:nth-child(2){animation-delay:.15s}.sc-dots span:nth-child(3){animation-delay:.3s}
@keyframes sc-bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-5px)}}
.sc-input{display:flex;align-items:center;gap:12px;padding:14px 20px;border-top:1px solid var(--sc-border);background:var(--sc-card)}
.sc-input input{flex:1;min-width:0;padding:12px 18px;border-radius:999px;border:1px solid #374151;background:var(--sc-deep);
  color:#fff;font-size:14px;font-family:inherit;outline:none}
.sc-input input::placeholder{color:#6b7280}
.sc-input input:focus{border-color:var(--sc-accent)}
.sc-send{display:flex;align-items:center;justify-content:center;flex-shrink:0;width:44px;height:44px;border:0;
  border-radius:50%;background:var(--sc-accent);color:#0b1220;cursor:pointer;transition:opacity .15s}
.sc-send:disabled{opacity:.45;cursor:not-allowed}
.sc-send svg{width:20px;height:20px;display:block}
`;

function BotIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="8" width="16" height="11" rx="3" />
      <path d="M12 4v4M9 13v1M15 13v1M2 13v2M22 13v2" />
    </svg>
  );
}

export default function SupportChat() {
  const [searchParams] = useSearchParams();
  const vendorId = searchParams.get("vendor") || "";
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const msgsRef = useRef(null);

  // scroll the chat box (not the whole page) to the newest message
  useEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const sendMessage = async (text) => {
    const trimmed = (text ?? input).trim();
    if (!trimmed || loading) return;

    // backend accepts at most 20 history messages; skip our own error bubbles
    const history = messages
      .filter((m) => !m.error)
      .slice(-20)
      .map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [
      ...prev,
      { role: "user", content: trimmed, ts: Date.now() },
    ]);
    setInput("");
    setLoading(true);
    setNotice("");

    try {
      const { data } = await api.post("/support/chat", {
        message: trimmed,
        history,
        vendor_id: vendorId || null,
      });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer, ts: Date.now() },
      ]);
    } catch (e) {
      if (e?.response?.status === 429) {
        setNotice(errMsg(e));
        setMessages((prev) => prev.slice(0, -1));
        setInput(trimmed);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `Error: ${errMsg(e)}`,
            error: true,
            ts: Date.now(),
          },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="sc-page">
      <style>{CSS}</style>

      {notice && <div className="sc-notice">{notice}</div>}

      <div className="sc-card">
        <div className="sc-head">
          <div className="sc-bot lg">
            <BotIcon />
          </div>
          <div>
            <h2>MarketHub Care</h2>
            <p>Ask about store shipping and returns</p>
          </div>
        </div>

        <div className="sc-chips">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="sc-chip"
              disabled={loading}
              onClick={() => sendMessage(s)}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="sc-msgs" ref={msgsRef}>
          {messages.length === 0 && !loading && (
            <div className="sc-empty">Hi! How can I help you today?</div>
          )}

          {messages.map((msg, i) =>
            msg.role === "user" ? (
              <div key={i} className="sc-row user">
                <div className="sc-col">
                  <div className="sc-bubble user">{msg.content}</div>
                  <span className="sc-time">{timeLabel(msg.ts)}</span>
                </div>
                <div className="sc-me">U</div>
              </div>
            ) : (
              <div key={i} className="sc-row">
                <div className="sc-bot sm">
                  <BotIcon />
                </div>
                <div className="sc-col">
                  <div className={`sc-bubble ${msg.error ? "err" : "ai"}`}>
                    {msg.content}
                  </div>
                  <span className="sc-time">{timeLabel(msg.ts)}</span>
                </div>
              </div>
            )
          )}

          {loading && (
            <div className="sc-row">
              <div className="sc-bot sm">
                <BotIcon />
              </div>
              <div className="sc-dots">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
        </div>

        <div className="sc-input">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about shipping or returns…"
            aria-label="Message support"
          />
          <button
            type="button"
            className="sc-send"
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            aria-label="Send message"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12 2-12 2z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}