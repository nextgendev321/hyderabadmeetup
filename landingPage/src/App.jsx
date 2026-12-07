import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import { AgeGate, FloatingContact, ScrollProgress } from './components/Chrome.jsx';
import Home from './pages/Home.jsx';
import { EventDetailPage, EventsPage } from './pages/Events.jsx';
import { AreaDetailPage, AreasPage } from './pages/Areas.jsx';
import { AboutPage, ContactPage, LegalPage, NotFoundPage, PricingPage, ServicesPage } from './pages/InfoPages.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** Old /events/:slug links (bookmarks, search results) keep working. */
function OldProfileRedirect() {
  const { slug } = useParams();
  return <Navigate to={`/profiles/${slug}`} replace />;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <ScrollProgress />
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/profiles" element={<EventsPage />} />
          <Route path="/profiles/:slug" element={<EventDetailPage />} />
          {/* Old addresses (bookmarks, search results) keep working. */}
          <Route path="/events" element={<Navigate to="/profiles" replace />} />
          <Route path="/events/:slug" element={<OldProfileRedirect />} />
          <Route path="/profile" element={<Navigate to="/profiles" replace />} />
          <Route path="/profile/:slug" element={<OldProfileRedirect />} />
          <Route path="/locations" element={<AreasPage />} />
          <Route path="/locations/:slug" element={<AreaDetailPage />} />
          <Route path="/areas/*" element={<Navigate to="/locations" replace />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/legal/:slug" element={<LegalPage />} />
          <Route path="/terms" element={<Navigate to="/legal/terms" replace />} />
          <Route path="/privacy" element={<Navigate to="/legal/privacy" replace />} />
          <Route path="/disclaimer" element={<Navigate to="/legal/disclaimer" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <Footer />
      <FloatingContact />
      <AgeGate />
    </>
  );
}
