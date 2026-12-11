import React, { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Footer } from './components/Footer';
import { GetAppModal } from './components/GetAppModal';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './context/AuthContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { AuthCallbackPage, LoginPage, SignupPage } from './pages/AuthPages';
import { BookingsPage } from './pages/BookingsPage';
import { CheckoutVerifyPage } from './pages/CheckoutVerifyPage';
import { ExplorePage } from './pages/ExplorePage';
import { LandingPage } from './pages/LandingPage';
import { LotDetailPage } from './pages/LotDetailPage';
import { OwnerPage } from './pages/OwnerPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

const StagePlaceholder: React.FC<{ title: string; subtitle: string }> = ({
  title,
  subtitle,
}) => (
  <div className="mx-auto max-w-4xl px-4 py-20 text-center">
    <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600">
      ParkSpot Web Shell Ready
    </span>
    <h1 className="mt-4 text-3xl font-bold text-navy">{title}</h1>
    <p className="mt-2 text-slate-600">{subtitle}</p>
  </div>
);

export const App: React.FC = () => {
  const [getAppOpen, setGetAppOpen] = useState(false);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
            <Navbar onOpenGetApp={() => setGetAppOpen(true)} />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/lots/:id" element={<LotDetailPage />} />
                <Route path="/bookings" element={<BookingsPage />} />
                <Route path="/checkout/verify" element={<CheckoutVerifyPage />} />
                <Route path="/checkout/espees/success" element={<CheckoutVerifyPage />} />
                <Route path="/checkout/espees/failed" element={<CheckoutVerifyPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/signup" element={<SignupPage />} />
                <Route path="/auth/callback" element={<AuthCallbackPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/owner" element={<OwnerPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route
                  path="*"
                  element={
                    <StagePlaceholder
                      title="Route coming in next Web stage"
                      subtitle="Use the navigation bar or open Get App to preview mobile store badges."
                    />
                  }
                />
              </Routes>
            </main>
            <Footer onOpenGetApp={() => setGetAppOpen(true)} />
            <GetAppModal
              open={getAppOpen}
              onClose={() => setGetAppOpen(false)}
            />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
