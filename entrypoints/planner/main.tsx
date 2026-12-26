import '../../assets/planner.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { auditName } from '../../src/core/schema';
import { App } from '../../src/planner/App';
import { loadSavedState, loadTheme } from '../../src/planner/persistence';
import { sampleState } from '../../src/planner/state';

async function start() {
  const root = document.getElementById('root');
  if (!root) throw new Error('planner.html has no #root element.');
  const [saved, theme] = await Promise.all([loadSavedState(), loadTheme()]);
  const wantsSample = new URLSearchParams(location.search).get('source') === 'sample';
  createRoot(root).render(
    <StrictMode>
      <App
        initial={wantsSample ? sampleState() : saved}
        initialTheme={theme}
        savedAuditName={saved ? auditName(saved.audit) : null}
      />
    </StrictMode>,
  );
}

void start();
