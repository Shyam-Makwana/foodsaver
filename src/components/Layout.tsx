import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useSession } from '../lib/session';
import { initials } from '../lib/format';
import { photoUrl } from '../lib/api';
import { Icon, Logo } from './Icon';

function useTheme() {
  const [theme, setTheme] = useState<string | undefined>(() => document.documentElement.dataset.theme);
  const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('fs-theme', next); } catch { /* private mode */ }
    setTheme(next);
  };
  return { dark, toggle };
}

export default function Layout() {
  const { user, unread } = useSession();
  const { dark, toggle } = useTheme();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <Link to="/" className="brand"><Logo />FoodSaver</Link>
          <nav className="nav" aria-label="Main">
            <NavLink to="/browse">Find food</NavLink>
            <NavLink to="/post">Post food</NavLink>
            {user && <NavLink to="/activity">Activity</NavLink>}
            <NavLink to="/leaderboard">Leaderboard</NavLink>
            <NavLink to="/how-it-works">How it works</NavLink>
          </nav>
          <div className="top-actions">
            <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon name={dark ? 'sun' : 'moon'} /></button>
            {user ? (
              <>
                <Link to="/inbox" className="icon-btn hide-mob" aria-label={`Inbox${unread ? `, ${unread} unread` : ''}`}>
                  <Icon name="bell" />{unread > 0 && <span className="count-dot num">{unread > 9 ? '9+' : unread}</span>}
                </Link>
                <Link to="/profile" className="avatar hide-mob" aria-label="Your profile">
                  {user.avatar_photo_id ? <img src={photoUrl(user.avatar_photo_id)} alt="" /> : initials(user.name)}
                </Link>
              </>
            ) : user === null ? (
              <><Link to="/login" className="btn btn-ghost btn-sm hide-mob">Log in</Link><Link to="/signup" className="btn btn-dark btn-sm">Sign up</Link></>
            ) : null}
          </div>
        </div>
      </header>
      <main id="main">
        <Suspense fallback={<div className="wrap page"><div className="skel" style={{ height: 40, width: '40%' }} /></div>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="foot">
        <div className="wrap">
          <p>Built to cut food waste in India. Started as a student project.</p>
          <nav aria-label="Footer">
            <Link to="/how-it-works">How it works</Link>
            <Link to="/leaderboard">Leaderboard</Link>
            <Link to="/how-it-works#contact">Contact</Link>
            <a href="https://github.com/Shyam-Makwana/FoodSaver" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
        </div>
      </footer>
      <nav className="tabbar" aria-label="Main">
        <NavLink to="/browse"><Icon name="search" />Find</NavLink>
        <NavLink to={user ? '/activity' : '/how-it-works'}><Icon name={user ? 'activity' : 'info'} />{user ? 'Activity' : 'How it works'}</NavLink>
        <NavLink to="/post" className="post-tab"><span className="plus"><Icon name="plus" /></span>Post</NavLink>
        <NavLink to="/inbox"><Icon name="bell" />Inbox{unread > 0 && <span className="count-dot num">{unread > 9 ? '9+' : unread}</span>}</NavLink>
        <NavLink to={user ? '/profile' : '/login'}><Icon name="user" />{user ? 'Profile' : 'Log in'}</NavLink>
      </nav>
    </>
  );
}
