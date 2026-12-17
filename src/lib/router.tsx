import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

interface RouteLocation {
  pathname: string;
  hash: string;
}

interface RouterContextValue extends RouteLocation {
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function parsePath(raw: string): RouteLocation {
  const hashIndex = raw.indexOf('#');
  const beforeHash = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const hash = hashIndex >= 0 ? raw.slice(hashIndex) : '';
  const queryIndex = beforeHash.indexOf('?');
  const pathnameRaw = queryIndex >= 0 ? beforeHash.slice(0, queryIndex) : beforeHash;
  const pathname = pathnameRaw.length > 1 ? pathnameRaw.replace(/\/+$/, '') : pathnameRaw || '/';
  return { pathname, hash };
}

function scrollToHash(hash: string) {
  if (!hash) {
    return false;
  }
  const id = hash.replace(/^#/, '');
  const el = document.getElementById(id);
  if (el) {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    return true;
  }
  return false;
}

export function RouterProvider({
  children,
  initialPath = '/',
}: {
  children: ReactNode;
  initialPath?: string;
}) {
  const [location, setLocation] = useState<RouteLocation>(() => {
    if (typeof window === 'undefined') {
      return parsePath(initialPath);
    }
    return parsePath(`${window.location.pathname}${window.location.hash}`);
  });

  useEffect(() => {
    const handlePopState = () => {
      const next = parsePath(`${window.location.pathname}${window.location.hash}`);
      setLocation(next);
      if (next.hash) {
        window.requestAnimationFrame(() => scrollToHash(next.hash));
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (location.hash) {
      window.requestAnimationFrame(() => scrollToHash(location.hash));
    }
  }, [location.pathname, location.hash]);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    if (typeof window === 'undefined') {
      return;
    }

    const currentPath = window.location.pathname;
    const targetUrl = to.startsWith('#') ? `${currentPath}${to}` : to;
    const next = parsePath(targetUrl);

    if (options?.replace) {
      window.history.replaceState(null, '', targetUrl);
    } else if (`${window.location.pathname}${window.location.hash}` !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
    }

    setLocation(next);

    if (next.hash) {
      window.requestAnimationFrame(() => scrollToHash(next.hash));
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  return (
    <RouterContext.Provider value={{ ...location, navigate }}>{children}</RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return ctx;
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
}

export function Link({ to, onClick, target, ...rest }: LinkProps) {
  const { navigate } = useRouter();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      (target && target !== '_self')
    ) {
      return;
    }
    if (/^(https?:|mailto:|tel:)/.test(to)) {
      return;
    }
    event.preventDefault();
    navigate(to);
  };

  return <a href={to} target={target} onClick={handleClick} {...rest} />;
}
