import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import HomePage from "./pages/HomePage.jsx";
import ListenerPage from "./pages/ListenerPage.jsx";
import MetricsPage from "./pages/MetricsPage.jsx";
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
          <Route path="/metrics" element={<MetricsPage />} />
          <Route path="/home" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
          <Route path="/listener" element={<ProtectedRoute><ListenerPage /></ProtectedRoute>} />
          <Route path="/warmup/:sessionId" element={<ProtectedRoute><WarmupPage /></ProtectedRoute>} />
          <Route path="/chat/:sessionId" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to={user ? "/home" : "/auth"} replace />} />
        </Routes>
      </main>
      <footer className="footer-note">
        Non-clinical peer support for 18+ college students. In immediate distress, call Tele-MANAS (14416) or 112.
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
