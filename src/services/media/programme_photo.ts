import { searchPhotos, type Photo } from '@/services/media/pexels';

// Programs that should fetch a Pexels background image
const PEXELS_HERO_QUERIES: Record<string, string> = {
  // Athlete-Inspired
  'cbum-classic-physique': 'classic physique bodybuilding stage',
  'arnold-volume-workout': 'bodybuilding gym training heavy weights',
  'arnold-golden-six': 'barbell strength training gym',
  'ronnie-coleman-mass-builder': 'heavy deadlift powerlifting gym',
  'colorado-experiment-hit': 'intense weight training gym',
  'ifbb-classic-physique': 'bodybuilding competition physique',
  // Goal-Based
  'nasm-fat-loss-program': 'fitness weight loss cardio training',
  'nasm-muscle-gain-program': 'muscle building gym workout',
  'nasm-performance-program': 'athletic performance training',
  'aesthetics-hunter': 'aesthetic physique gym mirror',
  'wanna-lose-beer-belly': 'fitness transformation belly fat exercise',
  // Lifestyle
  'i-just-became-a-mum': 'postpartum fitness mother exercise',
  'i-just-became-a-dad': 'father fitness workout baby',
  'bye-stress-bye': 'yoga meditation stress relief exercise',
  'i-dont-have-much-time': 'quick workout home fitness',
  'medical-conditions': 'rehabilitation exercise physical therapy',
  // Training Modality
  'flexibility-workout': 'stretching flexibility yoga',
  'balance-workout': 'balance training stability exercise',
  'cardio-workout': 'running cardio treadmill fitness',
  'superday-workout': 'crossfit functional fitness workout',
  'hiit-workout': 'hiit high intensity interval training',
  'hyrox-training': 'hyrox fitness race functional',
  // Sport-Specific
  'basketball-conditioning': 'basketball training court athletes',
  'football-conditioning': 'football soccer training pitch',
  'handball-conditioning': 'handball sport training team',
  'rugby-conditioning': 'rugby training scrum athletes',
  'tennis-conditioning': 'tennis court training athlete',
  'volleyball-conditioning': 'volleyball training jump athletes',
  'pingpong-conditioning': 'table tennis ping pong training',
  'castellers': 'castellers human tower catalonia',
  // Personalized
  'victor-hypertrophy-fat-loss': 'hypertrophy weight training gym',
};

// Keywords in program names that map to a Pexels query (for UUID-based programs)
const NAME_HERO_QUERIES: Record<string, string> = {
  baixos: 'castellers human tower base pinya',
  contrafort: 'castellers human tower support team',
  'primeres mans': 'castellers human tower climbing',
  segons: 'castellers climbing human tower',
  'pom de dalt': 'castellers children top human tower',
};

function heroQuery(programId: string, programName?: string): string | null {
  if (PEXELS_HERO_QUERIES[programId]) return PEXELS_HERO_QUERIES[programId];
  if (programName) {
    const lower = programName.toLowerCase();
    for (const [keyword, query] of Object.entries(NAME_HERO_QUERIES)) {
      if (lower.includes(keyword)) return query;
    }
  }
  return null;
}

/** The picture behind a programme's name. Null when it has no search of its own or Pexels does not answer. */
export async function programmePhoto(id: string, name: string): Promise<Photo | null> {
  const query = heroQuery(id, name);
  if (!query) return null;
  // The page waits for this: no answer in two seconds means our own picture
  const found = await searchPhotos({ query, perPage: 5, seconds: 86400, timeout: 2000 }).catch(() => null);
  return found?.photos[0] ?? null;
}
