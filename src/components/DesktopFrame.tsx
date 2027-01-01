import { useEffect, useRef } from "react";
import "./DesktopFrame.css";

/**
 * What a desktop visitor sees.
 *
 * kAppit is a map of who is near you, which makes it a phone app in every way
 * that matters: it wants your location, it is held in one hand, and it is
 * opened in the minute before you decide where to eat. Stretching that across
 * a 1440px window produced screens that were technically responsive and made
 * no sense, three columns of nothing and rails of cards nobody could reach.
 *
 * So the app keeps its phone shape on a desktop and the rest of the window
 * does the job the phone cannot: say what this is, and get it onto the
 * visitor's actual phone.
 *
 * Below the breakpoint every wrapper here is display:contents, so it vanishes
 * from layout entirely and the phone build is untouched, not merely
 * overridden.
 */

const SITE = "https://kappit-beta.vercel.app";

/* A phone, at the size a phone actually is. The app inside always lays out
   against 390x844 whatever the window does, which is the whole point: a real
   screen does not grow when you drag a window. */
const SCREEN_H = 844;   /* with SCREEN_W 390, kept in the stylesheet */
const BEZEL = 12;
const DEVICE_H = SCREEN_H + BEZEL * 2;

export default function DesktopFrame({ children }: { children: React.ReactNode }) {
  /**
   * Fit the device to the window by scaling the whole thing, never by
   * changing the screen.
   *
   * 844 plus bezels does not fit in a 768-tall laptop, so something has to
   * give. Shrinking the screen would mean the app re-laid itself out at a
   * height no phone has. Scaling the device keeps the layout identical to a
   * real handset and only changes how big it looks, the way a photograph of
   * a phone does. Container queries measure layout size rather than painted
   * size, so the app still sees exactly 390 regardless of the scale.
   *
   * CSS cannot do this alone: a ratio of two lengths is a length, not the
   * unitless number scale() needs.
   */
  const stageRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const fit = () => {
      /* Read the stage's real padding rather than repeating the number here.
         The CSS value is a clamp against viewport height, so any constant
         written in this file is wrong at most window sizes, and when it is
         too small the page gains a few pixels of scroll that nothing on
         screen explains. */
      const stage = stageRef.current;
      const cs = stage ? getComputedStyle(stage) : null;
      const pad = cs
        ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
        : 96;
      const avail = window.innerHeight - pad;

      root.style.setProperty("--deskscale", String(Math.max(0.52, Math.min(1, avail / DEVICE_H))));

      /* The panel is measured rather than guessed at.
         Height breakpoints were the wrong tool: every machine has a different
         amount of browser chrome above the page, so a number picked here is
         wrong on somebody else's screen by however tall their toolbar is.
         Asking the panel how tall it actually is cannot be wrong.
         Reading scrollHeight forces layout, so each step sees the result of
         the one before it. */
      const panel = panelRef.current;
      if (!panel) return;

      panel.style.removeProperty("--panelscale");
      for (const step of ["0", "1", "2"]) {
        panel.dataset.fit = step;
        if (panel.scrollHeight <= avail) break;
      }
      /* Still too tall with Kap and the lede gone: shrink what is left,
         which beats a scrollbar on a page that is meant to be one screen. */
      if (panel.scrollHeight > avail) {
        panel.style.setProperty("--panelscale", String(avail / panel.scrollHeight));
      }
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  return (
    <div className="deskstage" ref={stageRef}>
      <div className="deskslot">
        <div className="deskdevice">
          <div className="deskphone">
            <div className="appscope">{children}</div>
          </div>
        </div>
      </div>

      <aside className="deskinfo" ref={panelRef} data-fit="0">
        <img className="desklogo" src="/brand/lockup-stacked.svg" alt="kAppit" />

        <h1 className="deskhead">A map of who&rsquo;s already near you.</h1>
        <p className="desklede">
          kAppit puts Filipinos in the diaspora on one map, so a shared meal,
          a ride, or a neighbour from the next province over is something you
          can find rather than something you wait for. Kababayan or Filipino
          at heart, you belong here.
        </p>

        <div className="deskqr">
          <img src="/brand/qr-install.svg" alt="QR code linking to kappit-beta.vercel.app" />
          <div>
            <h2>Open it on your phone</h2>
            <p>
              Point your camera at this. kAppit is built for the device you
              carry, so that is where it works best.
            </p>
          </div>
        </div>

        <h2 className="desksub">Keep it on your home screen</h2>

        <div className="deskhow">
          <section>
            <h3>iPhone and iPad</h3>
            <ol>
              <li>Open kAppit in Safari</li>
              <li>
                Tap <b>Share</b>, the square with the arrow
              </li>
              <li>
                Choose <b>Add to Home Screen</b>
              </li>
            </ol>
            <p className="desknote">
              Safari only. Chrome on an iPhone cannot add it.
            </p>
          </section>

          <section>
            <h3>Android</h3>
            <ol>
              <li>Open kAppit in Chrome</li>
              <li>
                Tap the <b>three dots</b> menu
              </li>
              <li>
                Choose <b>Install app</b> or <b>Add to Home screen</b>
              </li>
            </ol>
          </section>
        </div>

        <img className="deskkap" src="/brand/kap.png" alt="" aria-hidden="true" />
        <p className="deskfoot">
          <span>Sakay na, kapit na!</span> {SITE.replace("https://", "")}
        </p>
      </aside>
    </div>
  );
}
