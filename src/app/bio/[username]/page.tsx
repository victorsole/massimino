// src/app/bio/[username]/page.tsx
/**
 * Massitree Public Profile Pages
 * massimino.fitness/bio/{username} (see src/lib/bio-url.ts)
 * Server-side rendered trainer profiles with SEO optimization
 */

import { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { prisma } from '@/core/database/client'
import { UserPublicProfile } from '@/components/layout/user_public_profile'
import { Share2 } from 'lucide-react'
import { ShareButton } from '@/components/ui/share_button'
import { JsonLd, organisationId } from '@/components/seo/json_ld'
import { bioProfileUrl } from '@/lib/bio-url'
import { effectiveVisibility } from '@/lib/profile_visibility'

// Never prerendered: a profile that turns private must disappear at once, not at the next deploy
export const dynamic = 'force-dynamic'

// ===== INLINE FUNCTIONS =====

/**
 * Fetch user by massiminoUsername
 * Returns null if database is unavailable (during build) or user not found
 */
async function getUserByUsername(username: string) {
  try {
    const user = await prisma.users.findUnique({
      where: { massiminoUsername: username },
      select: {
        id: true,
        name: true,
        image: true,
        role: true,
        trainerVerified: true,
        trainerBio: true,
        status: true,
        city: true,
        state: true,
        profileVisibility: true,
        safety_settings: { select: { profileVisibility: true } }
      }
    })

    return user
  } catch (error) {
    // Database unavailable during build - return null for graceful handling
    console.warn(`Database unavailable when fetching user: ${username}`)
    return null
  }
}

/**
 * Generate metadata for SEO
 */
export async function generateMetadata(
  props: {
    params: Promise<{ username: string }>
  }
): Promise<Metadata> {
  const params = await props.params;
  const user = await getUserByUsername(params.username)

  if (!user) {
    return {
      title: 'Profile Not Found',
      description: 'This trainer profile could not be found.'
    }
  }

  // Metadata is read by search engines and link previews, so only public profiles fill it in
  if (user.status !== 'ACTIVE' || effectiveVisibility(user) !== 'PUBLIC') {
    return { title: 'Massimino profile', robots: { index: false, follow: false } }
  }

  const name = user.name || 'Trainer'
  const roleLabel = user.role === 'TRAINER' ? 'Fitness trainer' : 'Fitness profile'
  const bio = user.trainerBio || user.role === 'TRAINER' ? `${name} is a fitness professional on Massimino.` : `${name} trains with Massimino.`
  const location = user.city && user.state ? `${user.city}, ${user.state}` : ''

  return {
    title: `${name} - ${roleLabel}`,
    description: bio.slice(0, 160),
    openGraph: {
      title: `${name} - ${roleLabel}`,
      description: bio.slice(0, 160),
      url: bioProfileUrl(params.username),
      siteName: 'Massimino',
      images: user.image ? [
        {
          url: user.image,
          width: 800,
          height: 800,
          alt: `${name}'s profile picture`
        }
      ] : ['/opengraph-image'],
      locale: 'en_US',
      type: 'profile'
    },
    twitter: {
      card: 'summary_large_image',
      title: `${name} - ${roleLabel}`,
      description: bio.slice(0, 160),
      images: user.image ? [user.image] : ['/twitter-image']
    },
    alternates: {
      canonical: bioProfileUrl(params.username)
    },
    other: {
      'profile:username': params.username,
      'profile:role': user.role,
      ...(location && { 'profile:location': location })
    }
  }
}

// ===== PAGE COMPONENT =====

export default async function BioPage(
  props: {
    params: Promise<{ username: string }>
  }
) {
  const params = await props.params;
  const user = await getUserByUsername(params.username)

  // 404 if user not found
  if (!user) {
    notFound()
  }

  // 403 if user is suspended
  if (user.status === 'SUSPENDED') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Profile Unavailable
          </h1>
          <p className="text-gray-600">
            This profile is currently unavailable.
          </p>
        </div>
      </div>
    )
  }

  // Search engines read the name only when the profile is public
  const open = user.status === 'ACTIVE' && effectiveVisibility(user) === 'PUBLIC'

  // Share functionality (client-side)
  const shareUrl = bioProfileUrl(params.username)
  const shareText = `Check out ${user.name || 'this trainer'}'s profile on Massimino!`

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      {open && (
        <JsonLd
          data={[
            {
              '@type': 'ProfilePage',
              '@id': shareUrl,
              url: shareUrl,
              inLanguage: 'en',
              publisher: { '@id': organisationId() },
              mainEntity: {
                '@type': 'Person',
                name: user.name || params.username,
                alternateName: params.username,
                url: shareUrl,
                ...(user.image?.startsWith('https://') && { image: user.image }),
                ...(user.role === 'TRAINER' && { jobTitle: 'Fitness trainer', memberOf: { '@id': organisationId() } }),
              },
            },
          ]}
        />
      )}
      {/* Header */}
      <header className="border-b bg-white">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <a href="/" className="text-xl font-bold text-purple-600">
            Massimino
          </a>
          <div className="flex items-center gap-2">
            <Share2 size={16} className="text-gray-700" />
            <ShareButton shareUrl={shareUrl} shareText={shareText} />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 py-8">
        {open && <h1 className="sr-only">{user.name || params.username}</h1>}
        <UserPublicProfile
          userId={user.id}
          variant="massitree"
          showActions={true}
          compact={false}
        />

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>
            Powered by{' '}
            <a
              href="https://massimino.fitness"
              target="_blank"
              rel="noopener noreferrer"
              className="text-purple-600 hover:text-purple-800 font-medium"
            >
              Massimino
            </a>
          </p>
          <p className="mt-1">
            Want your own fitness profile?{' '}
            <a
              href="/signup"
              className="text-purple-600 hover:text-purple-800 font-medium"
            >
              Join now
            </a>
          </p>
        </div>
      </main>
    </div>
  )
}
