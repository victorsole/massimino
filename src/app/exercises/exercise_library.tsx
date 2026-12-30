// src/app/exercises/exercise_library.tsx

'use client';

import { useSession } from 'next-auth/react';
import { save } from '@/lib/save'
import { notify } from '@/lib/notify'
import { exerciseImageUrl, hideBrokenImage } from '@/lib/exercise-image';
import { ExerciseGuide } from '@/components/workout-log/exercise_guide';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { textMatches } from '@/lib/workout/search';
import { choicesFor, hasTerm, namesOneOf, patternTerms, type Choice } from '@/lib/vocabulary/terms';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Search,
  Filter,
  Dumbbell,
  Play,
  Image as ImageIcon,
  Eye,
  ChevronLeft,
  ChevronRight,
  RefreshCw
} from 'lucide-react';
import { Exercise } from '@/types/workout';
import { motion } from 'framer-motion';
import { heroVariants, fadeInVariants, staggerContainerVariants, staggerItemVariants } from '@/lib/animations/variants';
import { useReducedMotion } from '@/hooks/use_reduced_motion';

interface ExerciseFilters {
  search: string;
  category: string;
  muscleGroup: string;
  equipment: string;
  difficulty: string;
  bodyPart: string;
  movementPattern: string;
  type: string;
  tag: string;
  curatedOnly: boolean;
  mediaStatus?: 'all' | 'with' | 'without';
}

interface ExerciseStats {
  totalExercises: number;
  categories: string[];
  muscleGroups: Choice[];
  equipment: Choice[];
  bodyParts: string[];
  movementPatterns: Choice[];
  types: string[];
  tags: string[];
}

function Popup({ title, description, onClose, children }: { title: string; description?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92dvh] max-w-2xl flex-col gap-3 p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-6">{title}</DialogTitle>
          <DialogDescription className={description ? undefined : 'sr-only'}>{description ?? 'About this exercise'}</DialogDescription>
        </DialogHeader>
        <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-1">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export default function ExerciseLibrary() {
  const prefersReducedMotion = useReducedMotion();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [myExercises, setMyExercises] = useState<any[]>([]);
  const [filteredExercises, setFilteredExercises] = useState<Exercise[]>([]);
  const [filters, setFilters] = useState<ExerciseFilters>({
    search: '',
    category: 'all',
    muscleGroup: 'all',
    equipment: 'all',
    difficulty: 'all',
    bodyPart: 'all',
    movementPattern: 'all',
    type: 'all',
    tag: 'all',
    curatedOnly: true,
    mediaStatus: 'all',
  });
  const [moreFilters, setMoreFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  /** Goes up to load everything again */
  const [round, setRound] = useState(0);
  /** Which list is on the screen: only the curated ones, or all; null before the first */
  const [shownCurated, setShownCurated] = useState<boolean | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [activeTab, setActiveTab] = useState<'all'|'mine'>(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      return url.searchParams.get('view') === 'my' ? 'mine' : 'all'
    }
    return 'all'
  });
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [mediaForm, setMediaForm] = useState<{ provider: string; url: string; title?: string }>({ provider: 'youtube', url: '' });
  const [targetRef, setTargetRef] = useState<{ type: 'global'|'user'; id: string } | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [highlightPulse, setHighlightPulse] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    category: '',
    muscleGroups: '',
    equipment: '',
    difficulty: 'BEGINNER',
    instructions: '',
    safetyNotes: '',
    visibility: 'private',
  });
  const [linkModal, setLinkModal] = useState<{ userExerciseId: string; name: string } | null>(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkResults, setLinkResults] = useState<Exercise[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/workout/exercises?fields=short&include=cover,mediaCount${filters.curatedOnly ? '&curated=true' : ''}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Exercises: ${res.status}`))))
      .then((data) => {
        setExercises(data);
        setShownCurated(filters.curatedOnly);
        setLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error('Error fetching exercises:', error);
        notify('The exercises could not be loaded. Please try again.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [filters.curatedOnly, round]);

  // A library of one's own needs an account
  const { status } = useSession();
  useEffect(() => {
    if (status !== 'authenticated') return;
    const controller = new AbortController();
    const signal = controller.signal;
    const loadMyExercises = async () => {
      try {
        const r = await fetch('/api/workout/my_exercises', { signal });
        if (r.ok && !signal.aborted) {
          const data = await r.json();
          setMyExercises(data);
        } else if (!signal.aborted) {
          setMyExercises([]);
        }
      } catch (error) {
        if ((error as any)?.name !== 'AbortError') {
          setMyExercises([]);
        }
      }
    };
    loadMyExercises();
    return () => controller.abort();
  }, [status]);

  const source: any[] = activeTab === 'mine' ? myExercises : exercises;
  const stats = useMemo<ExerciseStats>(() => {
    const choices = (pick: (e: any) => string | string[] | null | undefined) => {
      const seen = new Map<string, string>();
      source.flatMap((e) => pick(e) ?? []).forEach((v: string) => v.trim() && !seen.has(v.toLowerCase()) && seen.set(v.toLowerCase(), v));
      return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
    };
    return {
      totalExercises: source.length,
      categories: choices((e) => e.category),
      muscleGroups: choicesFor('muscle', source.flatMap((e) => e.muscleGroups ?? [])),
      equipment: choicesFor('equipment', source.flatMap((e) => e.equipment ?? [])),
      bodyParts: choices((e) => e.bodyPart),
      movementPatterns: choicesFor('pattern', source.map((e) => e.movementPattern).filter((p) => patternTerms.find(p))),
      types: choices((e) => e.type),
      tags: choices((e) => e.tags),
    };
  }, [source]);

  // A link to one exercise (/exercises?exerciseId=...&openMedia=1) opens it, once
  const linkOpened = useRef(false);
  useEffect(() => {
    if (linkOpened.current || shownCurated !== filters.curatedOnly) return;
    const params = new URLSearchParams(window.location.search);
    const exerciseId = params.get('exerciseId');
    const found = exerciseId && exercises.find((e) => e.id === exerciseId);
    if (found) {
      linkOpened.current = true;
      setActiveTab('all');
      setSelectedExercise(found);
      setHighlightedId(exerciseId);
      setHighlightPulse(true);
      setTimeout(() => setHighlightPulse(false), 4000);
      if (params.get('openMedia') === '1') {
        setTargetRef({ type: 'global', id: exerciseId });
        setShowMediaModal(true);
      }
    } else if (exerciseId && filters.curatedOnly) {
      setFilters((now) => ({ ...now, curatedOnly: false }));
    } else {
      linkOpened.current = true;
    }
  }, [exercises, shownCurated, filters.curatedOnly]);

  // Auto-scroll highlighted card into view when it appears
  useEffect(() => {
    if (!highlightedId) return;
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-ex-id="${highlightedId}"]`);
      if (el && 'scrollIntoView' in el) {
        (el as any).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 100);
    return () => clearTimeout(t);
  }, [highlightedId, filteredExercises, currentPage]);

  // Ensure pagination jumps to the page containing the highlighted exercise
  useEffect(() => {
    if (!highlightedId) return;
    // Avoid repeated jumps for the same target
    const markerId = `__paged__${highlightedId}`;
    if ((window as any)[markerId]) return;
    const idx = (filteredExercises as any[]).findIndex((e) => e.id === highlightedId);
    if (idx >= 0) {
      const targetPage = Math.floor(idx / itemsPerPage) + 1;
      if (targetPage !== currentPage) {
        (window as any)[markerId] = true;
        setCurrentPage(targetPage);
        return;
      }
      (window as any)[markerId] = true;
    }
  }, [highlightedId, filteredExercises, itemsPerPage, currentPage]);

  // Filter exercises when filters, tab, or source data change
  useEffect(() => {
    filterExercises();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, filters]);

  // The closest names in the library while they type
  useEffect(() => {
    if (!linkModal || linkSearch.trim().length < 2) {
      setLinkResults([]);
      return;
    }
    const controller = new AbortController();
    const wait = setTimeout(() => {
      fetch(`/api/workout/exercises?search=${encodeURIComponent(linkSearch)}&limit=10`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => setLinkResults(Array.isArray(data) ? data : []))
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(wait);
      controller.abort();
    };
  }, [linkModal, linkSearch]);

  const filterExercises = () => {
    const same = (value: string | null | undefined, chosen?: string) => !chosen || chosen === 'all' || (value ?? '').toLowerCase() === chosen.toLowerCase();
    const has = (values: string[] | null | undefined, chosen: string) => !chosen || chosen === 'all' || (values ?? []).some((v) => same(v, chosen));
    const is = (kind: 'muscle' | 'equipment' | 'pattern', values: string[] | null | undefined, chosen: string) => !chosen || chosen === 'all' || hasTerm(kind, values ?? [], chosen);
    let filtered = source.filter((e) =>
      (textMatches(filters.search, e.name, e.category, ...(e.muscleGroups ?? []), ...(e.equipment ?? [])) || namesOneOf(filters.search, e.muscleGroups, e.equipment))
      && same(e.category, filters.category)
      && is('muscle', e.muscleGroups, filters.muscleGroup)
      && is('equipment', e.equipment, filters.equipment)
      && same(e.difficulty, filters.difficulty)
      && same(e.bodyPart, filters.bodyPart)
      && is('pattern', [e.movementPattern], filters.movementPattern)
      && same(e.type, filters.type)
      && has(e.tags, filters.tag)
    );

    // Media Status filter (global exercises only)
    if (activeTab === 'all' && filters.mediaStatus && filters.mediaStatus !== 'all') {
      filtered = (filtered as any[]).filter(ex => {
        const mc = (ex as any).mediaCount ?? 0
        return filters.mediaStatus === 'with' ? mc > 0 : mc === 0
      })
    }

    // Sort: mediaCount desc, then name asc (global list only)
    if (activeTab === 'all') {
      filtered = (filtered as any[]).slice().sort((a, b) => {
        const am = ((a as any).mediaCount ?? 0)
        const bm = ((b as any).mediaCount ?? 0)
        if (bm !== am) return bm - am
        return (a.name || '').localeCompare(b.name || '')
      })
    }

    setFilteredExercises(filtered as Exercise[]);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      category: 'all',
      muscleGroup: 'all',
      equipment: 'all',
      difficulty: 'all',
      bodyPart: 'all',
      movementPattern: 'all',
      type: 'all',
      tag: 'all',
      curatedOnly: true,
      mediaStatus: 'all',
    });
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'BEGINNER': return 'bg-green-100 text-green-800';
      case 'INTERMEDIATE': return 'bg-yellow-100 text-yellow-800';
      case 'ADVANCED': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category.toLowerCase()) {
      case 'compound': return 'bg-blue-100 text-blue-800';
      case 'isolation': return 'bg-purple-100 text-purple-800';
      case 'cardio': return 'bg-orange-100 text-orange-800';
      case 'mobility': return 'bg-teal-100 text-teal-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const inUse = Object.entries(filters).filter(([name, value]) => !['search', 'curatedOnly'].includes(name) && value && value !== 'all').length;

  // Pagination
  const totalPages = Math.ceil(filteredExercises.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const currentExercises = filteredExercises.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <motion.div
        className="mb-8"
        variants={!prefersReducedMotion ? heroVariants : undefined}
        initial={!prefersReducedMotion ? "hidden" : undefined}
        animate={!prefersReducedMotion ? "visible" : undefined}
      >
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">Exercise Database</h1>
            <p className="text-sm sm:text-base text-gray-600">
              Browse and search through our comprehensive database of fitness exercises
            </p>
          </div>
          <Button asChild className="bg-gradient-to-r from-brand-primary to-brand-primary-dark hover:from-brand-primary-dark hover:to-blue-900 self-start flex-shrink-0">
            <a href="/exercises/contribute">
              Fill the Gym
            </a>
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant={activeTab==='all' ? 'default' : 'outline'} onClick={() => setActiveTab('all')}>All Exercises</Button>
          <Button variant={activeTab==='mine' ? 'default' : 'outline'} onClick={() => setActiveTab('mine')}><span className="sm:hidden">My Library</span><span className="hidden sm:inline">My Exercise Library</span></Button>
          {activeTab==='mine' && (
            <Button onClick={() => setShowCreateModal(true)}>Create Exercise</Button>
          )}
        </div>
      </motion.div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 mb-8">
        <Card>
          <CardContent className="p-3 sm:p-6">
            <div className="flex items-center">
              <Dumbbell className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600 flex-shrink-0" />
              <div className="ml-3 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600">Total Exercises</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900">{stats.totalExercises}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3 sm:p-6">
            <div className="flex items-center">
              <div className="h-6 w-6 sm:h-8 sm:w-8 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-purple-600 font-bold text-xs sm:text-sm">C</span>
              </div>
              <div className="ml-3 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600">Categories</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900">{stats.categories.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3 sm:p-6">
            <div className="flex items-center">
              <div className="h-6 w-6 sm:h-8 sm:w-8 bg-green-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-green-600 font-bold text-xs sm:text-sm">M</span>
              </div>
              <div className="ml-3 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600">Muscle Groups</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900">{stats.muscleGroups.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3 sm:p-6">
            <div className="flex items-center">
              <div className="h-6 w-6 sm:h-8 sm:w-8 bg-orange-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-orange-600 font-bold text-xs sm:text-sm">E</span>
              </div>
              <div className="ml-3 sm:ml-4 min-w-0">
                <p className="text-xs sm:text-sm font-medium text-gray-600">Equipment Types</p>
                <p className="text-xl sm:text-2xl font-bold text-gray-900">{stats.equipment.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <motion.div
        variants={!prefersReducedMotion ? fadeInVariants : undefined}
        initial={!prefersReducedMotion ? "hidden" : undefined}
        animate={!prefersReducedMotion ? "visible" : undefined}
        transition={{ delay: 0.2 }}
      >
      <Card className="mb-8">
        <CardHeader>
          <CardTitle as="h2" className="flex items-center">
            <Filter className="h-5 w-5 mr-2" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
            <div className="sm:col-span-2 lg:col-span-2">
              <label className="text-sm font-medium text-gray-700 mb-2 block">Search</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input aria-label="Search exercises"
                  placeholder="Search exercises..."
                  value={filters.search}
                  onChange={(e) => setFilters(prev => ({ ...prev, search: e.target.value }))}
                  className="pl-10"
                />
              </div>
            </div>

            {/* On phones the exercises come first; the other filters open with a button */}
            <Button variant="outline" className="h-11 sm:hidden" aria-expanded={moreFilters} onClick={() => setMoreFilters((open) => !open)}>
              <Filter className="mr-2 h-4 w-4" aria-hidden />
              {moreFilters ? 'Fewer filters' : `More filters${inUse > 0 ? ` (${inUse} in use)` : ''}`}
            </Button>
            <div className={moreFilters ? 'contents' : 'hidden sm:contents'}>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Category</label>
              <Select
                value={filters.category}
                onValueChange={(value) => setFilters(prev => ({ ...prev, category: value }))}
              >
                <SelectTrigger aria-label="Category">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {stats.categories.map(category => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Muscle Group</label>
              <Select
                value={filters.muscleGroup}
                onValueChange={(value) => setFilters(prev => ({ ...prev, muscleGroup: value }))}
              >
                <SelectTrigger aria-label="Muscle Group">
                  <SelectValue placeholder="All muscle groups" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All muscle groups</SelectItem>
                  {stats.muscleGroups.map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Equipment</label>
              <Select
                value={filters.equipment}
                onValueChange={(value) => setFilters(prev => ({ ...prev, equipment: value }))}
              >
                <SelectTrigger aria-label="Equipment">
                  <SelectValue placeholder="All equipment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All equipment</SelectItem>
                  {stats.equipment.map((e) => (
                    <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Difficulty</label>
              <Select
                value={filters.difficulty}
                onValueChange={(value) => setFilters(prev => ({ ...prev, difficulty: value }))}
              >
                <SelectTrigger aria-label="Difficulty">
                  <SelectValue placeholder="All difficulties" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All difficulties</SelectItem>
                  <SelectItem value="BEGINNER">Beginner</SelectItem>
                  <SelectItem value="INTERMEDIATE">Intermediate</SelectItem>
                  <SelectItem value="ADVANCED">Advanced</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Body Part</label>
              <Select value={filters.bodyPart} onValueChange={(value) => setFilters(prev => ({ ...prev, bodyPart: value }))}>
                <SelectTrigger aria-label="Body Part">
                  <SelectValue placeholder="All body parts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All body parts</SelectItem>
                  {stats.bodyParts.map((bp: string) => (
                    <SelectItem key={bp} value={bp}>{bp}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Movement Pattern</label>
              <Select value={filters.movementPattern} onValueChange={(value) => setFilters(prev => ({ ...prev, movementPattern: value }))}>
                <SelectTrigger aria-label="Movement Pattern">
                  <SelectValue placeholder="All movement patterns" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All movement patterns</SelectItem>
                  {stats.movementPatterns.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Type</label>
              <Select value={filters.type} onValueChange={(value) => setFilters(prev => ({ ...prev, type: value }))}>
                <SelectTrigger aria-label="Type">
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {stats.types.map((t: string) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Tag</label>
              <Select value={filters.tag} onValueChange={(value) => setFilters(prev => ({ ...prev, tag: value }))}>
                <SelectTrigger aria-label="Tag">
                  <SelectValue placeholder="All tags" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All tags</SelectItem>
                  {stats.tags.map((tag: string) => (
                    <SelectItem key={tag} value={tag}>{tag}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Media Status</label>
              <Select value={filters.mediaStatus || 'all'} onValueChange={(value) => setFilters(prev => ({ ...prev, mediaStatus: value as any }))}>
                <SelectTrigger aria-label="Media Status">
                  <SelectValue placeholder="All media statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="with">With Media</SelectItem>
                  <SelectItem value="without">Without Media</SelectItem>
                </SelectContent>
              </Select>
            </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mt-4">
            <div className="text-xs sm:text-sm text-gray-600">
              Showing {filteredExercises.length} of {source.length} exercises
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-h-11 items-center gap-2">
                <input id="curatedOnly" type="checkbox" className="h-5 w-5 accent-brand-primary sm:h-4 sm:w-4" checked={filters.curatedOnly} onChange={(e)=>setFilters(prev=>({ ...prev, curatedOnly: e.target.checked }))} />
                <label htmlFor="curatedOnly" className="text-sm">Curated only</label>
              </div>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
              <Button variant="outline" size="sm" onClick={() => setRound((n) => n + 1)}>
                <RefreshCw className="h-4 w-4 mr-1 sm:mr-2" />
                Refresh
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      </motion.div>

      {/* Exercise Grid */}
      <Card>
        <CardHeader>
          <CardTitle as="h2">Browse Exercises</CardTitle>
          <CardDescription>Browse through our curated collection with visual covers</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin mr-2" />
              Loading exercises...
            </div>
          ) : (
            <>
              <motion.div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
                variants={!prefersReducedMotion ? staggerContainerVariants : undefined}
                initial={!prefersReducedMotion ? "hidden" : undefined}
                animate={!prefersReducedMotion ? "visible" : undefined}
                key={currentPage}
              >
                {currentExercises.map((exercise) => {
                  const coverUrl = exerciseImageUrl((exercise as any).coverUrl as string | undefined)
                  const mediaCount = (exercise as any).mediaCount as number | undefined
                  return (
                    <motion.div
                      key={exercise.id}
                      variants={!prefersReducedMotion ? staggerItemVariants : undefined}
                      whileHover={!prefersReducedMotion ? { y: -4, boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' } : undefined}
                      transition={{ type: 'spring', stiffness: 400, damping: 17 }}
                    >
                    <Card
                      data-ex-id={exercise.id}
                      className={`overflow-hidden group h-full ${highlightedId===exercise.id ? `ring-2 ring-brand-primary${highlightPulse ? ' animate-pulse' : ''}` : ''}`}
                    >
                      <div className="relative aspect-video bg-gray-50">
                        <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">No image</div>
                        {coverUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={coverUrl} alt={exercise.name} loading="lazy" onError={hideBrokenImage} className="absolute inset-0 h-full w-full bg-white object-cover" />
                        )}
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          {mediaCount !== undefined && mediaCount > 0 && (
                            <span className="rounded bg-green-600 text-white text-xs px-2 py-0.5 flex items-center gap-1">
                              <ImageIcon className="h-3 w-3" aria-hidden />
                              {mediaCount} media
                            </span>
                          )}
                          {mediaCount === 0 && (
                            <span className="rounded bg-black/70 text-white text-xs px-2 py-0.5">
                              No media
                            </span>
                          )}
                        </div>
                      </div>
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-semibold leading-tight line-clamp-2">{exercise.name}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                              <Badge className={getCategoryColor(exercise.category)}>{exercise.category}</Badge>
                              {(exercise.bodyPart || (exercise as any).bodyPart) && (
                                <Badge variant="outline" className="text-xs">{(exercise as any).bodyPart || exercise.bodyPart}</Badge>
                              )}
                            </div>
                          </div>
                          <Badge className={getDifficultyColor(exercise.difficulty)}>{exercise.difficulty}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {exercise.muscleGroups.slice(0, 3).map((m, i) => (
                            <Badge key={i} variant="outline" className="text-xs">{m}</Badge>
                          ))}
                          {exercise.muscleGroups.length > 3 && (
                            <Badge variant="outline" className="text-xs">+{exercise.muscleGroups.length - 3}</Badge>
                          )}
                        </div>
                        {activeTab === 'all' && (
                          (() => {
                            const mc = (exercise as any).mediaCount ?? 0
                            const xp = mc === 0 ? 50 : (mc < 3 ? 25 : 0)
                            return xp > 0 ? (
                              <div className="text-xs text-green-700 bg-green-50 inline-block px-2 py-1 rounded">
                                {xp} XP available by adding media
                              </div>
                            ) : null
                          })()
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <Button variant="outline" size="sm" onClick={() => setSelectedExercise(exercise)}>
                            <Eye className="h-4 w-4 mr-1" /> View
                          </Button>
                          {activeTab === 'all' && (
                            <Button size="sm" onClick={async () => {
                              if (!(await save('/api/workout/my_exercises', 'POST', { baseExerciseId: (exercise as any).id, name: exercise.name, category: exercise.category, muscleGroups: exercise.muscleGroups, equipment: exercise.equipment, difficulty: exercise.difficulty }))) return
                              notify('Added to your exercises.')
                              const res = await fetch('/api/workout/my_exercises');
                              if (res.ok) setMyExercises(await res.json())
                            }}>Add</Button>
                          )}
                          <Button variant="outline" size="sm" onClick={() => { setTargetRef({ type: activeTab==='mine' ? 'user' : 'global', id: (exercise as any).id }); setShowMediaModal(true) }}>+ Media</Button>
                          {activeTab === 'mine' && !(exercise as any).baseExerciseId && (
                            <Button variant="outline" size="sm" onClick={() => {
                              setLinkModal({ userExerciseId: (exercise as any).id, name: exercise.name });
                              setLinkSearch(exercise.name);
                              setLinkResults([]);
                            }}>Link</Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                    </motion.div>
                  )
                })}
              </motion.div>

              {filteredExercises.length === 0 && (
                <div className="py-10 text-center">
                  <p className="text-muted-foreground">
                    {activeTab === 'mine' && myExercises.length === 0 ? 'Exercises that you add or create are kept here.' : 'No exercises match.'}
                  </p>
                  {activeTab === 'all' && filters.curatedOnly ? (
                    <Button className="mt-3 h-11" onClick={() => setFilters((now) => ({ ...now, curatedOnly: false }))}>Search the whole library</Button>
                  ) : source.length > 0 && (
                    <Button variant="outline" className="mt-3 h-11" onClick={clearFilters}>Clear Filters</Button>
                  )}
                </div>
              )}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mt-6">
                  <div className="text-xs sm:text-sm text-gray-600">
                    Showing {startIndex + 1} to {Math.min(endIndex, filteredExercises.length)} of {filteredExercises.length} exercises
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4">
                    <div className="hidden sm:flex items-center space-x-2">
                      <span className="text-sm text-gray-600">Go to page:</span>
                      <Input
                        type="number"
                        aria-label="Page number"
                        min="1"
                        max={totalPages}
                        value={currentPage}
                        onChange={(e) => {
                          const page = parseInt(e.target.value);
                          if (page >= 1 && page <= totalPages) {
                            goToPage(page);
                          }
                        }}
                        className="w-20 h-8"
                      />
                      <span className="text-sm text-gray-600">of {totalPages}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label="Previous page"
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>

                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {/* First page */}
                      {currentPage > 3 && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => goToPage(1)}
                          >
                            1
                          </Button>
                          {currentPage > 4 && <span className="text-gray-500">...</span>}
                        </>
                      )}
                      
                      {/* Current page and nearby pages */}
                      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                        let page;
                        if (totalPages <= 5) {
                          page = i + 1;
                        } else if (currentPage <= 3) {
                          page = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          page = totalPages - 4 + i;
                        } else {
                          page = currentPage - 2 + i;
                        }
                        
                        if (page < 1 || page > totalPages) return null;
                        
                        return (
                          <Button
                            key={page}
                            variant={currentPage === page ? "default" : "outline"}
                            size="sm"
                            onClick={() => goToPage(page)}
                          >
                            {page}
                          </Button>
                        );
                      })}
                      
                      {/* Last page */}
                      {currentPage < totalPages - 2 && (
                        <>
                          {currentPage < totalPages - 3 && <span className="text-gray-500">...</span>}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => goToPage(totalPages)}
                          >
                            {totalPages}
                          </Button>
                        </>
                      )}
                    </div>

                      <Button
                        variant="outline"
                        size="sm"
                        aria-label="Next page"
                        onClick={() => goToPage(currentPage + 1)}
                        disabled={currentPage === totalPages}
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Exercise Detail Modal */}
      {selectedExercise && (
        <Popup title={selectedExercise.name} onClose={() => setSelectedExercise(null)}>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h4 className="font-semibold mb-2">Category</h4>
                  <Badge className={getCategoryColor(selectedExercise.category)}>
                    {selectedExercise.category}
                  </Badge>
                </div>
                <div>
                  <h4 className="font-semibold mb-2">Difficulty</h4>
                  <Badge className={getDifficultyColor(selectedExercise.difficulty)}>
                    {selectedExercise.difficulty}
                  </Badge>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Muscle Groups</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedExercise.muscleGroups.map((muscleGroup, index) => (
                    <Badge key={index} variant="outline">
                      {muscleGroup}
                    </Badge>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Equipment</h4>
                <div className="flex flex-wrap gap-2">
                  {selectedExercise.equipment.map((equipment, index) => (
                    <Badge key={index} variant="secondary">
                      {equipment}
                    </Badge>
                  ))}
                </div>
              </div>

              {activeTab === 'mine' ? (
                <>
                  {selectedExercise.instructions && (
                    <div>
                      <h4 className="font-semibold mb-2">Instructions</h4>
                      <p className="text-gray-700 whitespace-pre-wrap">
                        {selectedExercise.instructions}
                      </p>
                    </div>
                  )}

                  {selectedExercise.safetyNotes && (
                    <div>
                      <h4 className="font-semibold mb-2">Safety Notes</h4>
                      <p className="text-red-700 whitespace-pre-wrap">
                        {selectedExercise.safetyNotes}
                      </p>
                    </div>
                  )}
                </>
              ) : (
                <ExerciseGuide exerciseId={selectedExercise.id} />
              )}

              <div className="flex space-x-2">
                {activeTab === 'mine' && selectedExercise.videoUrl && (
                  <Button asChild>
                    <a href={selectedExercise.videoUrl} target="_blank" rel="noopener noreferrer">
                      <Play className="h-4 w-4 mr-2" />
                      Watch Video
                    </a>
                  </Button>
                )}
                {activeTab === 'mine' && selectedExercise.imageUrl && (
                  <Button variant="outline" asChild>
                    <a href={selectedExercise.imageUrl} target="_blank" rel="noopener noreferrer">
                      <ImageIcon className="h-4 w-4 mr-2" />
                      View Image
                    </a>
                  </Button>
                )}
                <Button variant="outline" onClick={() => { setTargetRef({ type: activeTab==='mine' ? 'user' : 'global', id: (selectedExercise as any).id }); setShowMediaModal(true) }}>Add Media</Button>
              </div>
        </Popup>
      )}

      {/* Add Media Modal */}
      {showMediaModal && targetRef && (
        <Popup title="Add Media" description="Link Instagram/TikTok/YouTube URLs to this exercise." onClose={() => setShowMediaModal(false)}>
              <div>
                <label className="text-sm block mb-1">Provider</label>
                <Select value={mediaForm.provider} onValueChange={(v) => setMediaForm(prev => ({ ...prev, provider: v }))}>
                  <SelectTrigger aria-label="Provider"><SelectValue placeholder="Select provider" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="youtube">YouTube</SelectItem>
                    <SelectItem value="instagram">Instagram</SelectItem>
                    <SelectItem value="tiktok">TikTok</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm block mb-1">URL</label>
                <Input aria-label="Link, starting with https://" type="url" inputMode="url" placeholder="https://..." value={mediaForm.url} onChange={(e) => setMediaForm(prev => ({ ...prev, url: e.target.value }))} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowMediaModal(false)}>Cancel</Button>
                <Button disabled={!/^https:\/\/\S+\.\S+/.test(mediaForm.url.trim())} onClick={async () => {
                  const endpoint = targetRef.type === 'global' ? `/api/workout/exercises/${targetRef.id}/media` : `/api/workout/my_exercises/${targetRef.id}/media`
                  if (!(await save(endpoint, 'POST', mediaForm))) return
                  notify('Thank you. Your media was sent.')
                  setMediaForm((now) => ({ ...now, url: '' }))
                  setShowMediaModal(false)
                }}>Save</Button>
              </div>
        </Popup>
      )}

      {/* Link to Global Exercise Modal */}
      {linkModal && (
        <Popup title={`Link "${linkModal.name}" to a global exercise`} description="Select the closest match from the global database." onClose={() => setLinkModal(null)}>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input aria-label="Search global exercises" className="pl-10" placeholder="Search global exercises..." value={linkSearch} onChange={(e) => setLinkSearch(e.target.value)} />
              </div>
              <div className="max-h-64 overflow-auto border rounded">
                {linkResults.length === 0 ? (
                  <div className="p-3 text-sm text-gray-500">No results. Try another search.</div>
                ) : linkResults.map((ex: any) => (
                  <button type="button" key={ex.id} className="block w-full border-b p-3 text-left last:border-0 hover:bg-accent focus-visible:bg-accent" onClick={async ()=>{
                    if (!(await save(`/api/workout/my_exercises/${linkModal.userExerciseId}`, 'PUT', { baseExerciseId: ex.id }))) return;
                    const res = await fetch('/api/workout/my_exercises'); if (res.ok) setMyExercises(await res.json());
                    setLinkModal(null);
                  }}>
                    <div className="font-medium">{ex.name}</div>
                    <div className="text-xs text-gray-500">{ex.category} • {(ex.muscleGroups||[]).slice(0,2).join(', ')}</div>
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={()=>setLinkModal(null)}>Cancel</Button>
              </div>
        </Popup>
      )}

      {/* Create Exercise Modal */}
      {showCreateModal && (
        <Popup title="Create Exercise" description="Add a custom exercise to My Exercise Library." onClose={() => setShowCreateModal(false)}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm">Name</label>
                  <Input aria-label="Name" value={createForm.name} onChange={(e)=>setCreateForm({...createForm, name: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm">Category</label>
                  <Input aria-label="Category" value={createForm.category} onChange={(e)=>setCreateForm({...createForm, category: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm">Muscle Groups (comma)</label>
                  <Input aria-label="Muscle Groups (comma)" value={createForm.muscleGroups} onChange={(e)=>setCreateForm({...createForm, muscleGroups: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm">Equipment (comma)</label>
                  <Input aria-label="Equipment (comma)" value={createForm.equipment} onChange={(e)=>setCreateForm({...createForm, equipment: e.target.value})} />
                </div>
                <div>
                  <label className="text-sm">Difficulty</label>
                  <Select value={createForm.difficulty} onValueChange={(v)=>setCreateForm({...createForm, difficulty: v})}>
                    <SelectTrigger aria-label="Difficulty"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="BEGINNER">Beginner</SelectItem>
                      <SelectItem value="INTERMEDIATE">Intermediate</SelectItem>
                      <SelectItem value="ADVANCED">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="text-sm">Visibility</label>
                  <Select value={createForm.visibility} onValueChange={(v)=>setCreateForm({...createForm, visibility: v})}>
                    <SelectTrigger aria-label="Visibility"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="private">Private</SelectItem>
                      <SelectItem value="followers">Followers</SelectItem>
                      <SelectItem value="team">Team</SelectItem>
                      <SelectItem value="public">Public</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="md:col-span-2">
                  <label className="text-sm">Instructions</label>
                  <Input aria-label="Instructions" value={createForm.instructions} onChange={(e)=>setCreateForm({...createForm, instructions: e.target.value})} />
                </div>
                <div className="md:col-span-2">
                  <label className="text-sm">Safety Notes</label>
                  <Input aria-label="Safety Notes" value={createForm.safetyNotes} onChange={(e)=>setCreateForm({...createForm, safetyNotes: e.target.value})} />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={()=>setShowCreateModal(false)}>Cancel</Button>
                <Button disabled={!createForm.name.trim()} onClick={async ()=>{
                  const payload = {
                    name: createForm.name,
                    category: createForm.category || 'Other',
                    muscleGroups: createForm.muscleGroups.split(',').map(s=>s.trim()).filter(Boolean),
                    equipment: createForm.equipment.split(',').map(s=>s.trim()).filter(Boolean),
                    difficulty: createForm.difficulty,
                    instructions: createForm.instructions || undefined,
                    safetyNotes: createForm.safetyNotes || undefined,
                    visibility: createForm.visibility,
                  };
                  if (!(await save('/api/workout/my_exercises', 'POST', payload))) return;
                  const list = await fetch('/api/workout/my_exercises');
                  if (list.ok) setMyExercises(await list.json());
                  setShowCreateModal(false);
                  setCreateForm({ name:'', category:'', muscleGroups:'', equipment:'', difficulty:'BEGINNER', instructions:'', safetyNotes:'', visibility:'private' });
                }}>Create</Button>
              </div>
        </Popup>
      )}
    </div>
  );
}
