// src/app/exercises/page.tsx

'use client';

import { useSession } from 'next-auth/react';
import { save } from '@/lib/save'
import { notify } from '@/lib/notify'
import { exerciseImageUrl } from '@/lib/exercise-image';
import { useState, useEffect, useRef, useCallback } from 'react';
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
import { motion, AnimatePresence } from 'framer-motion';
import { heroVariants, fadeInVariants, staggerContainerVariants, staggerItemVariants, scaleVariants } from '@/lib/animations/variants';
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
  muscleGroups: string[];
  equipment: string[];
  bodyParts: string[];
  movementPatterns: string[];
  types: string[];
  tags: string[];
}

export default function ExercisesPage() {
  const prefersReducedMotion = useReducedMotion();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [myExercises, setMyExercises] = useState<any[]>([]);
  const [filteredExercises, setFilteredExercises] = useState<Exercise[]>([]);
  const [stats, setStats] = useState<ExerciseStats>({
    totalExercises: 0,
    categories: [],
    muscleGroups: [],
    equipment: [],
    bodyParts: [],
    movementPatterns: [],
    types: [],
    tags: [],
  });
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
  const [loading, setLoading] = useState(true);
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

  // Fetch exercises on mount (with AbortController for StrictMode cleanup)
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;

    const loadExercises = async () => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filters.curatedOnly) params.set('curated', 'true');
        const sep = params.toString() ? '&' : '?';
        const response = await fetch(
          `/api/workout/exercises${params.toString() ? `?${params.toString()}` : ''}${sep}include=cover,mediaCount`,
          { signal }
        );
        if (response.ok && !signal.aborted) {
          const data = await response.json();
          setExercises(data);
        }
      } catch (error) {
        if ((error as any)?.name !== 'AbortError') {
          console.error('Error fetching exercises:', error);
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };

    loadExercises();

    return () => controller.abort();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Fetch filter metadata (stats) after exercises are loaded
  const statsLoadedRef = useRef(false);
  useEffect(() => {
    // Only fetch stats once when exercises first load
    if (exercises.length === 0 || statsLoadedRef.current) return;
    statsLoadedRef.current = true;

    const controller = new AbortController();
    const signal = controller.signal;

    const loadStats = async () => {
      try {
        const [categoriesRes, muscleGroupsRes, equipmentRes, bodyPartsRes, movementPatternsRes, typesRes, tagsRes] = await Promise.all([
          fetch('/api/workout/exercises?categories=true', { signal }),
          fetch('/api/workout/exercises?muscleGroups=true', { signal }),
          fetch('/api/workout/exercises?equipment=true', { signal }),
          fetch('/api/workout/exercises?meta=bodyParts', { signal }),
          fetch('/api/workout/exercises?meta=movementPatterns', { signal }),
          fetch('/api/workout/exercises?meta=types', { signal }),
          fetch('/api/workout/exercises?meta=tags', { signal }),
        ]);

        if (signal.aborted) return;

        const categories = categoriesRes.ok ? await categoriesRes.json() : [];
        const muscleGroups = muscleGroupsRes.ok ? await muscleGroupsRes.json() : [];
        const equipment = equipmentRes.ok ? await equipmentRes.json() : [];
        const bodyParts = bodyPartsRes.ok ? await bodyPartsRes.json() : [];
        const movementPatterns = movementPatternsRes.ok ? await movementPatternsRes.json() : [];
        const types = typesRes.ok ? await typesRes.json() : [];
        const tags = tagsRes.ok ? await tagsRes.json() : [];

        if (!signal.aborted) {
          setStats(prevStats => ({
            ...prevStats,
            totalExercises: exercises.length,
            categories,
            muscleGroups,
            equipment,
            bodyParts,
            movementPatterns,
            types,
            tags,
          }));
        }
      } catch (error) {
        if ((error as any)?.name !== 'AbortError') {
          console.error('Error fetching stats:', error);
        }
      }
    };

    loadStats();
    return () => controller.abort();
  }, [exercises]);

  // Deep-link support: /exercises?exerciseId=...&openMedia=1
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const exerciseId = url.searchParams.get('exerciseId');
    const openMedia = url.searchParams.get('openMedia') === '1';
    if (!exerciseId) return;
    // Ensure All tab
    if (activeTab !== 'all') setActiveTab('all');
    const ex = (exercises as any[]).find(e => e.id === exerciseId);
    if (ex) {
      setSelectedExercise(ex as any);
      setHighlightedId(exerciseId);
      setHighlightPulse(true);
      setTimeout(() => setHighlightPulse(false), 4000);
      if (openMedia) {
        setTargetRef({ type: 'global', id: exerciseId });
        setShowMediaModal(true);
      }
    } else if (filters.curatedOnly) {
      // If not found under curated, fetch full list by disabling curated filter
      setFilters(prev => ({ ...prev, curatedOnly: false }));
    }
  }, [exercises, activeTab, filters.curatedOnly]);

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
  }, [exercises, myExercises, filters, activeTab]);

  // Standalone fetchExercises for the Refresh button (no AbortController needed for user-triggered actions)
  const fetchExercises = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filters.curatedOnly) params.set('curated', 'true');
      const sep = params.toString() ? '&' : '?';
      const response = await fetch(
        `/api/workout/exercises${params.toString() ? `?${params.toString()}` : ''}${sep}include=cover,mediaCount`
      );
      if (response.ok) {
        const data = await response.json();
        setExercises(data);
      }
    } catch (error) {
      console.error('Error fetching exercises:', error);
    } finally {
      setLoading(false);
    }
  }, [filters.curatedOnly]);

  const filterExercises = () => {
    const source = activeTab === 'mine' ? (myExercises as any[]) : (exercises as any[]);
    let filtered = source;

    if (filters.search) {
      filtered = filtered.filter(exercise =>
        exercise.name.toLowerCase().includes(filters.search.toLowerCase()) ||
        exercise.category.toLowerCase().includes(filters.search.toLowerCase()) ||
        exercise.muscleGroups.some(mg => mg.toLowerCase().includes(filters.search.toLowerCase())) ||
        exercise.equipment.some(eq => eq.toLowerCase().includes(filters.search.toLowerCase()))
      );
    }

    if (filters.category && filters.category !== 'all') {
      filtered = filtered.filter(exercise => exercise.category === filters.category);
    }

    if (filters.muscleGroup && filters.muscleGroup !== 'all') {
      filtered = filtered.filter(exercise => 
        exercise.muscleGroups.includes(filters.muscleGroup)
      );
    }

    if (filters.equipment && filters.equipment !== 'all') {
      filtered = filtered.filter(exercise => 
        exercise.equipment.includes(filters.equipment)
      );
    }

    if (filters.difficulty && filters.difficulty !== 'all') {
      filtered = filtered.filter(exercise => exercise.difficulty === filters.difficulty);
    }
    if (filters.bodyPart && filters.bodyPart !== 'all') {
      filtered = (filtered as any[]).filter(exercise => (exercise.bodyPart || '').toLowerCase() === filters.bodyPart.toLowerCase());
    }
    if (filters.movementPattern && filters.movementPattern !== 'all') {
      filtered = (filtered as any[]).filter(exercise => (exercise.movementPattern || '').toLowerCase() === filters.movementPattern.toLowerCase());
    }
    if (filters.type && filters.type !== 'all') {
      filtered = (filtered as any[]).filter(exercise => (exercise.type || '').toLowerCase() === filters.type.toLowerCase());
    }
    if (filters.tag && filters.tag !== 'all') {
      filtered = (filtered as any[]).filter(exercise => Array.isArray(exercise.tags) && exercise.tags.includes(filters.tag));
    }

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
          <CardTitle className="flex items-center">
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

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Category</label>
              <Select
                value={filters.category}
                onValueChange={(value) => setFilters(prev => ({ ...prev, category: value }))}
              >
                <SelectTrigger>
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
                <SelectTrigger>
                  <SelectValue placeholder="All muscle groups" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All muscle groups</SelectItem>
                  {stats.muscleGroups.map(muscleGroup => (
                    <SelectItem key={muscleGroup} value={muscleGroup}>
                      {muscleGroup}
                    </SelectItem>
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
                <SelectTrigger>
                  <SelectValue placeholder="All equipment" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All equipment</SelectItem>
                  {stats.equipment.map(equipment => (
                    <SelectItem key={equipment} value={equipment}>
                      {equipment}
                    </SelectItem>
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
                <SelectTrigger>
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
                <SelectTrigger>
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
                <SelectTrigger>
                  <SelectValue placeholder="All movement patterns" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All movement patterns</SelectItem>
                  {stats.movementPatterns.map((mp: string) => (
                    <SelectItem key={mp} value={mp}>{mp}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 block">Type</label>
              <Select value={filters.type} onValueChange={(value) => setFilters(prev => ({ ...prev, type: value }))}>
                <SelectTrigger>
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
                <SelectTrigger>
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
                <SelectTrigger>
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

          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mt-4">
            <div className="text-xs sm:text-sm text-gray-600">
              Showing {filteredExercises.length} of {exercises.length} exercises
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <input id="curatedOnly" type="checkbox" className="h-4 w-4" checked={filters.curatedOnly} onChange={(e)=>setFilters(prev=>({ ...prev, curatedOnly: e.target.checked }))} />
                <label htmlFor="curatedOnly" className="text-sm">Curated only</label>
              </div>
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
              <Button variant="outline" size="sm" onClick={fetchExercises}>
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
          <CardTitle>Browse Exercises</CardTitle>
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
                      className={`overflow-hidden group h-full ${highlightedId===exercise.id ? `ring-2 ring-indigo-500${highlightPulse ? ' animate-pulse' : ''}` : ''}`}
                    >
                      <div className="relative aspect-video bg-gray-50">
                        {coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={coverUrl} alt={exercise.name} className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">No image</div>
                        )}
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          {mediaCount !== undefined && mediaCount > 0 && (
                            <span className="rounded bg-green-600 text-white text-xs px-2 py-0.5 flex items-center gap-1">
                              <Play className="h-3 w-3" />
                              {mediaCount} {mediaCount === 1 ? 'video' : 'videos'}
                            </span>
                          )}
                          {mediaCount === 0 && (
                            <span className="rounded bg-gray-500/70 text-white text-xs px-2 py-0.5">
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

                    <div className="flex items-center space-x-1 sm:space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => goToPage(currentPage - 1)}
                        disabled={currentPage === 1}
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>

                    <div className="flex items-center space-x-1">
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
      <AnimatePresence>
      {selectedExercise && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <motion.div
            variants={!prefersReducedMotion ? scaleVariants : undefined}
            initial={!prefersReducedMotion ? "hidden" : undefined}
            animate={!prefersReducedMotion ? "visible" : undefined}
            exit={!prefersReducedMotion ? "exit" : undefined}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="max-w-2xl w-full"
          >
          <Card className="max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{selectedExercise.name}</CardTitle>
                <Button
                  variant="outline"
                  onClick={() => setSelectedExercise(null)}
                >
                  Close
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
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

              <div className="flex space-x-2">
                {selectedExercise.videoUrl && (
                  <Button asChild>
                    <a href={selectedExercise.videoUrl} target="_blank" rel="noopener noreferrer">
                      <Play className="h-4 w-4 mr-2" />
                      Watch Video
                    </a>
                  </Button>
                )}
                {selectedExercise.imageUrl && (
                  <Button variant="outline" asChild>
                    <a href={selectedExercise.imageUrl} target="_blank" rel="noopener noreferrer">
                      <ImageIcon className="h-4 w-4 mr-2" />
                      View Image
                    </a>
                  </Button>
                )}
                <Button variant="outline" onClick={() => { setTargetRef({ type: activeTab==='mine' ? 'user' : 'global', id: (selectedExercise as any).id }); setShowMediaModal(true) }}>Add Media</Button>
              </div>
            </CardContent>
          </Card>
          </motion.div>
        </div>
      )}
      </AnimatePresence>

      {/* Add Media Modal */}
      {showMediaModal && targetRef && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <Card className="max-w-md w-full">
            <CardHeader>
              <CardTitle>Add Media</CardTitle>
              <CardDescription>Link Instagram/TikTok/YouTube URLs to this exercise.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-sm block mb-1">Provider</label>
                <Select value={mediaForm.provider} onValueChange={(v) => setMediaForm(prev => ({ ...prev, provider: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select provider" /></SelectTrigger>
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
                <Input aria-label="https://" placeholder="https://..." value={mediaForm.url} onChange={(e) => setMediaForm(prev => ({ ...prev, url: e.target.value }))} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowMediaModal(false)}>Cancel</Button>
                <Button onClick={async () => {
                  const endpoint = targetRef.type === 'global' ? `/api/workout/exercises/${targetRef.id}/media` : `/api/workout/my_exercises/${targetRef.id}/media`
                  if (!(await save(endpoint, 'POST', mediaForm))) return
                  notify('Thank you. Your media was sent.')
                  setShowMediaModal(false)
                }}>Save</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Link to Global Exercise Modal */}
      {linkModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <Card className="max-w-xl w-full">
            <CardHeader>
              <CardTitle>Link "{linkModal.name}" to a global exercise</CardTitle>
              <CardDescription>Select the closest match from the global database.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input aria-label="Search global exercises" className="pl-10" placeholder="Search global exercises..." value={linkSearch} onChange={async (e)=>{
                  const v = e.target.value; setLinkSearch(v);
                  if (v.trim().length >= 2) {
                    const r = await fetch(`/api/workout/exercises?search=${encodeURIComponent(v)}&limit=10`);
                    const data = r.ok ? await r.json() : [];
                    setLinkResults(Array.isArray(data) ? data : []);
                  } else {
                    setLinkResults([]);
                  }
                }} />
              </div>
              <div className="max-h-64 overflow-auto border rounded">
                {linkResults.length === 0 ? (
                  <div className="p-3 text-sm text-gray-500">No results. Try another search.</div>
                ) : linkResults.map((ex: any) => (
                  <div key={ex.id} className="p-3 hover:bg-gray-50 cursor-pointer border-b last:border-0" onClick={async ()=>{
                    if (!(await save(`/api/workout/my_exercises/${linkModal.userExerciseId}`, 'PUT', { baseExerciseId: ex.id }))) return;
                    const res = await fetch('/api/workout/my_exercises'); if (res.ok) setMyExercises(await res.json());
                    setLinkModal(null);
                  }}>
                    <div className="font-medium">{ex.name}</div>
                    <div className="text-xs text-gray-500">{ex.category} • {(ex.muscleGroups||[]).slice(0,2).join(', ')}</div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={()=>setLinkModal(null)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Create Exercise Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <Card className="max-w-2xl w-full">
            <CardHeader>
              <CardTitle>Create Exercise</CardTitle>
              <CardDescription>Add a custom exercise to My Exercise Library.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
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
                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                    <SelectTrigger><SelectValue /></SelectTrigger>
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
                <Button onClick={async ()=>{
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
                  const res = await fetch('/api/workout/my_exercises', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
                  if (res.ok) {
                    const list = await fetch('/api/workout/my_exercises');
                    if (list.ok) setMyExercises(await list.json());
                    setShowCreateModal(false);
                    setCreateForm({ name:'', category:'', muscleGroups:'', equipment:'', difficulty:'BEGINNER', instructions:'', safetyNotes:'', visibility:'private' });
                  }
                }}>Create</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
