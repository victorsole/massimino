// src/app/sitemap.ts
// Served at /sitemap.xml (declared in public/robots.txt).

import type { MetadataRoute } from 'next'
import { prisma } from '@/core/database/client'
import { bioProfileUrl } from '@/lib/bio-url'
import { programmePath } from '@/lib/programme_page'
import { COUNTRIES, countryPath } from '@/data/fitness/country_page'
import { RANKINGS, rankingPath } from '@/data/fitness/ranking_page'
import { exercisePath, MUSCLES, musclePath } from '@/lib/exercise_page'
import { LIST_IDS, VOCABULARY, vocabularyUri } from '@/lib/vocabulary'
import { publicProgrammes } from '@/services/workout/catalogue'
import { publicExercises } from '@/services/workout/public_exercises'
import { LISTED_TRAINER } from '@/services/search/page_news'

const BASE_URL = 'https://massimino.fitness'

// Regenerate once a day so new trainer profiles are picked up
export const revalidate = 86400

/** The day the Fitness Intelligence pages last changed */
const FITNESS_PAGES_CHANGED = '2026-12-29'

type StaticRoute = {
  path: string
  priority: number
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']
  // Date the page content last changed, when it is known. Pages without one omit
  // lastModified: search engines ignore it once it is always "today".
  lastModified?: string
}

/** The lists of the vocabulary. Their terms are linked from there. */
const VOCABULARY_LISTS: MetadataRoute.Sitemap = LIST_IDS.map((id) => ({
  url: vocabularyUri(id), lastModified: VOCABULARY.modified, changeFrequency: 'monthly', priority: 0.5,
}))

const STATIC_ROUTES: StaticRoute[] = [
  { path: '/', priority: 1, changeFrequency: 'weekly' },
  { path: '/exercises', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/programs', priority: 0.9, changeFrequency: 'weekly' },
  { path: '/fitness-intelligence', priority: 0.9, changeFrequency: 'monthly', lastModified: FITNESS_PAGES_CHANGED },
  { path: '/community', priority: 0.7, changeFrequency: 'daily' },
  { path: '/teams/discover', priority: 0.7, changeFrequency: 'weekly' },
  { path: '/partnerships', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/developers', priority: 0.7, changeFrequency: 'monthly' },
  { path: '/mcp', priority: 0.6, changeFrequency: 'monthly' },
  { path: '/vocabulary', priority: 0.7, changeFrequency: 'monthly', lastModified: VOCABULARY.modified },
  { path: '/ontology', priority: 0.7, changeFrequency: 'monthly', lastModified: VOCABULARY.modified },
  { path: '/safety', priority: 0.6, changeFrequency: 'yearly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/signup', priority: 0.5, changeFrequency: 'yearly' },
  // "Last Updated" dates stated on the pages themselves
  { path: '/privacy', priority: 0.3, changeFrequency: 'yearly', lastModified: '2026-12-22' },
  { path: '/terms', priority: 0.3, changeFrequency: 'yearly', lastModified: '2025-10-30' },
  { path: '/cookies', priority: 0.3, changeFrequency: 'yearly' },
  { path: '/legal/subprocessors', priority: 0.2, changeFrequency: 'yearly' },
]

/** Most recent change to a curated exercise, the set /exercises shows by default */
async function getExercisesLastModified(): Promise<Date | undefined> {
  try {
    const latest = await prisma.exercises.findFirst({
      where: { isActive: true, curated: true },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    })
    return latest?.updatedAt
  } catch {
    // Database unavailable (e.g. during build): leave the date out
    return undefined
  }
}

/**
 * Public bio profiles of verified, active trainers only, matching the
 * profiles pre-rendered by /bio/[username]. Athlete profiles stay out.
 */
async function getTrainerProfiles(): Promise<MetadataRoute.Sitemap> {
  try {
    const trainers = await prisma.users.findMany({
      where: LISTED_TRAINER,
      select: { massiminoUsername: true, updatedAt: true },
      take: 5000,
    })

    return trainers.map(trainer => ({
      url: bioProfileUrl(trainer.massiminoUsername!),
      lastModified: trainer.updatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }))
  } catch (error) {
    // Database unavailable (e.g. during build): ship the static routes only
    console.warn('Sitemap: could not load trainer profiles', error)
    return []
  }
}

/** The programmes anyone may read, at the address their own page names as the right one */
async function getProgrammes(): Promise<MetadataRoute.Sitemap> {
  try {
    const groups = await publicProgrammes()
    return groups.flatMap((group) => group.programmes).map((programme) => ({
      url: `${BASE_URL}${programmePath(programme.id)}`,
      lastModified: programme.updatedAt,
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    }))
  } catch (error) {
    console.warn('Sitemap: could not load programmes', error)
    return []
  }
}

/** A page for each muscle and for each exercise with a full guide. The short ones are left out. */
async function getExercises(): Promise<MetadataRoute.Sitemap> {
  const muscles = MUSCLES.map((muscle) => ({ url: `${BASE_URL}${musclePath(muscle)}`, changeFrequency: 'monthly' as const, priority: 0.7 }))
  try {
    const exercises = (await publicExercises()).filter((exercise) => exercise.full)
    return [
      ...muscles,
      ...exercises.map((exercise) => ({
        url: `${BASE_URL}${exercisePath(exercise.slug)}`,
        lastModified: exercise.updatedAt,
        changeFrequency: 'yearly' as const,
        priority: 0.5,
      })),
    ]
  } catch (error) {
    console.warn('Sitemap: could not load exercises', error)
    return muscles
  }
}

const FITNESS_PAGES: MetadataRoute.Sitemap = [...RANKINGS.map((r) => rankingPath(r.layer.id)), ...COUNTRIES.map(countryPath)].map((path) => ({
  url: `${BASE_URL}${path}`,
  lastModified: FITNESS_PAGES_CHANGED,
  changeFrequency: 'yearly',
  priority: 0.8,
}))

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const exercisesLastModified = await getExercisesLastModified()

  const staticEntries = STATIC_ROUTES.map(route => {
    const lastModified = route.path === '/exercises' ? exercisesLastModified : route.lastModified
    return {
      url: `${BASE_URL}${route.path === '/' ? '' : route.path}`,
      ...(lastModified && { lastModified }),
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    }
  })

  const [programmes, exercises, trainers] = await Promise.all([getProgrammes(), getExercises(), getTrainerProfiles()])
  return [...staticEntries, ...VOCABULARY_LISTS, ...FITNESS_PAGES, ...programmes, ...exercises, ...trainers]
}
