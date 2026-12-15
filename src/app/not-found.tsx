import Link from 'next/link';
import { Cue } from '@/components/Sections';

export default function NotFound() {
  return (
    <section className="wrap section">
      <Cue>404 · Page not found</Cue>
      <h1 style={{ marginTop: '20px' }}>That page isn’t here.</h1>
      <p className="lede">
        Return to the homepage or explore the projects in our portfolio.
      </p>
      <div className="buttons" style={{ marginTop: '30px' }}>
        <Link href="/" className="btn gold">
          Back to Home
        </Link>
        <Link href="/projects" className="btn black">
          Explore Projects
        </Link>
      </div>
    </section>
  );
}
