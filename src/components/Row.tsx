/**
 * The two controls a settings list is made of.
 *
 * They lived inside You while You was the only screen that had a list. The
 * gear split that screen in two, and copying fourteen lines into the second
 * one is how two lists quietly stop looking alike.
 */
export function Row({ label, hint, right, onClick }: {
  label: string; hint?: string; right?: React.ReactNode; onClick?: () => void;
}) {
  return (
    <div className={`srow${onClick ? " tap" : ""}`} onClick={onClick}>
      <div><div className="sl">{label}</div>{hint && <div className="sh">{hint}</div>}</div>
      <div className="sr">{right ?? (onClick ? "›" : null)}</div>
    </div>
  );
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} className={`switch${on ? " on" : ""}`}
            onClick={() => onChange(!on)}><i /></button>
  );
}
