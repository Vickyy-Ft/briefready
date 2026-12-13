import { useEffect, useState } from 'react';
import App from './App';
import { ClientPortal } from './components/ClientPortal';
import { readPortalToken } from './share/client';

/**
 * Pick the app shell or the client portal from the URL hash. A pasted client
 * link can change only the hash in an already-open tab, so re-read it instead
 * of deciding once at boot.
 */
export function Root() {
  const [hash, setHash] = useState(() => window.location.hash);

  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const portalToken = readPortalToken(hash);
  return portalToken ? (
    <ClientPortal key={portalToken} token={portalToken} />
  ) : (
    <App />
  );
}
