import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// /?supabase-auth=1: standalone account page (password recovery link lands here).
// /?importar-seller=1: import of the Leitor do Seller export (admin).
const SupabaseAuthPanel = lazy(() =>
  import('./components/auth/SupabaseAuthPanel.tsx').then((m) => ({ default: m.SupabaseAuthPanel }))
);
const SellerDataImportPage = lazy(() =>
  import('./components/seller/SellerDataImportPage.tsx').then((m) => ({ default: m.SellerDataImportPage }))
);
const query = new URLSearchParams(window.location.search);
const isSupabaseAuthRoute = query.has('supabase-auth');
const isSellerImportRoute = query.has('importar-seller');

createRoot(document.getElementById('root')!).render(
  isSupabaseAuthRoute ? (
    <Suspense fallback={null}>
      <SupabaseAuthPanel />
    </Suspense>
  ) : isSellerImportRoute ? (
    <Suspense fallback={null}>
      <SellerDataImportPage />
    </Suspense>
  ) : (
    <App />
  )
);
