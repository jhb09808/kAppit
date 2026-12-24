import { BrowserRouter, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell";
import MapScreen from "./screens/MapScreen";
import Welcome from "./screens/Welcome";
import Events from "./screens/Events";
import Settings from "./screens/Settings";
import Chats from "./screens/Chats";
import Profile from "./screens/Profile";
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
          <Route path="/events" element={<Events />} />
            <Route path="/chats" element={<Chats />} />
          <Route path="/chats/:id" element={<Chats />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/blocked" element={<Blocked />} />
          {/* No link points here. The screen checks is_moderator and the
              database checks it again on every action. */}
          <Route path="/moderation" element={<Moderation />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
