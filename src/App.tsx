import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import DesktopFrame from "./components/DesktopFrame";
import { useUserId } from "./lib/auth";
import { hasOnboarded } from "./lib/onboarded";
import Shell from "./components/Shell";
import MapScreen from "./screens/MapScreen";
import Home from "./screens/Home";
import Onboarding from "./screens/Onboarding";
import Events from "./screens/Events";
import Chats from "./screens/Chats";
import You from "./screens/You";
import Settings from "./screens/Settings";
import Blocked from "./screens/Blocked";
import Moderation from "./screens/Moderation";
import SignIn from "./screens/SignIn";
import Legal from "./screens/Legal";

/**
 * Home is where everyone lands, so it is where the first run is caught. The
 * gate is only on this one route: a link straight to an event or a profile
 * should open that thing, not a film.
 */
function FirstRun({ children }: { children: ReactNode }) {
  /* Asked per account rather than per device, so a new sign-in on a browser
     that has seen the flow before still gets it. */
  const uid = useUserId();
  return hasOnboarded(uid) ? <>{children}</> : <Navigate to="/welcome" replace />;
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      {/* Wraps every route, including /welcome and the legal pages, so the
          phone shape and the panel beside it are the whole desktop
          experience rather than something only the signed-in app gets. */}
      <DesktopFrame>
      <Routes>
        <Route path="/welcome" element={<Onboarding />} />
        <Route path="/signin" element={<SignIn />} />
        {/* Outside the Shell on purpose: readable signed out, and readable by
            someone who has not passed the age gate. You cannot agree to terms
            you are not allowed to open. */}
        <Route path="/privacy" element={<Legal doc="privacy" />} />
        <Route path="/terms" element={<Legal doc="terms" />} />
        <Route element={<Shell />}>
          {/* Home is the landing screen; the map is a destination of
              its own rather than the toll gate in front of everything. */}
          <Route path="/" element={<FirstRun><Home /></FirstRun>} />
          <Route path="/map" element={<MapScreen />} />
          <Route path="/events" element={<Events />} />
            <Route path="/chats" element={<Chats />} />
          <Route path="/chats/:id" element={<Chats />} />
          <Route path="/you" element={<You />} />
          {/* Both of these were screens once. A bookmark or an old link
              should land somewhere rather than on a blank page. */}
          <Route path="/feed" element={<Navigate to="/" replace />} />
          <Route path="/tonight" element={<Navigate to="/" replace />} />
          <Route path="/profile" element={<Navigate to="/you" replace />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/blocked" element={<Blocked />} />
          {/* No link points here. The screen checks is_moderator and the
              database checks it again on every action. */}
          <Route path="/moderation" element={<Moderation />} />
          {/* Anything else is a typo or a dead bookmark. Home is a better
              answer than a white screen. */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </DesktopFrame>
    </BrowserRouter>
  );
}
