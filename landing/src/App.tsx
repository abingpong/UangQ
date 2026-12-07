import { CtaFooter } from './components/CtaFooter';
import { FeatureShowcase } from './components/FeatureShowcase';
import { Hero } from './components/Hero';
import { Navbar } from './components/Navbar';

export default function App() {
  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <Navbar />
      <main>
        <Hero />
        <FeatureShowcase />
      </main>
      <CtaFooter />
    </div>
  );
}
