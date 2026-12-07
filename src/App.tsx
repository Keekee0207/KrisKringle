import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api';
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
  const [mailOpen, setMailOpen] = useState(false);
  const [mailFilter, setMailFilter] = useState<{ gameCode?: string; email?: string }>({});
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = () => {
    api
      .getEmails()
      .then((res) => {
        setUnreadCount(res.emails.filter((e) => !e.isRead).length);
      })
      .catch(() => {});
  };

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
      />

      <Routes>
        <Route path="/" element={<LandingPage onEmailActivity={refreshUnread} />} />
        <Route path="/join/:code" element={<JoinGamePage onEmailActivity={refreshUnread} />} />
        <Route path="/login" element={<LoginPage onEmailActivity={refreshUnread} />} />
        <Route
          path="/game/:code"
          element={
            <DashboardPage
              onEmailActivity={refreshUnread}
              onOpenMailroom={(opts) => openMailroom(opts)}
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
