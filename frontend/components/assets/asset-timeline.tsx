'use client';

import Link from 'next/link';
import { format, formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Radar,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { SeverityBadge } from '@/components/shared/severity-badge';
import { cn } from '@/lib/utils';
import type { Asset, Scan, Vulnerability } from '@/types';

export interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  description?: string;
  href?: string;
  icon: LucideIcon;
  tone: 'default' | 'success' | 'danger' | 'warning';
  severity?: Vulnerability['severity'];
}

const RESOLVED = new Set(['fixed', 'false_positive', 'accepted_risk']);

/** Construye la cronología del asset a partir de sus scans y vulnerabilidades. */
export function buildAssetTimeline(
  asset: Pick<Asset, 'id' | 'created_at'>,
  scans: Scan[] = [],
  vulnerabilities: Vulnerability[] = []
): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: `asset-${asset.id}`,
      date: asset.created_at,
      title: 'Asset registrado',
      icon: Plus,
      tone: 'default',
    },
  ];

  for (const scan of scans) {
    if (scan.status === 'completed' && scan.completed_at) {
      events.push({
        id: `scan-done-${scan.id}`,
        date: scan.completed_at,
        title: `Escaneo completado: ${scan.name}`,
        description: `${scan.total_vulnerabilities ?? 0} vulnerabilidades encontradas`,
        href: `/scans/${scan.id}`,
        icon: Radar,
        tone: 'success',
      });
    } else if (scan.status === 'failed') {
      events.push({
        id: `scan-failed-${scan.id}`,
        date: scan.completed_at || scan.started_at || scan.created_at,
        title: `Escaneo fallido: ${scan.name}`,
        href: `/scans/${scan.id}`,
        icon: XCircle,
        tone: 'danger',
      });
    } else {
      events.push({
        id: `scan-start-${scan.id}`,
        date: scan.started_at || scan.created_at,
        title: `Escaneo ${scan.status === 'running' ? 'en curso' : 'programado'}: ${scan.name}`,
        href: `/scans/${scan.id}`,
        icon: Radar,
        tone: 'default',
      });
    }
  }

  for (const vuln of vulnerabilities) {
    events.push({
      id: `vuln-${vuln.id}`,
      date: vuln.first_detected_at || vuln.created_at,
      title: `Vulnerabilidad detectada: ${vuln.name}`,
      description: vuln.cve_id ?? undefined,
      href: `/vulnerabilities/${vuln.id}`,
      icon: AlertTriangle,
      tone: 'warning',
      severity: vuln.severity,
    });
    if (RESOLVED.has(vuln.status) && vuln.resolved_at) {
      events.push({
        id: `vuln-resolved-${vuln.id}`,
        date: vuln.resolved_at,
        title: `Vulnerabilidad resuelta: ${vuln.name}`,
        href: `/vulnerabilities/${vuln.id}`,
        icon: CheckCircle2,
        tone: 'success',
      });
    }
  }

  return events
    .filter((e) => e.date && !Number.isNaN(new Date(e.date).getTime()))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

const toneClasses: Record<TimelineEvent['tone'], string> = {
  default: 'bg-muted text-muted-foreground',
  success: 'bg-green-500/15 text-green-600',
  danger: 'bg-red-500/15 text-red-600',
  warning: 'bg-orange-500/15 text-orange-600',
};

interface AssetTimelineProps {
  asset: Pick<Asset, 'id' | 'created_at'>;
  scans?: Scan[];
  vulnerabilities?: Vulnerability[];
}

export function AssetTimeline({ asset, scans, vulnerabilities }: AssetTimelineProps) {
  const events = buildAssetTimeline(asset, scans, vulnerabilities);

  if (events.length <= 1 && !scans?.length) {
    return (
      <EmptyState
        icon={Activity}
        title="Sin eventos"
        description="Todavía no hay escaneos ni hallazgos para este asset."
      />
    );
  }

  return (
    <ol className="relative space-y-6 border-l border-border pl-6" data-testid="asset-timeline">
      {events.map((event) => {
        const Icon = event.icon;
        const content = (
          <>
            <p className="font-medium leading-tight">{event.title}</p>
            {event.description && (
              <p className="text-sm text-muted-foreground">{event.description}</p>
            )}
          </>
        );
        return (
          <li key={event.id} className="relative">
            <span
              className={cn(
                'absolute -left-[37px] flex h-6 w-6 items-center justify-center rounded-full ring-4 ring-background',
                toneClasses[event.tone]
              )}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1">
                {event.href ? (
                  <Link href={event.href} className="hover:text-primary transition-colors">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </div>
              <div className="flex items-center gap-2">
                {event.severity && <SeverityBadge severity={event.severity} size="sm" />}
                <time
                  dateTime={event.date}
                  title={format(new Date(event.date), 'PPpp', { locale: es })}
                  className="text-xs text-muted-foreground whitespace-nowrap"
                >
                  {formatDistanceToNow(new Date(event.date), { addSuffix: true, locale: es })}
                </time>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
