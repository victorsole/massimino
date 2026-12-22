// src/app/trainer/[username]/page.tsx

import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { Shield, CheckCircle, MapPin, Calendar, Users, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { prisma } from '@/core/database';
import { effectiveVisibility } from '@/lib/profile_visibility';
import { UserRole } from '@prisma/client';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/core';
import { TrainerOffers } from '@/components/coaching/trainer_offers';
import { coachingState, trainerOffers } from '@/services/coaching/offers';
import { isBlocked } from '@/services/safety/blocks';
import { ReportTrainer } from '@/components/safety/report_trainer';

interface TrainerPageProps {
  params: Promise<{
    username: string;
  }>;
  searchParams?: Promise<{ success?: string; canceled?: string }>;
}

async function getTrainerByUsername(username: string) {
  try {
    const user = await prisma.users.findFirst({
      where: {
        // Profile pages link with the id, shared links use the username
        OR: [{ id: username }, { massiminoUsername: { equals: username, mode: 'insensitive' } }],
        role: { in: [UserRole.TRAINER, UserRole.ADMIN] },
        trainer_profiles: { isNot: null },
        status: 'ACTIVE'
      },
      select: {
        id: true,
        name: true,
        image: true,
        role: true,
        profileVisibility: true,
        safety_settings: { select: { profileVisibility: true } },
        trainerVerified: true,
        trainerBio: true,
        trainerRating: true,
        reputationScore: true,
        createdAt: true,
        city: true,
        state: true,
        country: true,
        showLocation: true,
        instagramUrl: true,
        youtubeUrl: true,
        linkedinUrl: true,
        showSocialMedia: true,
        fitnessGoals: true,
        experienceLevel: true,
        preferredWorkoutTypes: true,
        // ownedTeams and workoutLogs are not direct relations on users; fetch separately downstream
      }
    });

    return user && effectiveVisibility(user) === 'PUBLIC' ? user : null;
  } catch (error) {
    // Database unavailable during build - return null
    console.warn(`Database unavailable when fetching trainer: ${username}`)
    return null
  }
}

export async function generateMetadata(props: TrainerPageProps): Promise<Metadata> {
  const params = await props.params;
  const trainer = await getTrainerByUsername(params.username);

  if (!trainer) {
    return {
      title: 'Trainer Not Found',
      description: 'The trainer profile you are looking for could not be found.',
    };
  }

  const trainerName = trainer.name || 'Professional Trainer';
  // Only call a trainer verified when their credentials were checked
  const trainerLabel = trainer.trainerVerified ? 'Verified Trainer' : 'Personal Trainer';
  const description = trainer.trainerBio
    ? trainer.trainerBio.slice(0, 160) + '...'
    : `${trainerName} is a ${trainer.trainerVerified ? 'verified personal' : 'personal'} trainer on Massimino, the safety-first fitness platform.`;

  return {
    title: `${trainerName} - ${trainerLabel}`,
    description,
    openGraph: {
      title: `${trainerName} - ${trainerLabel}`,
      description,
      images: trainer.image ? [{ url: trainer.image }] : ['/opengraph-image'],
      type: 'profile',
      url: `https://massimino.fitness/trainer/${params.username}`,
      siteName: 'Massimino - Safety-First Fitness Community',
    },
    twitter: {
      card: 'summary_large_image',
      title: `${trainerName} - ${trainerLabel}`,
      description,
      images: trainer.image ? [trainer.image] : ['/twitter-image'],
    },
  };
}

export default async function TrainerPage(props: TrainerPageProps) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const trainer = await getTrainerByUsername(params.username);

  if (!trainer) {
    notFound();
  }

  const trainerName = trainer.name || 'Professional Trainer';
  const initials = trainerName.split(' ').map((n: string) => n[0]).join('').toUpperCase();

  const session = await getServerSession(authOptions);
  if (session?.user?.id && (await isBlocked(session.user.id, trainer.id))) notFound();
  const [state, offers] = await Promise.all([
    coachingState(session?.user?.id, trainer.id),
    trainerOffers(trainer.id, session?.user?.id),
  ]);

  // Fetch derived data: owned teams and recent workout logs
  let ownedTeams: any[] = [];
  let workoutLogs: any[] = [];

  try {
    [ownedTeams, workoutLogs] = await Promise.all([
      prisma.teams.findMany({ where: { trainerId: trainer.id, isActive: true, visibility: 'PUBLIC' }, select: { id: true, name: true, _count: { select: { team_members: true } } } }),
      prisma.workout_log_entries.findMany({ where: { userId: trainer.id, date: { gte: new Date(Date.now() - 30 * 86_400_000) } }, select: { date: true }, distinct: ['date'] })
    ])
  } catch (error) {
    // Database unavailable during build - use empty arrays
    console.warn(`Database unavailable when fetching trainer details for: ${trainer.id}`)
  }

  // Calculate workout consistency (percentage of days with workouts in last 30 days)
  const workoutConsistency = Math.min(100, Math.round((new Set(workoutLogs.map((log) => new Date(log.date).toDateString())).size / 30) * 100));

  // Calculate total team members across all teams
  const totalTeamMembers = ownedTeams.reduce((total: number, team: any) => total + team._count.team_members, 0);

  // Format location display
  const locationParts = [trainer.city, trainer.state, trainer.country].filter(Boolean);
  const location = locationParts.join(', ');

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Header Section */}
        <Card className="mb-6 border-0 shadow-lg">
          <CardContent className="pt-6">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="w-24 h-24 border-4 border-white shadow-md rounded-full overflow-hidden bg-blue-600 flex items-center justify-center">
                {trainer.image ? (
                  <img
                    src={trainer.image}
                    alt={trainerName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-white text-2xl font-bold">{initials}</span>
                )}
              </div>

              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-3xl font-bold text-slate-900">{trainerName}</h1>
                  {trainer.trainerVerified && (
                    <Badge className="bg-green-100 text-green-800 border-green-200">
                      <CheckCircle className="w-3 h-3 mr-1" />
                      Verified
                    </Badge>
                  )}
                </div>

                <p className="text-slate-600 mb-3">
                  Professional Trainer on Massimino - Safety-First Fitness Community
                </p>

                <div className="flex flex-wrap gap-4 text-sm text-slate-500">
                  {trainer.showLocation && location && (
                    <div className="flex items-center gap-1">
                      <MapPin className="w-4 h-4" />
                      {location}
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    Training since {new Date(trainer.createdAt).getFullYear()}
                  </div>
                  <div className="flex items-center gap-1">
                    <Shield className="w-4 h-4" />
                    Safety Score: {trainer.reputationScore}/100
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {searchParams?.success === 'true' && (
          <p role="status" className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-green-800">
            Thank you. Your payment has gone through.
          </p>
        )}
        {searchParams?.canceled === 'true' && (
          <p role="status" className="mb-6 rounded-lg border bg-card p-4 text-gray-700">The payment was cancelled. Nothing has been charged.</p>
        )}

        <TrainerOffers trainerId={trainer.id} trainerName={trainerName} state={state} offers={offers} />

        {/* Bio Section */}
        {trainer.trainerBio && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl">About {trainerName}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                {trainer.trainerBio}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Stats Section */}
        <div className="grid md:grid-cols-3 gap-4 mb-6">
          <Card className="border-0 shadow-lg">
            <CardContent className="pt-6 text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <TrendingUp className="w-6 h-6 text-blue-600" />
                <span className="text-2xl font-bold text-slate-900">{workoutConsistency}%</span>
              </div>
              <p className="text-slate-600 text-sm">Workout Consistency</p>
              <p className="text-xs text-slate-500 mt-1">Last 30 days</p>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardContent className="pt-6 text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Users className="w-6 h-6 text-green-600" />
                <span className="text-2xl font-bold text-slate-900">{totalTeamMembers}</span>
              </div>
              <p className="text-slate-600 text-sm">Team Members</p>
              <p className="text-xs text-slate-500 mt-1">Across {ownedTeams.length} {ownedTeams.length === 1 ? 'team' : 'teams'}</p>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-lg">
            <CardContent className="pt-6 text-center">
              <div className="flex items-center justify-center gap-2 mb-2">
                <Shield className="w-6 h-6 text-purple-600" />
                <span className="text-2xl font-bold text-slate-900">{trainer.reputationScore}</span>
              </div>
              <p className="text-slate-600 text-sm">Safety Rating</p>
              <p className="text-xs text-slate-500 mt-1">Out of 100</p>
            </CardContent>
          </Card>
        </div>

        {/* Specialisations */}
        {trainer.preferredWorkoutTypes.length > 0 && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl">Training Specialisations</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {trainer.preferredWorkoutTypes.map((type: string, index: number) => (
                  <Badge key={index} variant="secondary" className="text-sm">
                    {type}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Teams Section */}
        {ownedTeams.length > 0 && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl">My Training Teams</CardTitle>
              <CardDescription>
                Community groups led by {trainerName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {ownedTeams.map((team: any) => (
                  <div key={team.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                    <div>
                      <h3 className="font-semibold text-slate-900">{team.name}</h3>
                      <p className="text-sm text-slate-600">{team._count.team_members} {team._count.team_members === 1 ? 'member' : 'members'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Social Media Links */}
        {trainer.showSocialMedia && (trainer.instagramUrl || trainer.youtubeUrl || trainer.linkedinUrl) && (
          <Card className="mb-6 border-0 shadow-lg">
            <CardHeader>
              <CardTitle className="text-xl">Connect With Me</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-3">
                {trainer.instagramUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={trainer.instagramUrl} target="_blank" rel="noopener noreferrer">
                      Instagram
                    </a>
                  </Button>
                )}
                {trainer.youtubeUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={trainer.youtubeUrl} target="_blank" rel="noopener noreferrer">
                      YouTube
                    </a>
                  </Button>
                )}
                {trainer.linkedinUrl && (
                  <Button variant="outline" size="sm" asChild>
                    <a href={trainer.linkedinUrl} target="_blank" rel="noopener noreferrer">
                      LinkedIn
                    </a>
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Call to Action */}
        {state === 'visitor' && (
        <Card className="border-0 shadow-lg bg-gradient-to-r from-blue-600 to-purple-600 text-white">
          <CardContent className="pt-6 text-center">
            <h2 className="text-2xl font-bold mb-2">Ready to Train Safely?</h2>
            <p className="mb-4 text-blue-100">
              Join Massimino's safety-first fitness community and train with {trainerName}.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                size="lg"
                className="bg-white text-blue-600 hover:bg-blue-50"
                asChild
              >
                <a href={`/signup?callbackUrl=${encodeURIComponent(`/trainer/${params.username}`)}`}>
                  Join Massimino
                </a>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-white text-white hover:bg-white hover:text-blue-600"
                asChild
              >
                <a href="/">
                  Learn More
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
        )}

        {state !== 'visitor' && state !== 'self' && <ReportTrainer userId={trainer.id} name={trainerName} />}

        {/* Footer */}
        <div className="text-center mt-8 pt-6 border-t border-slate-200">
          <p className="text-slate-500 text-sm">
            <strong>Massimino</strong> - The Safety-First Fitness Community
          </p>
          <p className="text-slate-600 text-xs mt-1">
            {trainer.trainerVerified ? 'Verified trainer • ' : ''}Anti-creep protection • Professional standards
          </p>
        </div>
      </div>
    </div>
  );
}
