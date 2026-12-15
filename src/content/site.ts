export const company = {
  name: 'Prime Stallion Construction and Development Inc.',
  shortName: 'Prime Stallion',
  tagline: 'Building Strength. Creating Legacy.',
  founded: 'August 2021',
  headquarters: 'Dasmariñas, Cavite',
  messenger: 'https://m.me/61565507044439',
  facebook: 'https://www.facebook.com/profile.php?id=61565507044439',
  qrCode: '/brand/messenger-qr.png',
  regions: ['Cavite', 'Laguna (Nuvali)', 'Batangas', 'Metro Manila', 'Rizal', 'Bulacan', 'Zambales'],
};

export const services = [
  {
    id: 'build',
    number: '01',
    name: 'Build',
    title: 'New home & structural construction',
    summary:
      'Build a residential home, loft, or cabin from the ground up — whether you already have plans or need design-and-build execution together.',
    scope: [
      'Ground-up construction',
      'Design and build with signed and sealed plans',
      'Residential unit construction',
      'M.E.P works and roofing systems',
    ],
    points: [
      'Lot location and approximate size',
      'Number of floors, rooms, and key features',
      'Whether architectural and engineering plans are ready',
    ],
    cta: 'Discuss a Build',
    inquiry: 'We’re planning a new build on [approximate lot size]. Our plans are [ready / not yet ready].',
    image: '/projects/avida-settings-nuvali/facade.webp',
    imageAlt: 'Completed two-storey home at Avida Settings Nuvali built by Prime Stallion',
    imageCredit: 'Avida Settings Nuvali · Laguna',
  },
  {
    id: 'renovate',
    number: '02',
    name: 'Renovate',
    title: 'Property renovations & interior fit-outs',
    summary:
      'Transform an existing house, condominium, or commercial space — from façade upgrades and extensions to bespoke cabinetry, ceilings, and gates.',
    scope: [
      'Home renovations',
      'Condo renovations',
      'Gates and fences',
      'Hardscaping',
      'Commercial & office fit-outs, cabinetry, and ceilings',
    ],
    points: [
      'Property type and areas you want to upgrade',
      'What you want to keep, extend, or replace',
      'Any subdivision, condo, or building admin guidelines',
    ],
    cta: 'Discuss a Renovation',
    inquiry: 'We want to renovate [home, condo, or commercial space] or improve [interior, façade, gates, or outdoor areas].',
    image: '/projects/carmona-renovation/facade.webp',
    imageAlt: 'Renovated two-storey façade and balcony at Carmona Estates',
    imageCredit: 'Carmona Estates · Cavite',
  },
  {
    id: 'develop',
    number: '03',
    name: 'Develop',
    title: 'Civil works, housing & site development',
    summary:
      'Execute housing development, concrete road pavements, curbs and gutters, stormwater drainage, and industrial floor slabs with disciplined site management.',
    scope: [
      'Housing development',
      'Roads and gutters',
      'Stormwater drainage',
      'Industrial slabs, retaining walls & commercial steel roofing',
    ],
    points: [
      'Site location, approximate area, and intended use',
      'Civil, road, slab, drainage, or housing scope required',
      'Whether technical plans or BOQ documents are available',
    ],
    cta: 'Discuss a Development Project',
    inquiry: 'We’re planning [housing or site development, road, gutter, slab, or drainage work]. Site plans are [available / not yet available].',
    image: '/projects/fpip-batangas/site-overview.webp',
    imageAlt: 'Concrete road and site development civil works at FPIP Batangas',
    imageCredit: 'FPIP · Sto. Tomas, Batangas',
  },
  {
    id: 'landscape',
    number: '04',
    name: 'Landscape & Exterior',
    title: 'Landscapes, hardscape & specialized works',
    summary:
      'Elevate outdoor spaces with walkways, rock gardens, waterfalls, vertical greenery, glass and aluminum works, and architectural lighting.',
    scope: [
      'Walkways, pavers & landscape flooring',
      'Waterfalls, grottos, rock gardens & vertical greenery',
      'Glass, aluminum & steel fabrication',
      'Architectural & exterior lighting installation',
    ],
    points: [
      'Outdoor area dimensions and current ground condition',
      'Desired features (pavers, greenery, water features, fencing, lighting)',
      'Any reference photos or HOA exterior guidelines',
    ],
    cta: 'Discuss Exterior & Landscaping',
    inquiry: 'We want to improve our exterior/landscape with [walkways, hardscape, greenery, water features, or glass/steel works].',
    image: '/projects/amaia-series-nuvali/walkways-landscaping.webp',
    imageAlt: 'Curved concrete pedestrian walkways, bollard lights, and green landscaping at Amaia Series Nuvali',
    imageCredit: 'Amaia Series Nuvali · Laguna',
  },
] as const;

export type Service = (typeof services)[number];
export type ServiceId = Service['id'];

export const navigation = [
  { href: '/about', label: 'About' },
  { href: '/services', label: 'Services' },
  { href: '/projects', label: 'Projects' },
  { href: '/contact', label: 'Contact' },
] as const;

export const heroStats = [
  { value: '2021', label: 'Founded in Dasmariñas, Cavite' },
  { value: '20', label: 'Documented portfolio projects' },
  { value: '7', label: 'Provinces & metro areas served' },
  { value: '4', label: 'Core engineering & build lanes' },
] as const;

export const siteOrigin = process.env.SITE_URL?.replace(/\/$/, '');
export const canIndex = Boolean(
  siteOrigin &&
    process.env.SITE_INDEXABLE === 'true' &&
    (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production'),
);
