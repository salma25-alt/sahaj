import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import InboxOverlays from "./components/InboxOverlays.jsx";
import Navbar from "./components/Navbar.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { InboxProvider } from "./context/InboxContext.jsx";
import { PreferencesProvider } from "./context/PreferencesContext.jsx";
import AchievementsPage from "./pages/AchievementsPage.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import ChatsPage from "./pages/ChatsPage.jsx";
import EditProfilePage from "./pages/EditProfilePage.jsx";
import HomePage from "./pages/HomePage.jsx";
import HowItWorksPage from "./pages/HowItWorksPage.jsx";
import ListenerPage from "./pages/ListenerPage.jsx";
import MetricsPage from "./pages/MetricsPage.jsx";
import PeerProfilePage from "./pages/PeerProfilePage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import SettingsPage from "./pages/SettingsPage.jsx";
import WarmupPage from "./pages/WarmupPage.jsx";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-state">Loading Sahaj...</div>;
  if (!user) return <Navigate to="/auth" replace />;
  return children;
}

function AppRoutes() {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-state">Loading Sahaj...</div>;

  return (
    <div className="app-shell">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/auth" element={user ? <Navigate to="/home" replace /> : <AuthPage />} />
          <Route path="/how" element={<HowItWorksPage />} />
          <Route path="/metrics" element={<MetricsPage />} />
          <Route path="/home" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
          <Route path="/chats" element={<ProtectedRoute><ChatsPage /></ProtectedRoute>} />
          <Route path="/listener" element={<ProtectedRoute><ListenerPage /></ProtectedRoute>} />
          <Route path="/peer/:userId" element={<ProtectedRoute><PeerProfilePage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/profile/edit" element={<ProtectedRoute><EditProfilePage /></ProtectedRoute>} />
          <Route path="/achievements" element={<ProtectedRoute><AchievementsPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="/warmup/:sessionId" element={<ProtectedRoute><WarmupPage /></ProtectedRoute>} />
          <Route path="/chat/:sessionId" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to={user ? "/home" : "/auth"} replace />} />
        </Routes>
      </main>
      <footer className="footer-note no-print">
        Non-clinical peer support for 18+ college students · Immediate distress? Call{" "}
        <a href="tel:14416">Tele-MANAS (14416)</a> or <a href="tel:112">112</a>.
      </footer>
      {user && <InboxOverlays />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <PreferencesProvider>
          <InboxProvider>
            <AppRoutes />
          </InboxProvider>
        </PreferencesProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
