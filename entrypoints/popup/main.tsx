import '../../assets/theme.css';
import './popup.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { readValid } from '../../src/platform/storage';
import { App } from './App';
import { getActivePage } from './active-page';

async function start() {
  const root = document.getElementById('root');
  if (!root) throw new Error('popup.html has no #root element.');
  const [initialAudit, page, theme] = await Promise.all([
    readValid.audit(),
    getActivePage(),
    readValid.theme(),
  ]);
  createRoot(root).render(
    <StrictMode>
      <App initialAudit={initialAudit} page={page} theme={theme} />
    </StrictMode>,
  );
}

void start();
