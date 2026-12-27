import { useCallback, useEffect, useRef, useState } from "react";
import "./PhotoCrop.css";

/**
 * Choose which part of a photo becomes the circle.
 *
 * Before this, the square was taken from the middle of the image and that was
 * that: an off-centre face came out half cropped, and a landscape photo kept
 * whatever happened to be in the centre. That matters more on kAppit than in
 * most apps, because the pin on the map IS the face. It is the first thing
 * anyone sees of a person and there was no way to aim it.
 *
 * The preview and the export are the same drawImage call at two scales, so
 * what you position is exactly what gets uploaded. Doing the preview with a
 * CSS transform and the export with canvas maths is how the two drift apart.
 */

const FRAME = 272;   // the square on screen
const OUT = 1024;    // the square that gets stored
const MAX_ZOOM = 4;
const QUALITY = 0.85;

export async function loadImage(file: File): Promise<ImageBitmap> {
  if (!file.type.startsWith("image/")) throw new Error("That is not an image.");
  // from-image applies the EXIF rotation, so a photo taken sideways is upright
  // before anyone tries to position it.
  return createImageBitmap(file, { imageOrientation: "from-image" })
    .catch(() => { throw new Error("That image could not be opened."); });
}

export default function PhotoCrop({
  bitmap, busy, onCancel, onConfirm, shape = "circle",
}: {
  bitmap: ImageBitmap;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
  /** The mask drawn over the frame. A circle for the avatar, because that is
   *  the shape it appears in everywhere; a square for a gallery photo, which
   *  is shown as a square tile and must not be cropped to a circle. The
   *  exported pixels are the same either way: the mask is what people are
   *  choosing against, so it has to match where the photo ends up. */
  shape?: "circle" | "square";
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // At zoom 1 the image exactly covers the frame on its short edge, so there
  // is never a gap to drag into.
  const base = FRAME / Math.min(bitmap.width, bitmap.height);

  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });

  const sizeAt = useCallback((z: number) => ({
    w: bitmap.width * base * z,
    h: bitmap.height * base * z,
  }), [bitmap.width, bitmap.height, base]);

  /** Keeps the frame covered: the image may not be dragged off its own edge. */
  const clamp = useCallback((x: number, y: number, z: number) => {
    const { w, h } = sizeAt(z);
    return {
      x: Math.min(0, Math.max(FRAME - w, x)),
      y: Math.min(0, Math.max(FRAME - h, y)),
    };
  }, [sizeAt]);

  // Start centred.
  useEffect(() => {
    const { w, h } = sizeAt(1);
    setOff({ x: (FRAME - w) / 2, y: (FRAME - h) / 2 });
  }, [sizeAt]);

  const draw = useCallback(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const { w, h } = sizeAt(zoom);
    ctx.clearRect(0, 0, FRAME, FRAME);
    ctx.drawImage(bitmap, off.x, off.y, w, h);
  }, [bitmap, off, zoom, sizeAt]);

  useEffect(() => { draw(); }, [draw]);

  const onZoom = (z: number) => {
    // Zoom about the centre of the frame, not the top-left, or the subject
    // slides out from under the slider.
    const before = sizeAt(zoom);
    const after = sizeAt(z);
    const cx = (FRAME / 2 - off.x) / before.w;
    const cy = (FRAME / 2 - off.y) / before.h;
    setZoom(z);
    setOff(clamp(FRAME / 2 - cx * after.w, FRAME / 2 - cy * after.h, z));
  };

  const down = (e: React.PointerEvent) => {
    if (busy) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    setOff(clamp(d.ox + (e.clientX - d.x), d.oy + (e.clientY - d.y), zoom));
  };
  const up = () => { drag.current = null; };

  // Dragging is the obvious way in, but it is not the only way in: arrow keys
  // move the photo for anyone who is not using a pointer.
  const key = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 20 : 6;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    setOff((o) => clamp(o.x + d[0], o.y + d[1], zoom));
  };

  const confirm = () => {
    const out = document.createElement("canvas");
    out.width = OUT;
    out.height = OUT;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    // The same geometry as the preview, scaled up. One source of truth for
    // what the crop is.
    const k = OUT / FRAME;
    const { w, h } = sizeAt(zoom);
    ctx.drawImage(bitmap, off.x * k, off.y * k, w * k, h * k);
    out.toBlob((b) => { if (b) onConfirm(b); }, "image/jpeg", QUALITY);
  };

  return (
    <div className="pcwrap" role="dialog" aria-modal="true" aria-label="Position your photo">
      <div className="pcsheet">
        <h2 className="t-card">Position your photo</h2>
        <p className="t-caption">{"Drag to move, and use the slider to zoom. The " + (shape === "square" ? "square" : "circle") + " is what people see."}</p>

        <div
          className="pcframe"
          tabIndex={0}
          role="application"
          aria-label="Drag or use the arrow keys to position the photo"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={key}
        >
          <canvas ref={canvas} width={FRAME} height={FRAME} />
          <div className={shape === "square" ? "pcmask pcsquare" : "pcmask"} aria-hidden="true" />
        </div>

        <label className="pczoom">
          <span>Zoom</span>
          <input
            type="range" min={1} max={MAX_ZOOM} step={0.01} value={zoom}
            disabled={busy}
            onChange={(e) => onZoom(Number(e.target.value))}
          />
        </label>

        <div className="pcacts">
          <button className="btn btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" onClick={confirm} disabled={busy}>
            {busy ? "Uploading…" : "Use this photo"}
          </button>
        </div>
      </div>
    </div>
  );
}
