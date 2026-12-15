import type { ServiceId } from '@/content/site';

export type ProjectCategory = 'build' | 'renovate' | 'commercial' | 'develop' | 'ongoing';

export type ProjectPhoto = {
  file: string;
  alt: string;
  caption: string;
  stage?: string;
};

export type Project = {
  slug: string;
  title: string;
  location: string;
  province: string;
  year: string;
  status: 'Completed' | 'Ongoing';
  statusDetail: string;
  category: ProjectCategory;
  categoryLabel: string;
  lane: ServiceId;
  featured?: boolean;
  heroSlide?: boolean;
  summary: string;
  description: string;
  scope: string[];
  photos: [ProjectPhoto, ...ProjectPhoto[]];
};

export const projectCategories: { id: 'all' | ProjectCategory; label: string }[] = [
  { id: 'all', label: 'All Projects' },
  { id: 'build', label: 'Build' },
  { id: 'renovate', label: 'Renovate & Interiors' },
  { id: 'commercial', label: 'Commercial & Industrial' },
  { id: 'develop', label: 'Civil & Site Dev' },
  { id: 'ongoing', label: 'Ongoing' },
];

export const projects: Project[] = [
  {
    slug: 'avida-settings-nuvali',
    title: 'Avida Settings Nuvali',
    location: 'Nuvali, Laguna',
    province: 'Laguna',
    year: '2025',
    status: 'Completed',
    statusDetail: 'Completed residential design & build',
    category: 'build',
    categoryLabel: 'Build',
    lane: 'build',
    featured: true,
    heroSlide: true,
    summary: 'Ground-up two-storey modern residence featuring timber-toned soffits, glass balcony railings, and a custom slatted steel gate.',
    description:
      'Prime Stallion designed and constructed this two-storey modern residence at Avida Settings Nuvali from early excavation and structural footing reinforcement through to the finished front façade, glass balcony panels, warm wood soffit eaves, and custom perimeter gate.',
    scope: [
      'Architectural residential design & build',
      'Excavation, footing reinforcement & structural concrete frame',
      'Modern front façade with wood-grain soffits and glass balcony railings',
      'Custom horizontal steel perimeter gate and masonry fence',
    ],
    photos: [
      {
        file: 'facade.webp',
        alt: 'Avida Settings Nuvali home showing the finished front façade with balcony glass panels and steel gate',
        caption: 'Finished front façade with balcony glass panels and custom steel gate',
        stage: 'Completed',
      },
      {
        file: 'groundworks.webp',
        alt: 'Early groundworks with excavation and column reinforcement at Avida Settings Nuvali',
        caption: 'Early groundworks — excavation and steel reinforcement',
        stage: 'Structural',
      },
    ],
  },
  {
    slug: 'carmona-renovation',
    title: 'Carmona Estates',
    location: 'Carmona, Cavite',
    province: 'Cavite',
    year: '2025',
    status: 'Completed',
    statusDetail: 'Completed residential renovation & bespoke interiors',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    featured: true,
    heroSlide: true,
    summary: 'Comprehensive two-storey façade upgrade with fluted exterior cladding, slatted wood ceilings, walk-in closet cabinetry, and custom bedroom joinery.',
    description:
      'Across our 2025 Carmona Estates works, Prime Stallion transformed both exterior architecture and interior living spaces — pairing fluted wood-tone cladding, stone masonry accents, and recessed soffits with bespoke bedroom wall panelling, custom entertainment/wardrobe cabinetry, and a full walk-in closet.',
    scope: [
      'Two-storey façade and balcony renovation with fluted exterior cladding',
      'Bespoke bedroom cabinetry, geometric accent headboards, and walk-in closet',
      'Slatted wood stairwell ceiling, soffits, and architectural lighting',
      'Interior tiling, painting, and perimeter steel gate finishes',
    ],
    photos: [
      {
        file: 'facade.webp',
        alt: 'Carmona Estates home showing the renovated façade and second-floor balcony',
        caption: 'Renovated façade, stone accents, and second-floor balcony',
        stage: 'Exterior',
      },
      {
        file: 'balcony.webp',
        alt: 'Second-floor balcony and fluted cladding detail at Carmona Estates',
        caption: 'Second-floor balcony and exterior finish detail',
        stage: 'Exterior',
      },
      {
        file: 'interior.webp',
        alt: 'Renovated bright interior room at Carmona Estates',
        caption: 'Renovated interior room finishes',
        stage: 'Interior',
      },
      {
        file: 'accent-bedroom.webp',
        alt: 'Master bedroom featuring geometric wood headboard, warm lighting, and sliding glass balcony door',
        caption: 'Master bedroom with custom geometric headboard and wood ceiling',
        stage: 'Joinery',
      },
      {
        file: 'walk-in-closet.webp',
        alt: 'Full-height custom white walk-in closet cabinetry with skylight lighting',
        caption: 'Custom full-height walk-in closet cabinetry',
        stage: 'Joinery',
      },
      {
        file: 'slatted-stairwell.webp',
        alt: 'Slatted timber stairwell ceiling and wall cladding with recessed pin lights',
        caption: 'Slatted timber stairwell cladding with warm downlights',
        stage: 'Interior',
      },
      {
        file: 'fluted-cladding.webp',
        alt: 'Vertical fluted exterior wall cladding and wall sconce detail',
        caption: 'Fluted exterior cladding and sconce lighting detail',
        stage: 'Exterior',
      },
      {
        file: 'bedroom-cabinetry.webp',
        alt: 'Built-in wood bedroom media console and wardrobe cabinets',
        caption: 'Built-in wood bedroom cabinetry and media wall',
        stage: 'Joinery',
      },
      {
        file: 'soffit-ceiling.webp',
        alt: 'Wood-grain slatted porch soffit ceiling above stone-clad entry',
        caption: 'Warm wood-grain entry soffit ceiling',
        stage: 'Exterior',
      },
    ],
  },
  {
    slug: 'fpip-batangas',
    title: 'FPIP – Batangas',
    location: 'Sto. Tomas, Batangas',
    province: 'Batangas',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed civil works & industrial concrete slabs',
    category: 'develop',
    categoryLabel: 'Civil & Site Dev',
    lane: 'develop',
    featured: true,
    heroSlide: true,
    summary: 'Heavy-duty civil works, road compaction, curved concrete curbs and gutters, and steel-reinforced industrial warehouse floor slabs.',
    description:
      'At First Philippine Industrial Park (FPIP) in Sto. Tomas, Batangas, Prime Stallion executed extensive site civil works and interior industrial slab concreting — covering sub-base roller compaction, curved curb and gutter steel reinforcement, drainage trenches, rebar mesh installation, and smooth power-troweled concrete warehouse flooring.',
    scope: [
      'Sub-base grading and vibratory roller compaction',
      'Curved concrete curbs, gutters, and perimeter drainage trenches',
      'Steel rebar mesh fabrication and high-volume concrete pumping',
      'Industrial warehouse concrete floor slab pouring and finishing',
    ],
    photos: [
      {
        file: 'site-overview.webp',
        alt: 'Aerial site view of civil works and paved concrete perimeter at FPIP Batangas',
        caption: 'Site overview of concrete civil works at FPIP Batangas',
        stage: 'Site Works',
      },
      {
        file: 'finished-industrial-slab.webp',
        alt: 'Completed smooth concrete industrial floor slab inside FPIP Batangas facility',
        caption: 'Completed smooth industrial concrete floor slab',
        stage: 'Completed',
      },
      {
        file: 'rebar-mesh-pour.webp',
        alt: 'Rebar mesh reinforcement and concrete pumping hose for industrial floor slab',
        caption: 'Interior rebar mesh reinforcement and concrete pumping',
        stage: 'Structural',
      },
      {
        file: 'concrete-slab-pour.webp',
        alt: 'Large brushed exterior concrete slab pouring and leveling by crew',
        caption: 'Exterior concrete slab pouring and broom finish',
        stage: 'Concreting',
      },
      {
        file: 'curb-gutter-rebar.webp',
        alt: 'Curved steel reinforcement cages laid for road curb and gutter',
        caption: 'Curved curb and gutter steel reinforcement',
        stage: 'Civil',
      },
      {
        file: 'road-compaction.webp',
        alt: 'Vibratory road roller compacting access road sub-base',
        caption: 'Access road sub-base compaction with vibratory roller',
        stage: 'Earthworks',
      },
      {
        file: 'gutter-trench.webp',
        alt: 'Crew operating plate compactor along concrete drainage gutter trench',
        caption: 'Drainage trench preparation and plate compaction',
        stage: 'Drainage',
      },
      {
        file: 'warehouse-floor-finish.webp',
        alt: 'Wide finished concrete floor inside industrial building',
        caption: 'Finished warehouse floor bay ready for operations',
        stage: 'Completed',
      },
    ],
  },
  {
    slug: 'glass-house-loft',
    title: 'Glass House – Single Storey with Loft',
    location: 'Metro Manila',
    province: 'Metro Manila',
    year: '2024',
    status: 'Completed',
    statusDetail: 'Completed residential loft build',
    category: 'build',
    categoryLabel: 'Build',
    lane: 'build',
    featured: true,
    heroSlide: true,
    summary: 'Compact modern single-storey residence with a pitched wood-lined vaulted ceiling, structural steel mezzanine loft, and full ground-level kitchen.',
    description:
      'Built from raw CHB masonry and reinforced columns in Metro Manila, this single-storey home maximizes vertical volume with a pitched dark-timber ceiling, minimalist black steel mezzanine loft railing, integrated ground-floor kitchenette, and clean gated carport.',
    scope: [
      'Ground-up residential masonry and structural column construction',
      'Steel-framed mezzanine loft deck, staircase, and minimalist railings',
      'Pitched wood-clad vaulted ceiling and pendant lighting',
      'Ground-floor modular kitchen counter and gated driveway',
    ],
    photos: [
      {
        file: 'loft-facade.webp',
        alt: 'Completed modern single-storey loft home façade with pitched roof and gated entry',
        caption: 'Completed front elevation with vaulted roofline and carport',
        stage: 'Completed',
      },
      {
        file: 'mezzanine-interior.webp',
        alt: 'Interior view of mezzanine loft steel railing, pitched wood ceiling, and kitchenette below',
        caption: 'Mezzanine loft steel railing, warm wood ceiling, and kitchenette',
        stage: 'Interior',
      },
      {
        file: 'structural-masonry.webp',
        alt: 'Early structural blockwork and column formwork stage of the Glass House Loft build',
        caption: 'Structural masonry walls and column formwork stage',
        stage: 'Structural',
      },
    ],
  },
  {
    slug: 'amaia-series-nuvali',
    title: 'Amaia Series Nuvali',
    location: 'Nuvali, Laguna',
    province: 'Laguna',
    year: '2025–2026',
    status: 'Ongoing',
    statusDetail: 'Ongoing site landscaping, hardscape & residential exterior works',
    category: 'ongoing',
    categoryLabel: 'Ongoing',
    lane: 'landscape',
    featured: true,
    heroSlide: true,
    summary: 'Ongoing site development and landscaping featuring curved pedestrian walkways, terraced retaining walls, bollard lighting, and residential exterior works.',
    description:
      'Listed as an active ongoing engagement in Nuvali, Laguna, our Amaia Series Nuvali scope encompasses curved brushed-concrete walkways, exterior bollard lighting, terraced retaining walls, amenity lawn hardscaping, perimeter sports-court fencing, and residential driveway and side-yard reference builds.',
    scope: [
      'Curved concrete pedestrian walkways and amenity lawn stepping pavers',
      'Terraced concrete landscape retaining walls and drainage grading',
      'Exterior pathway bollard lighting and ornamental grass planting',
      'Perimeter fencing and residential driveway/side-yard exterior works',
    ],
    photos: [
      {
        file: 'walkways-landscaping.webp',
        alt: 'Curved concrete pedestrian walkways with bollard lights and lush green turf at Amaia Series Nuvali',
        caption: 'Curved concrete pedestrian walkways, bollard lights, and turf',
        stage: 'Ongoing',
      },
      {
        file: 'amenity-lawn.webp',
        alt: 'Amenity building front lawn with linear concrete pavers and tropical plantings',
        caption: 'Amenity building approach with linear pavers and plantings',
        stage: 'Ongoing',
      },
      {
        file: 'retaining-wall-fence.webp',
        alt: 'Concrete perimeter retaining wall topped with steel mesh sports fence and flowers',
        caption: 'Concrete retaining wall and perimeter steel mesh fencing',
        stage: 'Site Works',
      },
      {
        file: 'terraced-grounds.webp',
        alt: 'Terraced concrete landscape walls framing open green lawn',
        caption: 'Terraced concrete landscape walls and graded open lawn',
        stage: 'Landscape',
      },
      {
        file: 'paved-driveway-ref.webp',
        alt: 'Residential patterned concrete driveway pavers and planter box reference',
        caption: '2025 residential paved driveway and side planter reference',
        stage: 'Reference',
      },
      {
        file: 'side-yard-ref.webp',
        alt: 'Side yard concrete stepping stones and wood-slat privacy fence',
        caption: '2025 side yard stepping pavers and privacy fence reference',
        stage: 'Reference',
      },
    ],
  },
  {
    slug: 'rm-mall-zambales',
    title: 'RM Mall',
    location: 'Castillejos, Zambales',
    province: 'Zambales',
    year: '2025',
    status: 'Completed',
    statusDetail: 'Completed commercial roofing & structural steel rehabilitation',
    category: 'commercial',
    categoryLabel: 'Commercial',
    lane: 'develop',
    featured: true,
    summary: 'Large-scale commercial mall roof deck rehabilitation, structural steel truss assembly, and long-span weatherproof metal roofing installation.',
    description:
      'For RM Mall in Castillejos, Zambales, Prime Stallion executed a complete commercial roofing rehabilitation — replacing weathered roof sheets with continuous long-span coated metal roofing, reinforcing structural steel roof trusses and skylight framing, and waterproofing commercial drainage parapets.',
    scope: [
      'Assessment and removal of weathered commercial roofing panels',
      'Structural steel roof truss and raised skylight framing works',
      'Long-span commercial metal roofing sheet installation and sealing',
      'Roof deck gutter waterproofing and parapet finishing',
    ],
    photos: [
      {
        file: 'new-metal-roofing.webp',
        alt: 'Newly installed expansive white long-span metal roof deck at RM Mall Zambales',
        caption: 'Completed expansive long-span commercial metal roofing',
        stage: 'Completed',
      },
      {
        file: 'commercial-frontage.webp',
        alt: 'RM Mall commercial building frontage along main road in Castillejos, Zambales',
        caption: 'RM Mall commercial frontage in Castillejos, Zambales',
        stage: 'Overview',
      },
      {
        file: 'steel-truss-framing.webp',
        alt: 'Raised structural steel roof truss framing above mall roof deck',
        caption: 'Structural steel truss and skylight framing assembly',
        stage: 'Steel Works',
      },
      {
        file: 'roof-deck-span.webp',
        alt: 'Full-length view of completed commercial roof deck metal panels',
        caption: 'Full-span commercial roof deck alignment and drainage',
        stage: 'Completed',
      },
      {
        file: 'rooftop-completion.webp',
        alt: 'Finished commercial roof line under clear Zambales skies',
        caption: 'Completed rooftop weatherproofing and parapet finish',
        stage: 'Completed',
      },
      {
        file: 'before-rehab.webp',
        alt: 'Weathered and corroded existing mall roof deck prior to rehabilitation',
        caption: 'Pre-rehabilitation condition of existing roof deck',
        stage: 'Before',
      },
    ],
  },
  {
    slug: 'teresa-subdivision',
    title: 'Teresa Subdivision',
    location: 'Teresa, Rizal',
    province: 'Rizal',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed housing construction & subdivision roadworks',
    category: 'develop',
    categoryLabel: 'Civil & Site Dev',
    lane: 'develop',
    summary: 'Multi-unit residential subdivision housing construction paired with concrete road pavements, curbs, and hillside drainage works.',
    description:
      'In Teresa, Rizal, Prime Stallion delivered two-storey residential subdivision housing units alongside concrete subdivision roadways, curbs, gutters, and slope-adjacent site preparation.',
    scope: [
      'Two-storey residential subdivision unit construction',
      'Concrete subdivision road pavement pouring',
      'Roadside curbs, gutters, and surface drainage channeling',
      'Exterior plastering, painting, and site grading',
    ],
    photos: [
      {
        file: 'housing-unit.webp',
        alt: 'Completed two-storey residential unit overlooking paved subdivision road in Teresa, Rizal',
        caption: 'Completed two-storey subdivision residential unit and paved road',
        stage: 'Completed',
      },
      {
        file: 'subdivision-road.webp',
        alt: 'Row of completed subdivision homes lining a newly concreted road and curb line',
        caption: 'Subdivision row housing along newly paved concrete road',
        stage: 'Roadworks',
      },
    ],
  },
  {
    slug: 'bolasco-farm',
    title: 'Bolasco Farm',
    location: 'Angat, Bulacan',
    province: 'Bulacan',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed farm cabin build, carport & perimeter works',
    category: 'build',
    categoryLabel: 'Build',
    lane: 'build',
    summary: 'Turnkey modern farm retreat cabin with finished bedroom, kitchenette, tiled bath, freestanding steel carport, firepit lounge, and perimeter fencing.',
    description:
      'Set amidst mature trees in Angat, Bulacan, the Bolasco Farm project combined residential cabin construction with outdoor lifestyle amenities — including a structural steel carport canopy, concrete-and-steel perimeter wall, gravel firepit gathering space, and a turnkey modern interior with kitchenette and tiled bath.',
    scope: [
      'Ground-up farm cabin residential construction',
      'Freestanding structural steel carport canopy',
      'Concrete masonry and horizontal steel-slat perimeter fence',
      'Turnkey interior bedroom, modular kitchenette, bathroom, and firepit lounge',
    ],
    photos: [
      {
        file: 'farm-cabin.webp',
        alt: 'Completed modern earth-toned farm cabin under shade trees at Bolasco Farm',
        caption: 'Completed modern farm cabin exterior',
        stage: 'Exterior',
      },
      {
        file: 'steel-carport.webp',
        alt: 'Freestanding dark steel carport canopy over gravel parking pad',
        caption: 'Freestanding structural steel carport canopy',
        stage: 'Steel Works',
      },
      {
        file: 'outdoor-lounge.webp',
        alt: 'Circular outdoor firepit and seating area on the farm grounds',
        caption: 'Outdoor firepit gathering area and landscaping',
        stage: 'Exterior',
      },
      {
        file: 'perimeter-fence.webp',
        alt: 'Concrete perimeter wall with matte horizontal steel fence slats',
        caption: 'Perimeter concrete wall and slatted steel fencing',
        stage: 'Fencing',
      },
      {
        file: 'cabin-interior.webp',
        alt: 'Finished cabin bedroom and compact dark-cabinet kitchenette',
        caption: 'Finished cabin bedroom and built-in kitchenette',
        stage: 'Interior',
      },
      {
        file: 'cabin-bathroom.webp',
        alt: 'Modern tiled bathroom with dark wood vanity, vessel sink, and fixtures',
        caption: 'Tiled bathroom with custom vanity and fixtures',
        stage: 'Interior',
      },
    ],
  },
  {
    slug: 'amaia-series-vermosa',
    title: 'Amaia Series Vermosa',
    location: 'Imus, Cavite',
    province: 'Cavite',
    year: '2023 & 2025',
    status: 'Completed',
    statusDetail: 'Completed residential renovations & interior fit-outs',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Multi-phase residential upgrades in Imus featuring modern façades, glass balcony rails, recessed cove ceilings, modular kitchens, and wood flooring.',
    description:
      'Across both 2023 and 2025 phases at Amaia Series Vermosa in Imus, Cavite, Prime Stallion delivered turnkey residential renovations — upgrading front elevations with glass balcony railings and custom steel gates while transforming interiors with recessed cove-lit ceilings, open living-dining fit-outs, kitchen cabinetry, and warm wood flooring.',
    scope: [
      'Front façade upgrades, balcony glass railings, and custom steel gates',
      'Recessed gypsum cove ceilings with indirect warm lighting',
      'Living, dining, and modular kitchen interior fit-outs',
      'Bedroom wood flooring, staircase finishing, and repainting',
    ],
    photos: [
      {
        file: 'facade-2025.webp',
        alt: '2025 renovated white façade with balcony glass railing and matte steel gate at Amaia Series Vermosa',
        caption: '2025 façade upgrade with balcony glass and custom gate',
        stage: '2025 Phase',
      },
      {
        file: 'interior-2025.webp',
        alt: '2025 open kitchen and living room with recessed cove ceiling lights',
        caption: '2025 open kitchen, dining, and cove-lit ceiling',
        stage: '2025 Phase',
      },
      {
        file: 'bedroom-2025.webp',
        alt: '2025 renovated bedroom with warm wood plank flooring and cove ceiling',
        caption: '2025 bedroom wood flooring and ceiling work',
        stage: '2025 Phase',
      },
      {
        file: 'facade-2023.webp',
        alt: '2023 completed residence front exterior and carport gate at Amaia Series Vermosa',
        caption: '2023 front exterior and carport gate installation',
        stage: '2023 Phase',
      },
      {
        file: 'living-dining-2023.webp',
        alt: '2023 furnished living and dining space with wood slat divider and kitchen',
        caption: '2023 living, dining, and timber slat partition fit-out',
        stage: '2023 Phase',
      },
      {
        file: 'cove-ceiling-2023.webp',
        alt: '2023 living room with warm cove lighting and white staircase railing',
        caption: '2023 living room cove lighting and staircase finishes',
        stage: '2023 Phase',
      },
    ],
  },
  {
    slug: 'amaia-scapes-cavite',
    title: 'Amaia Scapes Cavite',
    location: 'General Trias, Cavite',
    province: 'Cavite',
    year: '2024',
    status: 'Completed',
    statusDetail: 'Completed residential extension & renovation',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Two-storey residential front extension adding a covered carport, upper glass-railed balcony, custom steel gate, and recessed LED cove ceiling.',
    description:
      'At Amaia Scapes Cavite in General Trias, Prime Stallion executed a structural residential extension and interior ceiling upgrade — expanding the home with a covered ground-floor carport, cantilevered second-floor glass balcony, modern perimeter gate, and indirect-lit recessed gypsum ceiling.',
    scope: [
      'Structural front extension for covered carport and upper balcony',
      'Tempered glass balcony railings and horizontal steel perimeter gate',
      'Recessed gypsum cove ceiling with warm indirect LED strips',
      'Full exterior plastering, waterproofing, and architectural painting',
    ],
    photos: [
      {
        file: 'completed-facade.webp',
        alt: 'Completed two-storey home extension with glass balcony and black steel gate at Amaia Scapes Cavite',
        caption: 'Completed front extension, glass balcony, and steel gate',
        stage: 'Completed',
      },
      {
        file: 'cove-ceiling.webp',
        alt: 'Recessed rectangular cove ceiling with warm indirect lighting and central fixture',
        caption: 'Recessed gypsum cove ceiling with warm indirect lighting',
        stage: 'Interior',
      },
      {
        file: 'construction-stage.webp',
        alt: 'Structural masonry and concrete extension works in progress at Amaia Scapes Cavite',
        caption: 'Structural masonry and extension works in progress',
        stage: 'In Progress',
      },
    ],
  },
  {
    slug: 'tamara-renovation',
    title: 'Tamara Subdivision',
    location: 'Tanza, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed residential renovation & fencing',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Full interior tiling, kitchen counter and cabinetry, marble-veined bathroom renovation, staircase upgrades, and exterior fencing.',
    description:
      'At Tamara Subdivision in Tanza, Cavite, Prime Stallion completed an end-to-end residential renovation covering glossy large-format interior floor tiling, modular kitchen installation, full bathroom wall and floor tiling with sanitary fixtures, staircase finishes, and perimeter fencing.',
    scope: [
      'Interior floor tiling, painting, and staircase renovation',
      'Modular kitchen counter, sink, and base cabinetry works',
      'Full bathroom wall/floor marble-pattern tiling and sanitary fixtures',
      'Exterior perimeter fencing installation',
    ],
    photos: [
      {
        file: 'interior.webp',
        alt: 'Bright tiled living area and staircase at the renovated Tamara home in Tanza',
        caption: 'Completed living space tiling and staircase renovation',
        stage: 'Interior',
      },
      {
        file: 'kitchen.webp',
        alt: 'Completed kitchen counter and base cabinets at Tamara Subdivision',
        caption: 'Renovated kitchen counter and cabinetry',
        stage: 'Kitchen',
      },
      {
        file: 'bathroom.webp',
        alt: 'Marble-patterned tiled bathroom with lavatory, water closet, and shower',
        caption: 'Marble-patterned bathroom tiling and sanitary fixtures',
        stage: 'Bathroom',
      },
      {
        file: 'fence.webp',
        alt: 'Perimeter fence detail completed at Tamara Subdivision',
        caption: 'Perimeter fencing detail',
        stage: 'Exterior',
      },
    ],
  },
  {
    slug: 'bellefort-renovation',
    title: 'Bellefort Renovation',
    location: 'Bacoor, Cavite',
    province: 'Cavite',
    year: '2024',
    status: 'Completed',
    statusDetail: 'Completed interior & exterior residential improvements',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Interior floor tiling, bespoke under-stair storage cabinetry, covered entry roofing, custom steel gate, rear concreting, and electrical upgrades.',
    description:
      'The Bellefort residential renovation brought together practical storage and durable exterior upgrades — pairing custom under-stair cabinetry and interior floor tiling with a new gate and fence, covered carport roofing and ceiling, rear floor concreting, exterior painting, and electrical works.',
    scope: [
      'Interior tiling, painting, and bespoke under-stair cabinetry',
      'Gate and fence fabrication, roofing, and ceiling installation',
      'Exterior repainting and rear service area floor concreting',
      'Electrical rewiring and lighting fixture installation',
    ],
    photos: [
      {
        file: 'exterior.webp',
        alt: 'Bellefort home exterior showing custom black steel gate and covered carport entry',
        caption: 'Completed custom steel gate and covered carport entry',
        stage: 'Exterior',
      },
      {
        file: 'cabinetry.webp',
        alt: 'Bespoke flush under-stair storage cabinetry at Bellefort',
        caption: 'Custom-fabricated under-stair storage cabinetry',
        stage: 'Joinery',
      },
      {
        file: 'tiling.webp',
        alt: 'Newly installed polished interior floor tiles at Bellefort',
        caption: 'Polished interior floor tiling',
        stage: 'Interior',
      },
    ],
  },
  {
    slug: 'taifini-copper-conductor',
    title: 'Taifini Copper & Conductor Inc.',
    location: 'Silang, Cavite',
    province: 'Cavite',
    year: '2023 & 2024',
    status: 'Completed',
    statusDetail: 'Completed industrial ceiling, lighting & interior facility works',
    category: 'commercial',
    categoryLabel: 'Industrial',
    lane: 'develop',
    summary: 'Multi-year industrial plant upgrades including high-bay suspended ceilings, linear LED lighting grids, gypsum partitions, and tiled facility rooms.',
    description:
      'Serving Taifini Copper & Conductor Inc. in Silang, Cavite across both 2023 and 2024 engagements, Prime Stallion executed overhead steel-truss electrical rough-ins, high-bay gypsum wall and ceiling installations, linear industrial LED lighting layouts, and finished interior production/office rooms.',
    scope: [
      'High-bay suspended false ceiling and gypsum partition works',
      'Industrial linear LED lighting grid and ceiling fan electrical works',
      'Interior room drywall finishing, painting, and floor tiling',
      'Scaffolded overhead mechanical and electrical coordination',
    ],
    photos: [
      {
        file: 'finished-ceiling-lighting.webp',
        alt: 'Completed industrial ceiling with symmetrical linear LED lighting and ceiling fan at Taifini',
        caption: 'Completed suspended ceiling and linear LED lighting layout',
        stage: '2023 Completed',
      },
      {
        file: 'truss-electrical-roughin.webp',
        alt: 'Overhead steel roof truss and electrical conduit rough-in works',
        caption: 'Steel truss overhead electrical rough-in stage',
        stage: 'MEP Works',
      },
      {
        file: 'gypsum-partition.webp',
        alt: 'Technicians on scaffolding installing tall gypsum partition panels',
        caption: 'High-bay gypsum board wall and ceiling framing',
        stage: 'In Progress',
      },
      {
        file: 'finished-room-2024.webp',
        alt: '2024 newly finished bright tiled interior facility room at Taifini',
        caption: '2024 completed interior facility room and tiling',
        stage: '2024 Completed',
      },
      {
        file: 'interior-finishing-2024.webp',
        alt: '2024 interior ceiling and wall finishing from scaffolded workspace',
        caption: '2024 interior ceiling and wall finishing works',
        stage: '2024 Progress',
      },
    ],
  },
  {
    slug: 'darkberry-cafe',
    title: 'Darkberry Cafe',
    location: 'Dasmariñas, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed commercial café fit-out',
    category: 'commercial',
    categoryLabel: 'Commercial',
    lane: 'renovate',
    summary: 'Atmospheric commercial café fit-out featuring an illuminated storefront, raw concrete-finish barista counter, brick accent wall, and warm lounge lighting.',
    description:
      'Located in Dasmariñas, Cavite, the Darkberry Cafe commercial fit-out pairs industrial warmth with clean customer flow — featuring glass storefront framing and illuminated brand signage, a monolithic concrete-look barista counter, exposed brick feature wall, and layered pendant and cove lighting.',
    scope: [
      'Commercial storefront glass framing and illuminated signage mounting',
      'Custom concrete-finish barista service counter and back-bar prep area',
      'Exposed brick accent wall, wood panelling, and interior painting',
      'Decorative pendant, track, and warm ambient lighting installation',
    ],
    photos: [
      {
        file: 'storefront.webp',
        alt: 'Darkberry Cafe illuminated glass storefront and signage at dusk',
        caption: 'Illuminated café glass storefront and signage',
        stage: 'Exterior',
      },
      {
        file: 'service-counter.webp',
        alt: 'Concrete-finish coffee bar service counter with pendant lights and neon logo',
        caption: 'Custom concrete-finish barista counter and pendant lighting',
        stage: 'Interior',
      },
      {
        file: 'brick-lounge.webp',
        alt: 'Exposed brick feature wall and cozy lounge seating inside Darkberry Cafe',
        caption: 'Exposed brick accent wall and customer lounge area',
        stage: 'Interior',
      },
    ],
  },
  {
    slug: 'exito-electronics',
    title: 'Exito Electronics Company Phils., Inc.',
    location: 'Carmona, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed commercial/industrial interior office fit-out',
    category: 'commercial',
    categoryLabel: 'Commercial',
    lane: 'renovate',
    summary: 'Clean commercial office and corridor fit-out featuring black powder-coated aluminum glass observation windows, wood-plank flooring, and lighting.',
    description:
      'At Exito Electronics Company Phils., Inc. in Carmona, Cavite, Prime Stallion executed interior commercial fit-out works including gypsum partition walls, matte-black aluminum-framed interior glazing, wood-grain flooring, solid door installations, and corridor lighting.',
    scope: [
      'Interior office gypsum partitioning and architectural painting',
      'Black powder-coated aluminum and glass interior window framing',
      'Wood-plank office flooring and polished corridor floor tiling',
      'Commercial door installation and linear LED corridor lighting',
    ],
    photos: [
      {
        file: 'glass-partition.webp',
        alt: 'Matte-black aluminum framed three-panel glass interior office window at Exito Electronics',
        caption: 'Black aluminum and glass interior partition window',
        stage: 'Glazing',
      },
      {
        file: 'office-flooring.webp',
        alt: 'Finished office room with wood-plank flooring, trim, and split-type AC prep',
        caption: 'Completed office room wood-plank flooring and finishes',
        stage: 'Interior',
      },
      {
        file: 'corridor-glazing.webp',
        alt: 'Clean brightly lit commercial corridor with aluminum-framed glass walls and solid wood door',
        caption: 'Finished commercial corridor glazing and lighting',
        stage: 'Corridor',
      },
    ],
  },
  {
    slug: 'metroville-tanza',
    title: 'Metroville Tanza',
    location: 'Tanza, Cavite',
    province: 'Cavite',
    year: '2023 & 2024',
    status: 'Completed',
    statusDetail: 'Completed residential kitchen, cabinetry & gate renovations',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Two consecutive residential renovations featuring custom marble-backsplash kitchens, warm wood breakfast bars, cove ceilings, and black steel sliding gates.',
    description:
      'Across 2023 and 2024 projects at Metroville Tanza, Prime Stallion delivered customized residential kitchen and interior renovations — fabricating overhead and base cabinets with marble backsplashes, warm wood-accent breakfast counters with pendant lights, cove-lit ceilings, wood-plank bedroom flooring, and matte-black steel sliding gates.',
    scope: [
      'Custom kitchen cabinet design, fabrication, and marble backsplash tiling',
      'Wood-accent breakfast bar counter and decorative pendant lighting',
      'Recessed cove ceilings, bedroom wood flooring, and staircase finishes',
      'Custom-fabricated black steel sliding gate installation',
    ],
    photos: [
      {
        file: 'kitchen-2023.webp',
        alt: '2023 sleek white modular kitchen cabinets with marble wall tiles and LED accent strips',
        caption: '2023 modular kitchen cabinetry and marble wall tiling',
        stage: '2023 Phase',
      },
      {
        file: 'breakfast-counter-2024.webp',
        alt: '2024 warm wood-clad breakfast counter with hanging pendant lights',
        caption: '2024 warm wood breakfast bar and pendant lighting',
        stage: '2024 Phase',
      },
      {
        file: 'steel-gate-2024.webp',
        alt: '2024 custom matte-black horizontal steel sliding gate installation',
        caption: '2024 custom matte-black steel sliding gate',
        stage: '2024 Phase',
      },
      {
        file: 'kitchen-cabinetry-2024.webp',
        alt: '2024 custom kitchen cabinetry with wood countertops, range hood, and marble backsplash',
        caption: '2024 custom kitchen joinery and range hood setup',
        stage: '2024 Phase',
      },
      {
        file: 'living-cove-2023.webp',
        alt: '2023 open living area with recessed cove ceiling and staircase finish',
        caption: '2023 cove-lit living space and kitchen layout',
        stage: '2023 Phase',
      },
      {
        file: 'bedroom-flooring-2023.webp',
        alt: '2023 bedroom finished with wood flooring and painted window trim',
        caption: '2023 bedroom wood flooring and window trim',
        stage: '2023 Phase',
      },
    ],
  },
  {
    slug: 'bellazone-subdivision',
    title: 'Bellazone Subdivision',
    location: 'Bacoor, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed exterior carport, gate & paver works (2 residences)',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'landscape',
    summary: 'Two residential exterior improvement projects featuring curved structural carport canopies, custom horizontal steel gates, and patterned concrete driveway pavers.',
    description:
      'In Bellazone Subdivision, Bacoor, Cavite, Prime Stallion completed exterior upgrades for two residences — fabricating a wide curved polycarbonate-and-steel carport canopy, installing full-width horizontal slatted steel gates, and laying custom geometric patterned concrete driveway pavers.',
    scope: [
      'Curved structural steel and polycarbonate carport canopy fabrication',
      'Full-width custom horizontal slatted steel gates and perimeter fencing',
      'Geometric patterned concrete driveway paver installation',
      'Exterior masonry wall plastering, lighting, and weather-resistant painting',
    ],
    photos: [
      {
        file: 'carport-canopy.webp',
        alt: 'Completed curved steel carport canopy and modern front gate at Bellazone Subdivision',
        caption: 'Curved carport canopy and modern residential gate',
        stage: 'Residence 1',
      },
      {
        file: 'residence-gate-2.webp',
        alt: 'Matte-black horizontal slatted steel gate fronting a two-storey home',
        caption: 'Custom matte-black horizontal steel gate',
        stage: 'Residence 2',
      },
      {
        file: 'driveway-pavers-1.webp',
        alt: 'Geometric alternating concrete driveway pavers leading from steel gate',
        caption: 'Patterned concrete driveway pavers and open entry',
        stage: 'Residence 2',
      },
      {
        file: 'carport-roof-frame.webp',
        alt: 'Underside view of structural steel curved carport roofing and lighting',
        caption: 'Structural steel curved carport roof framing',
        stage: 'Residence 1',
      },
      {
        file: 'residence-gate-1.webp',
        alt: 'Full-width street elevation of covered carport and perimeter fence',
        caption: 'Street elevation showing covered carport and fence',
        stage: 'Residence 1',
      },
      {
        file: 'driveway-pavers-2.webp',
        alt: 'Expansive geometric concrete paver driveway layout inside perimeter gate',
        caption: 'Completed wide patterned concrete driveway pavers',
        stage: 'Residence 2',
      },
    ],
  },
  {
    slug: 'cornerstone-executive-village',
    title: 'Cornerstone Executive Village',
    location: 'Imus, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed residential gate, kitchen & interior finishes',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Clean residential upgrade featuring a custom steel security gate, crisp white L-shaped kitchen counter, and modern black-railed interior staircase.',
    description:
      'At Cornerstone Executive Village in Imus, Cavite, Prime Stallion completed targeted residential renovation works including front gate fabrication and installation, a bright minimalist L-shaped kitchen counter with built-in sink and cooktop provision, and refined interior painting and staircase railings.',
    scope: [
      'Custom front steel security gate and perimeter fence fabrication',
      'Minimalist L-shaped concrete/tiled kitchen counter with sink and cooktop cutout',
      'Interior wall plastering, painting, and steel staircase handrail finishing',
    ],
    photos: [
      {
        file: 'gate-facade.webp',
        alt: 'Front steel security gate installed at Cornerstone Executive Village residence',
        caption: 'Custom front steel gate and fence installation',
        stage: 'Exterior',
      },
      {
        file: 'kitchen-counter.webp',
        alt: 'Crisp white L-shaped kitchen counter with stainless sink and cooktop provision',
        caption: 'Clean L-shaped kitchen counter and plumbing rough-in',
        stage: 'Kitchen',
      },
      {
        file: 'interior-staircase.webp',
        alt: 'Newly painted bright interior hallway and black steel staircase railing',
        caption: 'Finished interior walls and modern staircase railing',
        stage: 'Interior',
      },
    ],
  },
  {
    slug: 'villas-dasmarinas-highlands',
    title: 'The Villas at Dasmariñas Highlands',
    location: 'Dasmariñas, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed residential façade, gate & carport concrete works',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Exterior residential upgrade with a warm wood-and-black steel gate, textured stone entry pier, balcony railing, and freshly poured carport slab.',
    description:
      'In Dasmariñas, Cavite, Prime Stallion renovated the front elevation and carport at The Villas at Dasmariñas Highlands — installing a signature wood-slat and matte-black steel perimeter gate, stone accent entry column, upper balcony railing, and a reinforced concrete garage floor slab.',
    scope: [
      'Wood-accent and matte-black steel residential gate fabrication',
      'Front masonry fence, stone accent pier, and balcony railing upgrades',
      'Reinforced carport concrete slab pouring and smooth troweling',
      'Exterior façade waterproofing and repainting',
    ],
    photos: [
      {
        file: 'facade-gate.webp',
        alt: 'Completed front façade with wood-slat and black steel gate at The Villas at Dasmariñas Highlands',
        caption: 'Completed façade, wood-accent steel gate, and stone pier',
        stage: 'Completed',
      },
      {
        file: 'carport-concreting.webp',
        alt: 'Crew leveling and troweling freshly poured concrete garage slab',
        caption: 'Reinforced carport concrete slab pouring and finishing',
        stage: 'Civil Works',
      },
      {
        file: 'exterior-progress.webp',
        alt: 'Exterior façade and perimeter masonry construction progress',
        caption: 'Façade and front masonry renovation in progress',
        stage: 'In Progress',
      },
    ],
  },
  {
    slug: 'woodtown-village',
    title: 'Woodtown Village by Lavenia Torres',
    location: 'Dasmariñas, Cavite',
    province: 'Cavite',
    year: '2023',
    status: 'Completed',
    statusDetail: 'Completed interior tiling, woodwork & staircase cabinetry',
    category: 'renovate',
    categoryLabel: 'Renovate',
    lane: 'renovate',
    summary: 'Bespoke interior woodwork featuring vertical timber staircase balusters, integrated under-stair storage cabinets, marble-look floor tiles, and wood doors.',
    description:
      'At Woodtown Village in Dasmariñas, Cavite, Prime Stallion executed detailed interior joinery and finishing works — installing marble-veined floor tiling, custom full-height vertical timber stair balusters with built-in under-stair storage doors, upper hallway wood railings, and flush wood bedroom doors.',
    scope: [
      'Bespoke vertical timber stair balusters and upper hallway wood railings',
      'Custom built-in under-stair wood cabinetry and storage doors',
      'Marble-veined interior floor tiling and kitchen counter work',
      'Solid wood door installation and full interior painting',
    ],
    photos: [
      {
        file: 'staircase-cabinetry.webp',
        alt: 'Custom vertical timber stair balusters and built-in wood under-stair storage cabinetry',
        caption: 'Bespoke timber stair balusters and under-stair cabinetry',
        stage: 'Joinery',
      },
      {
        file: 'living-kitchenette.webp',
        alt: 'Marble-veined tiled living area and compact built-in kitchenette',
        caption: 'Marble-veined interior tiling and kitchenette area',
        stage: 'Interior',
      },
      {
        file: 'upper-hallway.webp',
        alt: 'Upper hallway featuring custom wood railing and natural grain flush door',
        caption: 'Upper hallway wood handrail and flush door installation',
        stage: 'Woodworks',
      },
    ],
  },
];

export function photoPath(slug: string, file: string) {
  return `/projects/${slug}/${file}`;
}

export const featuredProjects = projects.filter((project) => project.featured);
export const heroShowcaseProjects = projects.filter((project) => project.heroSlide);

export const projectStats = {
  total: projects.length,
  completed: projects.filter((p) => p.status === 'Completed').length,
  ongoing: projects.filter((p) => p.status === 'Ongoing').length,
  provinces: Array.from(new Set(projects.map((p) => p.province))),
};
