export default function Terminal({ lines, title = "~/market-hub", emojis = ["🎧", "⌨️"] }) {
  return (
    <div style={{ position: "relative" }}>
      <div className="terminal anim-glow">
        <div className="term-bar">
          <span className="dot r" /><span className="dot y" /><span className="dot g" />
          <span className="term-title">{title}</span>
        </div>
        <div className="term-body">
          {lines.map((l, i) => (
            <p key={l.text} className={`t-${l.color || "white"} anim-fade-up`} style={{ animationDelay: `${0.4 + i * 0.7}s` }}>
              {l.text}
              {i === lines.length - 1 && <span className="anim-blink" style={{ marginLeft: 4 }}>▍</span>}
            </p>
          ))}
        </div>
      </div>
      <span className="anim-float" style={{ position: "absolute", right: -14, top: -34, fontSize: 44 }}>{emojis[0]}</span>
      <span className="anim-float" style={{ position: "absolute", left: -14, bottom: -34, fontSize: 44, animationDelay: "1.5s" }}>{emojis[1]}</span>
    </div>
  );
}