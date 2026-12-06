'use client';

import Link from 'next/link';
import { Server } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TableSkeleton } from '@/components/shared/loading-skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import type { Asset } from '@/types';

interface TopRiskyAssetsProps {
  assets?: Asset[];
  isLoading?: boolean;
}

function riskLabel(score: number): string {
  if (score >= 80) return 'Crítico';
  if (score >= 50) return 'Alto';
  if (score >= 20) return 'Medio';
  return 'Bajo';
}

export function TopRiskyAssets({ assets, isLoading }: TopRiskyAssetsProps) {
  const items = (assets ?? []).filter((a) => (a.risk_score ?? 0) > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Assets con mayor riesgo</CardTitle>
        <CardDescription>Puntuación de riesgo (0–100) según sus vulnerabilidades abiertas</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton rows={5} columns={2} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={Server}
            title="Sin assets en riesgo"
            description="Ningún asset tiene vulnerabilidades abiertas."
          />
        ) : (
          <ul className="space-y-4" data-testid="top-risky-assets">
            {items.map((asset) => {
              const score = Math.round(asset.risk_score ?? 0);
              const openVulns =
                (asset.vuln_critical_count ?? 0) +
                (asset.vuln_high_count ?? 0) +
                (asset.vuln_medium_count ?? 0) +
                (asset.vuln_low_count ?? 0);
              return (
                <li key={asset.id}>
                  <Link href={`/assets/${asset.id}`} className="group block space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-medium group-hover:text-primary transition-colors">
                          {asset.hostname || asset.ip_address}
                        </span>
                        {asset.hostname && (
                          <span className="ml-2 font-mono text-xs text-muted-foreground">{asset.ip_address}</span>
                        )}
                      </div>
                      <div className="shrink-0 text-sm">
                        <span className="font-semibold tabular-nums">{score}</span>
                        <span className="ml-1 text-muted-foreground">· {riskLabel(score)}</span>
                      </div>
                    </div>
                    <div
                      className="h-1.5 w-full rounded-full bg-muted"
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={score}
                      aria-label={`Riesgo de ${asset.hostname || asset.ip_address}`}
                    >
                      <div className="h-full rounded-full bg-primary" style={{ width: `${score}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {openVulns} vulnerabilidades abiertas
                      {(asset.vuln_critical_count ?? 0) > 0 && ` · ${asset.vuln_critical_count} críticas`}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
