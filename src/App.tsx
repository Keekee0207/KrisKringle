import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { AuthUser } from './types';
import { Snowfall } from './components/Snowfall';
import { RedDotCursor } from './components/RedDotCursor';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';

const MailroomDrawer = lazy(() =>
  import('./components/MailroomDrawer').then((m) => ({ default: m.MailroomDrawer }))
);
const JoinGamePage = lazy(() =>
  import('./pages/JoinGamePage').then((m) => ({ default: m.JoinGamePage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);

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
        refreshUnread(res.user);
      })
      .catch(() => {});
  };

  const handleAuthSuccess = (user: AuthUser) => {
    setAuthUser(user);
    refreshUnread(user);
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthUser(null);
    setUnreadCount(0);
    setMailOpen(false);
    if (location.pathname.startsWith('/game/') || location.search.includes('token=')) {
      navigate('/', { replace: true });
    }
  };

  const refreshUnread = (userOverride?: AuthUser | null) => {
    const activeUser = userOverride !== undefined ? userOverride : authUser;
    if (!activeUser) {
      setUnreadCount(0);
      return;
    }
    api
      .getUnreadCount()
      .then((res) => {
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
  };

  useEffect(() => {
    refreshAuth();
  }, []);

  useEffect(() => {
    refreshUnread();
  }, [location.pathname, authUser]);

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

      <Suspense
        fallback={
          <section className="ground-paper" style={{ padding: '140px 0', minHeight: '78vh' }}>
            <div className="container" style={{ textAlign: 'center' }}>
              <h2 className="display" style={{ fontSize: '30px' }}>Loading...</h2>
            </div>
          </section>
        }
      >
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
      </Suspense>

      <Footer onOpenMailroom={() => openMailroom()} showMailroom={Boolean(authUser)} />

      {mailOpen && (
        <Suspense fallback={null}>
          <MailroomDrawer
            open={mailOpen}
            onClose={() => {
              setMailOpen(false);
              refreshUnread();
            }}
            defaultGameCode={mailFilter.gameCode}
            defaultEmail={mailFilter.email}
          />
        </Suspense>
      )}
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
