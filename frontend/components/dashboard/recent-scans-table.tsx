'use client';

import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { ExternalLink } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { StatusBadge } from '@/components/shared/status-badge';
import { ProgressBar } from '@/components/shared/progress-bar';
import { TableSkeleton } from '@/components/shared/loading-skeleton';
import { EmptyState } from '@/components/shared/empty-state';
import type { Scan } from '@/types';
import { Radar } from 'lucide-react';

interface RecentScansTableProps {
  scans?: Scan[];
  isLoading?: boolean;
}

const scanTypeLabels: Record<string, string> = {
  discovery: 'Descubrimiento',
  port_scan: 'Escaneo de Puertos',
  service_scan: 'Detección de Servicios',
  vulnerability: 'Vulnerabilidades',
  full: 'Completo',
  nuclei: 'Nuclei',
  zap: 'OWASP ZAP',
  openvas: 'OpenVAS',
};

export function RecentScansTable({ scans, isLoading }: RecentScansTableProps) {
  const data: Scan[] = scans ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle>Últimos Escaneos</CardTitle>
          <CardDescription>Actividad reciente de escaneos</CardDescription>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/scans">
            Ver todos
            <ExternalLink className="ml-2 h-4 w-4" />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <TableSkeleton rows={4} columns={5} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={Radar}
            title="No hay escaneos"
            description="No se han realizado escaneos recientemente."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Progreso</TableHead>
                <TableHead className="text-right">Fecha</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((scan) => (
                <TableRow key={scan.id}>
                  <TableCell>
                    <Link
                      href={`/scans/${scan.id}`}
                      className="font-medium hover:text-primary transition-colors"
                    >
                      {scan.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {scanTypeLabels[scan.scan_type] || scan.scan_type}
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={scan.status} size="sm" />
                  </TableCell>
                  <TableCell className="w-32">
                    <ProgressBar
                      value={scan.progress}
                      size="sm"
                      animated={scan.status === 'running'}
                      variant={
                        scan.status === 'completed'
                          ? 'success'
                          : scan.status === 'failed'
                          ? 'danger'
                          : 'default'
                      }
                    />
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">
                    {formatDistanceToNow(new Date(scan.created_at), {
                      addSuffix: true,
                      locale: es,
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
