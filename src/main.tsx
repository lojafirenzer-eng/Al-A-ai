import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Supabase migration (docs/SUPABASE.md): the new login is reachable at
// /?supabase-auth=1 while the platform still runs on Firebase.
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
