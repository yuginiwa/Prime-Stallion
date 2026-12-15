import Image from 'next/image';
import Link from 'next/link';
import { Cue, HowWeWork, ProjectCta } from '@/components/Sections';
import { team } from '@/content/profile';
import { photoPath, projects } from '@/content/projects';
import { siteOrigin } from '@/content/site';

export const metadata = {
  title: 'About',
  description:
    'Rooted in Dasmariñas, Cavite since 2021. Meet the Prime Stallion engineers, designers, and site leaders building across Luzon.',
  alternates: { canonical: siteOrigin ? '/about' : undefined },
};

export default function About() {
  const carmona = projects.find((p) => p.slug === 'carmona-renovation') ?? projects[0];
  const heroPhoto = carmona.photos[0];

  return (
    <>
      <section className="wrap section about split">
        <div>
          <Cue>About Prime Stallion</Cue>
          <h1>Rooted in Cavite.</h1>
          <p className="lede">
            We started in Dasmariñas in 2021. Today, our engineers, designers and site teams build homes, workplaces and infrastructure across Luzon.
          </p>
          <p>Cavite, Laguna, Batangas, Metro Manila, Rizal, Bulacan and Zambales.</p>
          <Link href="/projects" className="under">
            See our work
          </Link>
        </div>
        <div className="photo">
          <Image
            src={photoPath(carmona.slug, heroPhoto.file)}
            alt={heroPhoto.alt}
            fill
            sizes="(max-width: 890px) 100vw, 52vw"
            preload
          />
        </div>
      </section>

      <section className="muted" aria-labelledby="team-heading">
        <div className="wrap section">
          <h2 className="heading" id="team-heading">
            Meet the Team
          </h2>
          <div className="team">
            {team.map((member) => (
              <article key={member.name}>
                <div className="team-avatar">
                  <Image
                    src={member.photo}
                    alt={member.name}
                    fill
                    sizes="88px"
                  />
                </div>
                <h3>{member.name}</h3>
                <p>{member.role}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <HowWeWork />
      <ProjectCta />
    </>
  );
}
