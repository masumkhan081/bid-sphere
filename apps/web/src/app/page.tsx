import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { getServerSession } from '@/lib/auth/session.server';

export default async function HomePage() {
  const session = await getServerSession();
  const role = session?.user.role;

  const secondaryHref =
    role === 'SELLER' ? '/seller' : role === 'ADMIN' ? '/admin' : '/auth/register?role=SELLER';
  const secondaryLabel =
    role === 'SELLER'
      ? 'Seller dashboard'
      : role === 'ADMIN'
        ? 'Admin console'
        : 'Become a seller';

  return (
    <main className="container py-16 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="mb-3 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Bid Sphere
        </p>
        <h1 className="text-balance text-4xl font-semibold tracking-tight md:text-6xl">
          Bid live, win fast.
        </h1>
        <p className="mt-6 text-pretty text-base text-muted-foreground md:text-lg">
          Discover curated items and compete in live, real-time auctions.
        </p>
        <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Button asChild size="lg">
            <Link href="/auctions">Browse auctions</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={secondaryHref}>{secondaryLabel}</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
