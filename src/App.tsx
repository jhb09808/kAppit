import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell";
import MapScreen from "./screens/MapScreen";
import Tonight from "./screens/Tonight";
import Welcome from "./screens/Welcome";
import Events from "./screens/Events";
import Chats from "./screens/Chats";
import You from "./screens/You";
import Blocked from "./screens/Blocked";
import Moderation from "./screens/Moderation";
import SignIn from "./screens/SignIn";
import Legal from "./screens/Legal";

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/signin" element={<SignIn />} />
        {/* Outside the Shell on purpose: readable signed out, and readable by
            someone who has not passed the age gate. You cannot agree to terms
            you are not allowed to open. */}
        <Route path="/privacy" element={<Legal doc="privacy" />} />
        <Route path="/terms" element={<Legal doc="terms" />} />
        <Route element={<Shell />}>
          <Route path="/" element={<MapScreen />} />
          <Route path="/tonight" element={<Tonight />} />
          <Route path="/events" element={<Events />} />
            <Route path="/chats" element={<Chats />} />
          <Route path="/chats/:id" element={<Chats />} />
          <Route path="/you" element={<You />} />
          {/* Profile and Settings were one screen each with a hop between
              them. Both addresses still work, because people bookmark and
              the app linked to them from several places. */}
          <Route path="/profile" element={<Navigate to="/you" replace />} />
          <Route path="/settings" element={<Navigate to="/you" replace />} />
          <Route path="/settings/blocked" element={<Blocked />} />
          {/* No link points here. The screen checks is_moderator and the
              database checks it again on every action. */}
          <Route path="/moderation" element={<Moderation />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
