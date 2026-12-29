import type { Metadata } from 'next';

// The page itself is a client component, so its title lives here
export const metadata: Metadata = {
  title: 'Fill the Gym',
  description: 'Add photos and videos to the exercises of the Massimino library.',
  alternates: { canonical: '/exercises/contribute' },
};

export default function ContributeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
