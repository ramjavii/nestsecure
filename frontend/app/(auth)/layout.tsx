'use client';

import type React from 'react';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/auth-store';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { accessToken, user, hasHydrated } = useAuthStore();
  const isLoggedIn = Boolean(accessToken && user);

  useEffect(() => {
    // Esperar a leer la sesión persistida antes de decidir
    if (hasHydrated && isLoggedIn) {
      router.replace('/');
    }
  }, [hasHydrated, isLoggedIn, router]);

  if (!hasHydrated || isLoggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse flex items-center gap-2 text-primary">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span className="text-muted-foreground">Cargando...</span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
