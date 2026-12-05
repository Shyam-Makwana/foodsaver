import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import './styles.css';
import { SessionProvider } from './lib/session';
import Layout from './components/Layout';
import Home from './pages/Home';

const Browse = lazy(() => import('./pages/Browse'));
const Listing = lazy(() => import('./pages/Listing'));
const Post = lazy(() => import('./pages/Post'));
const Activity = lazy(() => import('./pages/Activity'));
const RequestPage = lazy(() => import('./pages/Request'));
const Inbox = lazy(() => import('./pages/Inbox'));
const Profile = lazy(() => import('./pages/Profile'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const About = lazy(() => import('./pages/About'));
const Auth = lazy(() => import('./pages/Auth'));
const NotFound = lazy(() => import('./pages/NotFound'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="browse" element={<Browse />} />
            <Route path="food/:id" element={<Listing />} />
            <Route path="food/:id/edit" element={<Post />} />
            <Route path="post" element={<Post />} />
            <Route path="activity" element={<Activity />} />
            <Route path="activity/:tab" element={<Activity />} />
            <Route path="requests/:id" element={<RequestPage />} />
            <Route path="inbox" element={<Inbox />} />
            <Route path="profile" element={<Profile />} />
            <Route path="leaderboard" element={<Leaderboard />} />
            <Route path="how-it-works" element={<About />} />
            <Route path="login" element={<Auth mode="login" />} />
            <Route path="signup" element={<Auth mode="signup" />} />
            <Route path="forgot" element={<Auth mode="forgot" />} />
            <Route path="reset/:token" element={<Auth mode="reset" />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  </StrictMode>,
);
