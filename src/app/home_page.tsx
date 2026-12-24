'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { scrollRevealVariants } from '@/lib/animations/variants';
import { programmePath } from '@/lib/programme_page';
import { Shield, TrendingUp, Users, Dumbbell, ArrowRight } from 'lucide-react';
import { ScrollCue } from '@/components/ui/scroll_cue';

/* ─── Pexels fallback image URLs (stable, publicly accessible) ─── */
const FALLBACK_IMAGES = {
  about: 'https://images.pexels.com/photos/136409/pexels-photo-136409.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=750&w=1260',
  cta: 'https://images.pexels.com/photos/2403027/pexels-photo-2403027.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=750&w=1260',
  gallery: [
    'https://images.pexels.com/photos/4753892/pexels-photo-4753892.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400',
    'https://images.pexels.com/photos/4944977/pexels-photo-4944977.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400',
    'https://images.pexels.com/photos/5750963/pexels-photo-5750963.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400',
    'https://images.pexels.com/photos/4854258/pexels-photo-4854258.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400',
    'https://images.pexels.com/photos/5961847/pexels-photo-5961847.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400',
  ],
  features: [
    'https://images.pexels.com/photos/4058413/pexels-photo-4058413.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=750&w=1260',
    'https://images.pexels.com/photos/3757954/pexels-photo-3757954.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=750&w=1260',
    'https://images.pexels.com/photos/260447/pexels-photo-260447.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=750&w=1260',
  ],
};

/* ─── Featured programs ─── */
// Partners added on the home band only, alongside whatever /api/partners returns.
// verdabros.com did not resolve when this was added, so Verdabros links to /partnerships for now.
const HOME_EXTRA_PARTNERS = [
  { name: 'Verdabros', url: '/partnerships', logoUrl: '/images/verdabros-logo.svg' },
  { name: 'Pilates4Life', url: 'https://www.pilates4life.es/?utm_source=massimino&utm_medium=partner_band&utm_campaign=pilates4life', logoUrl: '/images/pilates4life-logo.webp' },
];

const FEATURED_PROGRAMS = [
  { id: 'arnold-golden-six', name: 'The Golden Six', category: 'Classic', tag: 'Strength' },
  { id: 'hiit-workout', name: 'HIIT Workout', category: 'Modality', tag: 'Cardio' },
  { id: 'hyrox-training', name: 'Hyrox Training', category: 'Competition', tag: 'Endurance' },
  { id: 'nasm-fat-loss-program', name: 'Fat Loss', category: 'Goal-Based', tag: 'Weight Loss' },
  { id: 'cbum-classic-physique', name: 'Classic Physique PPL', category: 'Classic', tag: 'Hypertrophy' },
  { id: 'i-just-became-a-mum', name: 'Postpartum Recovery', category: 'Lifestyle', tag: 'Wellness' },
];

/* ─── Animated counter hook ─── */
function useCountUp(target: number, duration = 2000) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const start = performance.now();
          const step = (now: number) => {
            const progress = Math.min((now - start) / duration, 1);
            setCount(Math.floor(progress * target));
            if (progress < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
      },
      { threshold: 0.3 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target, duration]);

  return { count, ref };
}

/* ─── Main Page ─── */
/* Partner logo at full colour, no box and no hover effect. Wide logos share one
   max height; square or tall ones get a little more height so they read at a
   similar size instead of looking tiny next to wide wordmarks. */
function PartnerLogo({ src, alt }: { src: string; alt: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const readRatio = (img: HTMLImageElement | null) => {
    if (img?.naturalWidth && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
  };
  // Cached images can finish loading before hydration, so onLoad never fires for them
  useEffect(() => {
    if (imgRef.current?.complete) readRatio(imgRef.current);
  }, []);
  const wide = ratio === null || ratio >= 1.6;
  return (
    <Image
      ref={imgRef}
      src={src}
      alt={alt}
      unoptimized={src.endsWith('.svg')}
      width={170}
      height={56}
      onLoad={(e) => readRatio(e.currentTarget)}
      className={`w-auto object-contain ${wide ? 'h-6 sm:h-8 max-w-[110px] sm:max-w-[136px]' : 'h-9 sm:h-11 max-w-[50px] sm:max-w-[64px]'}`}
    />
  );
}

/* Hero photo: an empty gym, one crop for wide screens and one for upright ones. */
const HERO_WIDE = '/images/background/gym_hero.webp';
const HERO_UPRIGHT = '/images/background/gym_hero_upright.webp';

export default function HomePage() {
  const heroRef = useRef<HTMLElement>(null);
  const heroImageRef = useRef<HTMLDivElement>(null);
  const heroContentRef = useRef<HTMLDivElement>(null);

  /* Soft hero parallax: the photo moves at ~0.3x the scroll speed (lighter on phones)
     and the text fades a little as the page scrolls. Off with prefers-reduced-motion. */
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const hero = heroRef.current;
      if (!hero) return;
      const y = window.scrollY;
      const height = hero.offsetHeight;
      if (y > height) return;
      const factor = window.innerWidth < 768 ? 0.15 : 0.3;
      if (heroImageRef.current) heroImageRef.current.style.transform = `translate3d(0, ${y * factor}px, 0)`;
      if (heroContentRef.current) heroContentRef.current.style.opacity = String(1 - 0.6 * Math.min(1, y / height));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const [partners, setPartners] = useState<Array<any>>([]);
  const [pexelsImages, setPexelsImages] = useState<{
    about?: string;
    cta?: string;
    gallery: string[];
    features: string[];
  }>({
    about: FALLBACK_IMAGES.about,
    cta: FALLBACK_IMAGES.cta,
    gallery: FALLBACK_IMAGES.gallery,
    features: FALLBACK_IMAGES.features,
  });

  /* Load partners */
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/partners');
        const data = await res.json();
        setPartners(data.partners || []);
      } catch {
        setPartners([
          { name: 'Amix', url: 'https://amix.com/?utm_source=massimino&utm_medium=partner_band&utm_campaign=amix', logoUrl: '/images/amix-logo.png' },
          { name: 'Bo', url: 'http://app.hellobo.eu?utm_source=massimino&utm_medium=partner_band&utm_campaign=bo', logoUrl: '/images/Bo_logo.png' },
          { name: 'Quota Vita', url: 'https://www.quotavita.com/en?utm_source=massimino&utm_medium=partner_band&utm_campaign=quotavita', logoUrl: '/images/quotavitalogo.jpg' },
          { name: 'MU Amsterdam', url: 'https://muscleupstore.nl/?utm_source=massimino&utm_medium=partner_band&utm_campaign=mu_amsterdam', logoUrl: '/images/muscleupstore.png' },
          { name: 'Pump Gymwear', url: 'https://pumpgymwear.com/en?utm_source=massimino&utm_medium=partner_band&utm_campaign=pump_gymwear', logoUrl: '/images/pumpgymwear.png' },
        ]);
      }
    })();
  }, []);

  /* Load Pexels images */
  useEffect(() => {
    async function fetchPexels(query: string, count: number) {
      try {
        const res = await fetch(`/api/pexels?query=${encodeURIComponent(query)}&per_page=${count}`);
        const data = await res.json();
        return (data.photos || []).map((p: any) => p.src.large2x);
      } catch {
        return [];
      }
    }

    (async () => {
      const [aboutImgs, galleryImgs, featureImgs, ctaImgs] = await Promise.all([
        fetchPexels('personal trainer coaching', 1),
        fetchPexels('sport fitness training exercise', 5),
        fetchPexels('gym equipment weights', 3),
        fetchPexels('running athlete outdoor', 1),
      ]);
      setPexelsImages(prev => ({
        about: aboutImgs[0] || prev.about,
        cta: ctaImgs[0] || prev.cta,
        gallery: galleryImgs.length >= 5 ? galleryImgs : prev.gallery,
        features: featureImgs.length >= 3 ? featureImgs : prev.features,
      }));
    })();
  }, []);

  const normalizeLogo = (logoUrl: string | null | undefined) =>
    (logoUrl || '').replace(/^\/assets\/images\//, '/images/');

  // Home-only partners shown next to those from /api/partners (the API is not changed)
  const bandPartners = [
    ...partners,
    ...HOME_EXTRA_PARTNERS.filter(
      (extra) => !partners.some((p: any) => (p.name || '').toLowerCase() === extra.name.toLowerCase())
    ),
  ];

  /* Stat counters */
  const statAthletes = useCountUp(500);
  const statPrograms = useCountUp(30);
  const statExercises = useCountUp(1200);
  const statCountries = useCountUp(12);

  return (
    <>
      {/* ════════ HERO ════════ */}
      <section ref={heroRef} className="relative min-h-screen flex items-center justify-center text-center overflow-hidden">
        {/* Background image (moves at ~0.3x scroll speed for a soft parallax) */}
        <div ref={heroImageRef} className="absolute inset-0 will-change-transform">
          <picture>
            <source media="(orientation: portrait)" srcSet={HERO_UPRIGHT} />
            <img
              src={HERO_WIDE}
              alt="Barbell on the floor of an empty gym"
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </picture>
          <div className="absolute inset-0 bg-gradient-to-b from-brand-primary/60 via-brand-primary/45 to-brand-primary/90" />
          {/* Soft radial scrim behind the centred title so it reads on any photo */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(15,32,44,0.55)_0%,rgba(15,32,44,0.25)_45%,transparent_75%)]" />
        </div>

        {/* Content */}
        <div ref={heroContentRef} className="relative z-10 w-full max-w-3xl sm:max-w-4xl px-4 sm:px-6">
          <p className="hero-rise font-display text-sm md:text-base font-medium uppercase tracking-[0.25em] text-brand-secondary/90 mb-5 [text-shadow:0_1px_12px_rgba(15,32,44,0.6)]">
            Safe Workouts for Everyone
          </p>
          {/* Light wordmark; flex-centred and nowrap so it never wraps or drifts while the letters draw together */}
          <h1 className="flex justify-center whitespace-nowrap font-display font-extralight uppercase leading-none text-[#FBF8F2] mb-5 text-[clamp(2.25rem,10.5vw,6.5rem)] [text-shadow:0_2px_30px_rgba(15,32,44,0.55)]">
            <span className="hero-wordmark tracking-[0.28em] -mr-[0.28em]" style={{ animationDelay: '150ms' }}>
              MASSIMINO
            </span>
          </h1>
          {/* Tagline without a box; the two halves never break inside, so a narrow screen wraps at the bullet */}
          <div className="hero-rise inline-block py-2 text-xs sm:text-sm font-display font-medium uppercase tracking-[0.15em] text-brand-secondary/90 mb-8 [text-shadow:0_1px_12px_rgba(15,32,44,0.6)]" style={{ animationDelay: '270ms' }}>
            <span className="whitespace-nowrap">Evidence-Based Fitness</span>{' '}
            <span className="whitespace-nowrap">&bull; Safety First</span>
          </div>
          <br />
          <div className="hero-rise flex flex-col sm:flex-row gap-4 justify-center" style={{ animationDelay: '390ms' }}>
            <Link
              href="/signup"
              className="rounded-full inline-flex items-center justify-center gap-2 px-10 py-4 bg-brand-primary text-white font-display text-sm font-semibold uppercase tracking-wider hover:bg-brand-primary-dark transition-all hover:-translate-y-0.5"
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login"
              className="rounded-full inline-flex items-center justify-center gap-2 px-10 py-4 border border-white/40 text-white font-display text-sm font-semibold uppercase tracking-wider hover:bg-white/10 transition-all"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* Scroll cue to the next section; hides once the page scrolls */}
        <div className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2">
          <div className="hero-rise" style={{ animationDelay: '510ms' }}>
            <ScrollCue targetId="after-hero" gap={0} hideOnScroll ariaLabel="Scroll down" />
          </div>
        </div>
      </section>

      {/* ════════ MARQUEE ════════ */}
      <div id="after-hero" className="py-4 overflow-hidden bg-brand-primary">
        <div className="flex animate-marquee-scroll w-max">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="flex items-center gap-6 px-6 whitespace-nowrap">
              {['#TrainSafe', '#MassiminoFitness', '#ExpertGuidance', '#TrackProgress', '#EvidenceBased', '#FitnessForAll'].map((tag) => (
                <span key={tag} className="flex items-center gap-6">
                  <span className="font-display text-sm font-semibold uppercase tracking-[0.15em] text-white">{tag}</span>
                  <span className="w-1.5 h-1.5 bg-brand-secondary rounded-full flex-shrink-0" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ════════ STATS ════════ */}
      <section className="py-24 md:py-28 px-6 md:px-12 bg-brand-primary text-center">
        <motion.p
          className="font-display text-sm font-medium uppercase tracking-[0.2em] text-brand-secondary/90 mb-6"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={scrollRevealVariants}
        >
          Trusted by Athletes Worldwide
        </motion.p>
        <div className="flex flex-wrap justify-center gap-8 md:gap-16">
          {[
            { ref: statAthletes.ref, count: statAthletes.count, suffix: '+', label: 'Athletes' },
            { ref: statPrograms.ref, count: statPrograms.count, suffix: '+', label: 'Programs' },
            { ref: statExercises.ref, count: statExercises.count, suffix: '+', label: 'Exercises' },
            { ref: statCountries.ref, count: statCountries.count, suffix: '', label: 'Countries' },
          ].map((stat) => (
            <div key={stat.label} ref={stat.ref} className="flex flex-col items-center">
              <span className="font-display text-5xl md:text-7xl font-bold text-white leading-none">
                {stat.count}{stat.suffix}
              </span>
              <span className="font-body text-xs uppercase tracking-[0.12em] text-brand-secondary/90 mt-2">
                {stat.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* ════════ ABOUT / INTRO ════════ */}
      <section id="about" className="py-28 md:py-36 px-6 md:px-12 bg-brand-secondary">
        <div className="max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.3 }}
            variants={scrollRevealVariants}
          >
            <p className="font-display text-xs font-medium uppercase tracking-[0.2em] text-brand-primary/80 mb-3">
              About Massimino
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-bold uppercase tracking-tight leading-[1.05] text-brand-primary mb-5">
              The Safety-First Fitness Platform
            </h2>
            <p className="font-body text-base text-brand-primary/80 leading-relaxed mb-4">
              Massimino is the professional-grade fitness platform built to protect personal trainers and athletes while enabling evidence-based programming. Our mission is to foster a respectful, secure, and effective training environment for all.
            </p>
            <p className="font-body text-base text-brand-primary/80 leading-relaxed mb-6">
              Connect with verified trainers, access 30+ curated training programs, and track your progress with our intelligent workout logging system.
            </p>
            <div className="flex flex-col sm:flex-row gap-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand-primary/10 border border-brand-primary/10 flex items-center justify-center flex-shrink-0">
                  <Shield className="w-5 h-5 text-brand-primary" />
                </div>
                <span className="font-body text-sm text-brand-primary/80">Anti-Harassment Protection</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-brand-primary/10 border border-brand-primary/10 flex items-center justify-center flex-shrink-0">
                  <TrendingUp className="w-5 h-5 text-brand-primary" />
                </div>
                <span className="font-body text-sm text-brand-primary/80">Evidence-Based Programs</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="relative overflow-hidden rounded-xl"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.3 }}
            variants={scrollRevealVariants}
          >
            <Image
              src="/victor/13_bicepbarbell.jpeg"
              alt="Personal training session"
              width={600}
              height={750}
              className="w-full aspect-[4/5] object-cover"
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
            <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-brand-primary/90 to-transparent">
              <p className="font-display text-lg font-semibold uppercase tracking-wider text-white">
                Certified Coaching &bull; Evidence Based
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ════════ FEATURED PROGRAMS (Schedule-style) ════════ */}
      <section id="programs" className="py-28 md:py-36 px-6 md:px-12 bg-brand-primary/[0.04]">
        <div className="max-w-[1200px] mx-auto">
          <motion.div
            className="text-center mb-14"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={scrollRevealVariants}
          >
            <p className="font-display text-xs font-medium uppercase tracking-[0.2em] text-brand-primary/80 mb-3">
              Browse Programs
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-bold uppercase tracking-tight text-brand-primary">
              Featured Programs
            </h2>
          </motion.div>

          <div className="flex flex-col gap-0.5 rounded-2xl overflow-hidden">
            {FEATURED_PROGRAMS.map((program, i) => (
              <motion.div
                key={program.name}
                className="bg-white/80 hover:bg-brand-primary/[0.06] transition-colors"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
              >
                <Link href={programmePath(program.id)} prefetch={false} className="grid grid-cols-1 md:grid-cols-[180px_1fr_180px] items-center p-5 md:px-8">
                  <span className="font-display text-xs font-medium uppercase tracking-wider text-brand-primary/80 mb-1 md:mb-0">
                    {program.category}
                  </span>
                  <span className="font-display text-lg md:text-xl font-semibold uppercase tracking-wide text-brand-primary text-center">
                    {program.name}
                  </span>
                  <span className="font-body text-xs uppercase tracking-wider text-brand-primary/80 text-right mt-1 md:mt-0">
                    {program.tag}
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>

          <div className="text-center mt-10">
            <Link
              href="/programs"
              className="rounded-full inline-flex items-center gap-2 px-8 py-3 border border-brand-primary text-brand-primary font-display text-sm font-semibold uppercase tracking-wider hover:bg-brand-primary hover:text-white transition-all"
            >
              View All Programs <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ════════ GALLERY ════════ */}
      <section id="gallery" className="py-28 md:py-36">
        <motion.div
          className="text-center mb-10 px-6"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={scrollRevealVariants}
        >
          <p className="font-display text-xs font-medium uppercase tracking-[0.2em] text-brand-primary/80 mb-2">
            Movement in Action
          </p>
          <h2 className="font-display text-3xl md:text-4xl font-bold uppercase text-brand-primary">
            Stay Inspired
          </h2>
        </motion.div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-1 sm:gap-2">
          {pexelsImages.gallery.map((src, i) => (
            <div key={i} className="overflow-hidden aspect-square rounded-xl">
              <Image
                src={i === 0 ? '/victor/16_assistedpullup.png' : src}
                alt={`Fitness gallery ${i + 1}`}
                width={400}
                height={400}
                className="w-full h-full object-cover grayscale-[30%] hover:grayscale-0 hover:scale-[1.08] transition-all duration-500"
                sizes="(max-width: 768px) 50vw, 20vw"
              />
            </div>
          ))}
        </div>
      </section>

      {/* ════════ FEATURE CARDS (Venues-style) ════════ */}
      <section className="py-28 md:py-36 px-6 md:px-12 bg-brand-primary/[0.04]">
        <div className="max-w-[1200px] mx-auto">
          <motion.div
            className="text-center mb-14"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            variants={scrollRevealVariants}
          >
            <p className="font-display text-xs font-medium uppercase tracking-[0.2em] text-brand-primary/80 mb-3">
              Why Massimino
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-bold uppercase tracking-tight text-brand-primary">
              Built Different
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              { title: 'Safety First', detail: 'AI moderation & anti-harassment', tag: 'Protection', icon: Shield, img: pexelsImages.features[0] },
              { title: 'Expert Guidance', detail: 'Evidence-based programming', tag: 'Coaching', icon: Users, img: pexelsImages.features[1] },
              { title: 'Smart Tracking', detail: 'Intelligent workout logging', tag: 'Analytics', icon: Dumbbell, img: pexelsImages.features[2] },
            ].map((feature, i) => (
              <motion.article
                key={feature.title}
                className="relative overflow-hidden rounded-xl cursor-pointer group"
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
              >
                <div className="aspect-[3/4] overflow-hidden">
                  <Image
                    src={feature.img}
                    alt={feature.title}
                    width={400}
                    height={533}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-brand-primary/95 to-transparent">
                  <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white mb-1">
                    {feature.title}
                  </h3>
                  <p className="font-body text-sm text-white/80">{feature.detail}</p>
                </div>
                <span className="absolute top-4 left-4 rounded-full px-3 py-1.5 bg-brand-primary text-white font-display text-[0.65rem] font-bold uppercase tracking-wider">
                  {feature.tag}
                </span>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* ════════ PARTNERS ════════ */}
      <div className="py-16 md:py-20 px-6 border-t border-b border-brand-primary/10 overflow-hidden bg-brand-secondary">
        <p className="text-center font-display text-xs uppercase tracking-[0.15em] text-brand-primary/80 mb-8">
          Trusted Partners
        </p>
        <div className="flex animate-partners-scroll w-max">
          {[...Array(4)].map((_, setIndex) => (
            <div key={setIndex} className="flex items-center">
              {bandPartners.map((p: any) => (
                <Link
                  key={`${setIndex}-${p.name || p.id}`}
                  href={p.url || '#'}
                  target={p.url?.startsWith('http') ? '_blank' : undefined}
                  rel={p.url?.startsWith('http') ? 'noopener' : undefined}
                  className="flex-shrink-0 mx-6 sm:mx-10 h-12 sm:h-14 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-4 focus-visible:ring-offset-brand-secondary"
                >
                  <PartnerLogo src={normalizeLogo(p.logoUrl)} alt={p.name || 'Partner'} />
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* ════════ NEWSLETTER ════════ */}
      <section id="contact" className="py-28 md:py-36 px-6 bg-brand-secondary">
        <motion.div
          className="max-w-[700px] mx-auto text-center"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={scrollRevealVariants}
        >
          <p className="font-display text-xs font-medium uppercase tracking-[0.2em] text-brand-primary/80 mb-3">
            Stay Updated
          </p>
          <h2 className="font-display text-3xl md:text-5xl font-bold uppercase tracking-tight text-brand-primary mb-4">
            Join the Community
          </h2>
          <p className="font-body text-base text-brand-primary/80 leading-relaxed mb-10">
            Get the latest training tips, new program launches, and platform updates delivered to your inbox.
          </p>
          <form
            className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
            onSubmit={(e) => e.preventDefault()}
          >
            <input
              type="email"
              placeholder="your@email.com"
              aria-label="Email address"
              className="flex-1 rounded-field px-5 py-3.5 bg-white border border-brand-primary/15 text-brand-primary font-body text-sm outline-none focus:border-brand-primary transition-colors"
            />
            <button
              type="submit"
              className="rounded-full px-7 py-3.5 bg-brand-primary text-white font-display text-sm font-semibold uppercase tracking-wider border border-brand-primary hover:bg-brand-primary-dark transition-colors"
            >
              Subscribe
            </button>
          </form>
        </motion.div>
      </section>

      {/* ════════ CTA ════════ */}
      <section className="relative py-36 md:py-44 px-6 text-center overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src={pexelsImages.cta!}
            alt="Start your fitness journey"
            fill
            className="object-cover"
            sizes="100vw"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-brand-primary/85 to-brand-primary/50" />
        </div>
        <motion.div
          className="relative z-10 max-w-[700px] mx-auto"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={scrollRevealVariants}
        >
          <h2 className="font-display text-4xl md:text-6xl font-bold uppercase tracking-tight text-white leading-none mb-4">
            Start Your <br /><span className="text-brand-secondary/90">Fitness Journey</span>
          </h2>
          <p className="font-body text-base text-white/80 mb-8">
            Join hundreds of athletes and trainers already using Massimino to train smarter, safer, and together.
          </p>
          <Link
            href="/signup"
            className="rounded-full inline-flex items-center gap-2 px-12 py-4 bg-cream text-petrol font-display text-base font-bold uppercase tracking-wider hover:bg-paper hover:-translate-y-0.5 transition-all"
          >
            Get Started Today
          </Link>
        </motion.div>
      </section>

      {/* ════════ FOOTER RUNNER ════════ */}
      <div className="py-3 overflow-hidden bg-brand-primary">
        <div className="flex animate-marquee-scroll w-max">
          {[...Array(2)].map((_, i) => (
            <span key={i} className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-white/80 px-12 whitespace-nowrap">
              #MassiminoFitness &bull; #TrainSafe &bull; #ExpertGuidance &bull; #TrackProgress &bull; #EvidenceBased &bull; #FitnessForAll &bull; #SafeWorkouts &bull; #BuildStrength
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
