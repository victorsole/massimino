'use client';

import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import Header from './Header';
import Footer from './Footer';
import DynamicBackground from './dynamic_background';
import { CookieConsent } from '@/components/ui/cookie_consent';
import { MenuButton } from './menu_button';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';

interface LayoutProps {
  children: React.ReactNode;
}

// Routes that always use the public layout (no dashboard shell)
const publicRoutes = [
  '/',
  '/login',
  '/signup',
  '/privacy',
  '/terms',
  '/safety',
  '/cookies',
  '/contact',
  '/account',
  '/forgot-password',
  '/reset-password',
  '/legal',
  '/unauthorized',
  '/accept-invitation',
  '/team_invite',
  '/bio',
  '/trainer',
  '/oauth',
];

function isPublicRoute(pathname: string): boolean {
  // Exact match for landing page
  if (pathname === '/') return true;
  // A coach planning a session is at work in the app; /trainer/[id] is a public profile
  if (pathname.startsWith('/trainer/athlete/')) return false;
  // Prefix match for other public routes
  return publicRoutes.some(route => route !== '/' && pathname.startsWith(route));
}

export default function Layout({ children }: LayoutProps) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Dashboard routes use their own layout.tsx shell already
  if (pathname?.startsWith('/dashboard')) {
    return <>{children}</>;
  }

  // Logged-in users on app pages get the dashboard shell
  const shell = Boolean(session?.user && pathname && !isPublicRoute(pathname));

  // One tree for both layouts. The page ({children}) always sits at the same place
  // (root div > content div > main), so when the session arrives and the public layout
  // turns into the app shell, React keeps the page mounted. With two separate trees the
  // page was unmounted and mounted again, which fired every data request a second time.
  return (
    <div className={shell ? 'min-h-screen bg-brand-secondary flex font-sans' : 'min-h-screen flex flex-col relative'}>
      {shell ? (
        <>
          {/* Mobile overlay */}
          {sidebarOpen && (
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 md:hidden transition-opacity"
              onClick={() => setSidebarOpen(false)}
            />
          )}
          <DashboardSidebar
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            userRole={session?.user?.role as string | undefined}
            userName={session?.user?.name || ''}
            userImage={session?.user?.image || ''}
          />
        </>
      ) : (
        <DynamicBackground />
      )}

      {/* Content column */}
      <div
        className={
          shell
            ? 'flex-1 min-w-0 lg:ml-[200px] md:ml-[70px] ml-0 min-h-screen flex flex-col transition-[margin] duration-300 overflow-x-clip'
            : 'relative z-10 flex flex-col min-h-screen'
        }
      >
        {shell ? (
          <DashboardHeader
            onMenuToggle={() => setSidebarOpen(!sidebarOpen)}
            userName={session?.user?.name || ''}
            userImage={session?.user?.image || ''}
            userId={session?.user?.id}
          />
        ) : (
          <Header user={session?.user || undefined} sessionLoading={status === 'loading' && !!pathname && !isPublicRoute(pathname)} />
        )}
        <main className={shell ? 'flex-1 p-4 pb-24 sm:p-5 sm:pb-24 md:p-6 lg:p-8' : 'flex-1'}>
          {children}
        </main>
        {shell ? null : <Footer />}
      </div>

      {shell && <MenuButton open={sidebarOpen} onToggle={() => setSidebarOpen(!sidebarOpen)} />}

      <CookieConsent />
    </div>
  );
}
