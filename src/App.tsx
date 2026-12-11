import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { AuthUser } from './types';
import { Snowfall } from './components/Snowfall';
import { RedDotCursor } from './components/RedDotCursor';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { MailroomDrawer } from './components/MailroomDrawer';
import { LandingPage } from './pages/LandingPage';
import { JoinGamePage } from './pages/JoinGamePage';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';

function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mailOpen, setMailOpen] = useState(false);
  const [mailFilter, setMailFilter] = useState<{ gameCode?: string; email?: string }>({});
  const [unreadCount, setUnreadCount] = useState(0);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [googleConfigured, setGoogleConfigured] = useState(false);

  const refreshAuth = () => {
    api
      .getAuthMe()
      .then((res) => {
        setAuthUser(res.user);
        setGoogleClientId(res.googleClientId);
        setGoogleConfigured(res.googleConfigured);
      })
      .catch(() => {});
  };

  const handleAuthSuccess = (user: AuthUser) => {
    setAuthUser(user);
    refreshUnread();
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthUser(null);
    refreshUnread();
    if (location.pathname.startsWith('/game/') || location.search.includes('token=')) {
      navigate('/', { replace: true });
    }
  };

  const refreshUnread = () => {
    api
      .getEmails()
      .then((res) => {
        setUnreadCount(res.emails.filter((e) => !e.isRead).length);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshAuth();
  }, []);

  useEffect(() => {
    refreshUnread();
  }, [location.pathname]);

  const openMailroom = (opts?: { gameCode?: string; email?: string }) => {
    setMailFilter(opts || {});
    setMailOpen(true);
  };

  const overRedHero =
    location.pathname === '/' ||
    location.pathname.startsWith('/join/') ||
    location.pathname.startsWith('/game/');

  return (
    <>
      <div className="paper-grain" aria-hidden="true" />
      <Snowfall />
      <RedDotCursor />

      <Navbar
        overRedHero={overRedHero}
        unreadCount={unreadCount}
        onOpenMailroom={() => openMailroom()}
        authUser={authUser}
        onLogout={handleLogout}
      />

      <Routes>
        <Route
          path="/"
          element={
            <LandingPage
              onEmailActivity={refreshUnread}
              authUser={authUser}
              googleClientId={googleClientId}
              googleConfigured={googleConfigured}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
            />
          }
        />
        <Route
          path="/join/:code"
          element={
            <JoinGamePage
              onEmailActivity={refreshUnread}
              authUser={authUser}
              googleClientId={googleClientId}
              googleConfigured={googleConfigured}
              onAuthSuccess={handleAuthSuccess}
            />
          }
        />
        <Route
          path="/login"
          element={
            <LoginPage
              onEmailActivity={refreshUnread}
              authUser={authUser}
              googleClientId={googleClientId}
              googleConfigured={googleConfigured}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
            />
          }
        />
        <Route
          path="/game/:code"
          element={
            <DashboardPage
              onEmailActivity={refreshUnread}
              onOpenMailroom={(opts) => openMailroom(opts)}
              authUser={authUser}
            />
          }
        />
      </Routes>

      <Footer onOpenMailroom={() => openMailroom()} />

      <MailroomDrawer
        open={mailOpen}
        onClose={() => {
          setMailOpen(false);
          refreshUnread();
        }}
        defaultGameCode={mailFilter.gameCode}
        defaultEmail={mailFilter.email}
      />
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
