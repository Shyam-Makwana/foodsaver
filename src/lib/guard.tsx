import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useSession } from './session';

// Sends logged out visitors to log in, then back to where they were.
export function useRequireUser() {
  const { user } = useSession();
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    if (user === null) nav(`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`, { replace: true });
  }, [user, nav, loc]);
  return user ?? null;
}

export function useDemoStart() {
  const { demo, toast } = useSession();
  const nav = useNavigate();
  return async (role: 'donor' | 'receiver', next?: string) => {
    try {
      const u = await demo(role);
      toast(`You are now ${u.name.split(' ')[0]} from ${u.org_name}. This is demo data.`);
      nav(next ?? (role === 'donor' ? '/activity/donations' : '/browse'));
    } catch (e) {
      toast((e as Error).message);
    }
  };
}
