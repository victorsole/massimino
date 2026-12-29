// src/components/layout/Footer.tsx
"use client";
import { notify } from '@/lib/notify';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronUp, ChevronDown } from 'lucide-react';
import { ThemeChoice } from '@/components/ui/theme_choice';
import { openCookieSettings } from '@/components/ui/cookie_consent';
import { SOCIAL_PAGES } from '@/lib/social_pages';

export default function Footer() {
  const pathname = usePathname();
  const isLandingPage = pathname === '/';
  const [isExpanded, setIsExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [type, setType] = useState<'BUG' | 'FEATURE' | 'GENERAL' | 'NPS'>('GENERAL');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [nps, setNps] = useState<string>('');
  const [success, setSuccess] = useState<string | null>(null);

  async function submitFeedback() {
    try {
      setSubmitting(true);
      const payload: any = {
        type,
        title: title || undefined,
        message: message || undefined,
        email: email || undefined,
        url: typeof window !== 'undefined' ? window.location.href : undefined,
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
        platform: 'WEB',
      };
      if (type === 'NPS') {
        const score = Number(nps);
        if (Number.isFinite(score)) payload.nps_score = score;
      }
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to submit');
      setSuccess('Thanks for your feedback!');
      setTitle('');
      setMessage('');
      setEmail('');
      setNps('');
      setType('GENERAL');
    } catch (e: any) {
      notify(e?.message || 'Failed to submit feedback');
    } finally {
      setSubmitting(false);
    }
  }
  // Determine if content should be shown
  const showContent = isLandingPage || isExpanded;

  return (
    <footer className="bg-brand-secondary-dark border-t border-brand-primary-dark">
      {/* Collapsible toggle bar - only show on non-landing pages */}
      {!isLandingPage && (
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="w-full py-2 px-4 flex items-center justify-center gap-2 text-gray-500 hover:text-brand-primary transition-colors text-sm"
        >
          {isExpanded ? (
            <>
              <ChevronDown className="h-4 w-4" />
              <span>Hide footer</span>
            </>
          ) : (
            <>
              <ChevronUp className="h-4 w-4" />
              <span>Show footer</span>
            </>
          )}
        </button>
      )}

      {/* Footer content - always visible on landing page, toggleable elsewhere */}
      <div className={`overflow-hidden transition-all duration-300 ease-in-out ${showContent ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {/* Brand */}
            <div className="col-span-1 md:col-span-2">
              <h3 className="text-lg font-semibold text-brand-primary mb-4">Massimino</h3>
              <p className="text-gray-600 mb-4">
                The safety-first fitness community platform for trainers and enthusiasts.
                Safe workouts for everyone.
              </p>
              <p className="text-sm text-gray-500">
                Massimino is a product of Beresol BV. Copyright of Beresol BV
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-6" aria-label="Beresol on social media">
                {SOCIAL_PAGES.map(({ name, url }) => (
                  <li key={name}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center text-gray-600 hover:text-brand-primary transition-colors"
                    >
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Quick Links */}
            <div>
              <h4 className="text-sm font-semibold text-brand-primary uppercase tracking-wider mb-4">
                Quick Links
              </h4>
              <ul className="space-y-2">
                <li>
                  <Link href="/dashboard" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Dashboard
                  </Link>
                </li>
                <li>
                  <Link href="/workout-log" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Workout Log
                  </Link>
                </li>
                <li>
                  <Link href="/programs" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Programs
                  </Link>
                </li>
                <li>
                  <Link href="/exercises" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Exercises
                  </Link>
                </li>
                <li>
                  <Link href="/community" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Community
                  </Link>
                </li>
              </ul>
            </div>

            {/* Partnerships */}
            <div>
              <h4 className="text-sm font-semibold text-brand-primary uppercase tracking-wider mb-4">
                Partnerships
              </h4>
              <ul className="space-y-2">
                <li>
                  <Link href="/partnerships" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Gym Partnerships
                  </Link>
                </li>
                <li>
                  <Link href="/partnerships#advertising" className="text-gray-600 hover:text-brand-primary transition-colors">
                    Advertising
                  </Link>
                </li>
                <li>
                  <Link href="/partnerships#api" className="text-gray-600 hover:text-brand-primary transition-colors">
                    API Integration
                  </Link>
                </li>
                <li>
                  <button onClick={() => setOpen(true)} className="text-gray-600 hover:text-brand-primary transition-colors">
                    Give Us Your Feedback
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-gray-200">
            <div className="flex flex-col md:flex-row justify-between items-center">
              <p className="text-sm text-gray-500">
                © 2025–2026 Beresol BV. All rights reserved.
              </p>
              <div className="flex flex-wrap justify-center gap-2 sm:gap-4 md:gap-6 mt-4 md:mt-0">
                <Link href="/privacy" className="text-sm text-gray-500 hover:text-gray-700">
                  Privacy Policy
                </Link>
                <Link href="/terms" className="text-sm text-gray-500 hover:text-gray-700">
                  Terms of Service
                </Link>
                <Link href="/safety" className="text-sm text-gray-500 hover:text-gray-700">
                  Safety Guidelines
                </Link>
                <Link href="/cookies" className="text-sm text-gray-500 hover:text-gray-700">
                  Cookies
                </Link>
                <button
                  type="button"
                  onClick={openCookieSettings}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  Cookie Settings
                </button>
                <Link href="/legal/subprocessors" className="text-sm text-gray-500 hover:text-gray-700">
                  Subprocessors
                </Link>
              </div>
              <ThemeChoice className="mt-6" />
            </div>
          </div>
        </div>
      </div>
      {/* Feedback Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send Feedback</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-gray-600">Type</label>
              <Select value={type} onValueChange={(v: any) => setType(v)}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GENERAL">General</SelectItem>
                  <SelectItem value="BUG">Bug</SelectItem>
                  <SelectItem value="FEATURE">Feature Request</SelectItem>
                  <SelectItem value="NPS">NPS</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {type !== 'NPS' && (
              <div>
                <label className="text-sm text-gray-600">Title (optional)</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short summary" />
              </div>
            )}
            {type === 'NPS' ? (
              <div>
                <label className="text-sm text-gray-600">NPS Score (0-10)</label>
                <Input value={nps} onChange={(e) => setNps(e.target.value)} placeholder="e.g. 9" />
              </div>
            ) : (
              <div>
                <label className="text-sm text-gray-600">Message</label>
                <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Tell us more..." rows={4} />
              </div>
            )}
            <div>
              <label className="text-sm text-gray-600">Email (optional, for follow-up)</label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            {success && (
              <div className="text-sm text-emerald-600">{success}</div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
            <Button onClick={submitFeedback} disabled={submitting}>
              {submitting ? 'Sending...' : 'Send'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </footer>
  );
}
