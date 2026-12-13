import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ClientPortal } from './components/ClientPortal';
import { readPortalToken } from './share/client';
import './index.css';

const portalToken = readPortalToken(window.location.hash);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    {portalToken ? <ClientPortal token={portalToken} /> : <App />}
  </StrictMode>,
);
