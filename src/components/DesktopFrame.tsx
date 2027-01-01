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

export default function DesktopFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="deskstage">
      <div className="deskdevice">
        <div className="deskphone">
          <div className="appscope">{children}</div>
        </div>
      </div>

      <aside className="deskinfo">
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
