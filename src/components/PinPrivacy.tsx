import { PRIVACY_BANDS, bandOf } from "../lib/geo";
import "./PinPrivacy.css";

interface Props {
  band: number;
  /** False when we have no fix yet, so we can say why the preview is missing. */
  hasLocation: boolean;
  onChange: (band: number) => void;
  onClose: () => void;
}

const miles = (m: number) => (m / 1609.34 < 0.95 ? `${Math.round((m / 1609.34) * 100) / 100} mi` : `${Math.round((m / 1609.34) * 10) / 10} mi`);

export default function PinPrivacy({ band, hasLocation, onChange, onClose }: Props) {
  const cur = bandOf(band);
  return (
    <div className="pinpriv" role="dialog" aria-label="Where your pin sits">
      <header>
        <div>
          <div className="t-card">Where your pin sits</div>
          <p className="t-caption">Nobody is ever shown your exact location. This is how far off the map puts you.</p>
        </div>
        <button className="ppx" onClick={onClose} aria-label="Done">×</button>
      </header>

      <div className="ppscale">
        {PRIVACY_BANDS.map((b, i) => (
          <button key={b.label} type="button" className={i === band ? "on" : ""} onClick={() => onChange(i)}>
            <span className="ppl">{b.label}</span>
            <span className="ppm">{miles(b.max)}</span>
          </button>
        ))}
      </div>

      <p className="ppnow">{cur.blurb}.</p>

      {!hasLocation && <p className="ppwarn">Turn on location to see this drawn on the map.</p>}
      {band > 0 && (
        <p className="ppwarn">
          The further out you go, the more often you'll be missed by someone searching nearby, and the less your
          distance on their screen means anything.
        </p>
      )}
    </div>
  );
}
