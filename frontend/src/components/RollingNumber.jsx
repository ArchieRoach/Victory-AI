// Numbers that change often (live viewer counts, combo counters) roll each digit into place
// like a scoreboard, instead of the whole number popping on every change, which flickers
// when it updates many times a minute. Digits that didn't change stay still; tabular
// figures keep the width steady. Screen readers get the plain number.
const DIGITS = "0123456789";

export function RollingNumber({ value, className = "" }) {
  const text = String(value ?? "");
  return (
    <span className={`rolling-number font-mono ${className}`} aria-label={text}>
      {[...text].map((ch, i) => {
        const d = DIGITS.indexOf(ch);
        if (d < 0) return <span key={`c${text.length - i}`} aria-hidden="true">{ch}</span>;
        return (
          <span key={`d${text.length - i}`} className="rolling-digit" aria-hidden="true">
            <span className="rolling-strip" style={{ transform: `translateY(-${d * 10}%)` }}>
              {[...DIGITS].map((n) => <span key={n}>{n}</span>)}
            </span>
          </span>
        );
      })}
    </span>
  );
}
