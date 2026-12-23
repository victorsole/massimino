import Image from 'next/image';
import Link from 'next/link';
import type { Photo } from '@/services/media/pexels';
import type { ProgrammeOverview } from '@/services/workout/overview';
import {
  ProgramCategory,
  PROGRAM_CATEGORY_COLORS,
  getProgramHeroImage,
} from '@/types/program';

interface ProgramHeroProps {
  programme: ProgrammeOverview;
  /** Chosen on the server, so that the browser loads one picture and at once. */
  photo: Photo | null;
}

const CATEGORY_ICONS: Record<ProgramCategory, string> = {
  celebrity: 'mdi-star',
  goal: 'mdi-fire',
  lifestyle: 'mdi-heart-pulse',
  sport: 'mdi-basketball',
  modality: 'mdi-dumbbell',
};

const CATEGORY_LABELS: Record<ProgramCategory, string> = {
  celebrity: 'Celebrity Program',
  goal: 'Goal-Based Program',
  lifestyle: 'Lifestyle Program',
  sport: 'Sport-Specific Program',
  modality: 'Training Modality',
};

export function ProgramHero({ programme, photo }: ProgramHeroProps) {
  const heroImage = getProgramHeroImage(programme.id);
  const colors = PROGRAM_CATEGORY_COLORS[programme.category];
  const bgImage = photo?.src.large2x || heroImage;

  const gradientStyle = {
    background: `linear-gradient(135deg, ${colors.gradient_start} 0%, ${colors.gradient_end} 100%)`,
  };

  return (
    <div className="relative overflow-hidden text-white">
      {/* Background Image */}
      {bgImage && (
        <div className="absolute inset-0 z-0">
          <Image src={bgImage} alt="" fill sizes="100vw" className="object-cover" priority fetchPriority="high" />
        </div>
      )}

      {/* Gradient Overlay */}
      <div className="absolute inset-0 z-10" style={gradientStyle} />

      {/* Content */}
      <div className="relative z-20 max-w-[1200px] mx-auto px-6 py-12 md:py-16">
        {/* Badge */}
        <div
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-4"
          style={{ background: colors.badge_bg }}
        >
          <span className={`mdi ${CATEGORY_ICONS[programme.category]} text-sm`} />
          {CATEGORY_LABELS[programme.category]}
        </div>

        {/* Title */}
        <h1 className="text-3xl md:text-4xl font-extrabold mb-2 tracking-tight">
          {programme.name}
        </h1>

        {/* Subtitle / Description */}
        <div className="text-base md:text-lg opacity-95 max-w-xl mb-5 space-y-2">
          {programme.description.split('\n').map((line, idx) => (
            <p key={idx} className={line.startsWith('•') ? 'pl-2' : ''}>
              {line}
            </p>
          ))}
        </div>

        {/* Meta Info */}
        <div className="flex flex-wrap gap-4 mb-6">
          <MetaItem icon="mdi-calendar-sync">{programme.duration}</MetaItem>
          {programme.facts.minutes && <MetaItem icon="mdi-clock-outline">{programme.facts.minutes}</MetaItem>}
          <MetaItem icon="mdi-shield-star">{programme.level}</MetaItem>
          {programme.facts.places.length > 0 && <MetaItem icon="mdi-dumbbell">{programme.facts.places.join(' / ')}</MetaItem>}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3">
          {programme.following ? (
            <>
              <span
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold"
                style={{
                  background: 'rgba(16, 185, 129, 0.2)',
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                }}
              >
                <span className="mdi mdi-check" />
                Following
              </span>
              <Link
                href="/workout-log?tab=my-programs"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-white text-brand-primary hover:bg-brand-secondary transition-all hover:-translate-y-0.5"
              >
                <span className="mdi mdi-dumbbell" />
                Go to My Programs
              </Link>
            </>
          ) : (
            <Link
              href={`/workout-log/programs/${programme.id}/join`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-brand-primary transition-all hover:-translate-y-0.5 hover:bg-brand-secondary"
            >
              <span className="mdi mdi-plus" aria-hidden />
              Start Program
            </Link>
          )}
        </div>

        {photo && (
          <p className="mt-6 text-white/80 text-xs">
            Photo by {photo.photographer} on Pexels
          </p>
        )}
      </div>
    </div>
  );
}

function MetaItem({
  icon,
  children,
}: {
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-1.5 text-sm opacity-90">
      <span className={`mdi ${icon} text-lg opacity-80`} />
      {children}
    </div>
  );
}

export default ProgramHero;
