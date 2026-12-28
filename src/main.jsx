// Cascade layer order — must stay the very first import, before any component
// pulls in CSS, so the layer order is fixed first (docs/css-architecture.md).
import './styles/layers.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App.jsx';
import { AuthProvider } from './shared/auth.jsx';
import { ThemeProvider } from './shared/theme.jsx';
import ServerGate from './components/ServerGate.jsx';
import AppErrorBoundary from './components/AppErrorBoundary.jsx';
import './styles/foundations/fonts.css';
import './styles/global.css';
import './styles/foundations/viewport-chrome.css';
import './styles/foundations/compact.css';
import './styles/foundations/typography-base.css';
import './styles/foundations/focus-visible.css';
import './styles/components/button.css';
import './styles/components/badge.css';
import './styles/components/alert.css';
import './styles/components/modal.css';
import './styles/components/form-shell.css';
import './styles/components/date-input.css';
import './styles/components/compact-range.css';
import './styles/components/module-sub-nav.css';
import './styles/patches/enterprise-polish.css';
import './styles/design-system.css';
import './styles/patches/consistency.css';
import './styles/components/select.css';
import './styles/components/control-inset.css';
import './styles/components/forms.css';
import './styles/components/filter-toolbar.css';
import './styles/components/master-list.css';
import './styles/components/list-table.css';
import './styles/components/search-field.css';
import './styles/components/app-error-boundary.css';
import './styles/patches/ui-system.css';
import './styles/patches/responsive.css';
import './styles/patches/mobile.css';
import { applyFinanceLocalResetIfNeeded } from './features/finance/clearFinanceLocalData.js';
import { installMobileTableLabels } from './shared/mobileTableLabels.js';
import { installStaleChunkReload } from './shared/staleChunkReload.js';
import { installImageUploadLimit } from './shared/imageCompression.js';
import UploadEditorHost from './components/uploadEditor/UploadEditorHost.jsx';
import { installUploadEditor } from './components/uploadEditor/uploadEditorBridge.js';

applyFinanceLocalResetIfNeeded();
// A tab left open across a deploy reloads once instead of showing a broken screen.
installStaleChunkReload();
installMobileTableLabels();
// Every image uploaded anywhere in the app is compressed to ≤ 1 MB first.
installImageUploadLimit();
// Images and PDFs picked anywhere in the app can be cropped and rotated first.
installUploadEditor();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary title="TYLO One could not load">
      <BrowserRouter>
        <ThemeProvider>
          <ServerGate>
            <AuthProvider>
              <App />
            </AuthProvider>
          </ServerGate>
          <UploadEditorHost />
        </ThemeProvider>
      </BrowserRouter>
    </AppErrorBoundary>
  </React.StrictMode>
);
