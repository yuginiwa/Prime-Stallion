import Link from 'next/link';
import { Eyebrow, PageIntro, ProjectCta } from '@/components/Sections';
import { team, teamRoots } from '@/content/profile';
import { company, siteOrigin } from '@/content/site';

export const metadata = { title: 'About the Company', description: 'Meet the Prime Stallion team and learn about its construction, renovation, civil works and landscaping capabilities.', alternates: { canonical: siteOrigin ? '/about' : undefined } };

export default function About() {
  return <>
    <PageIntro label="Company profile" title="About Prime Stallion." body={company.name} />
    <section className="wrap section about-strip" aria-labelledby="our-story">
      <div><Eyebrow>Our story</Eyebrow><h2 id="our-story">Rooted in Cavite.</h2></div>
      <div><p>{teamRoots} Engr. Annalyn Toledo and Engr. Cecil Martin Bajaro helped start the team.</p><p>Today, Prime Stallion works across residential design-build, renovations and fit-outs, civil and site works, and exterior landscaping.</p><Link className="text-link" href="/services#capabilities">Explore all capabilities <span aria-hidden="true">↗</span></Link></div>
    </section>
    <section className="section light" aria-labelledby="our-team"><div className="wrap">
      <div className="section-heading"><div><Eyebrow>Leadership and project team</Eyebrow><h2 id="our-team">Meet the team</h2></div></div>
      <ul className="profile-list profile-team" role="list">{team.map((member)=><li key={member.name}><h3>{member.name}</h3><p>{member.role}</p></li>)}</ul>
    </div></section>
    <section className="wrap section about-strip" aria-labelledby="our-commitment">
      <div><Eyebrow>Our commitment</Eyebrow><h2 id="our-commitment">How we work.</h2></div>
      <div><p>We keep clients informed as work progresses, collaborate on decisions, and put safety and careful workmanship first. Tell us the location, the work you have in mind, and whether you already have plans so we can discuss what the project needs.</p><Link className="text-link" href="/projects">See our project references <span aria-hidden="true">↗</span></Link></div>
    </section>
    <ProjectCta />
  </>;
}
