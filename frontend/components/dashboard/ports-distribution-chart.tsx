'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartSkeleton } from '@/components/shared/loading-skeleton';
import type { PortDistribution } from '@/types';

interface PortsDistributionChartProps {
  data?: PortDistribution[];
  isLoading?: boolean;
}

export function PortsDistributionChart({ data, isLoading }: PortsDistributionChartProps) {
  if (isLoading) return <ChartSkeleton />;

  const chartData = (data ?? []).map((d) => ({
    label: `${d.port} · ${d.service_name}`,
    count: d.count,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Puertos abiertos más comunes</CardTitle>
        <CardDescription>Número de assets con cada puerto abierto</CardDescription>
      </CardHeader>
      <CardContent>
        {chartData.length === 0 ? (
          <div className="h-[300px] flex items-center justify-center text-center text-muted-foreground">
            <div>
              <p>Sin servicios detectados</p>
              <p className="text-sm mt-1">Ejecuta un escaneo de puertos para ver la distribución</p>
            </div>
          </div>
        ) : (
          <div className="h-[300px]" data-testid="ports-distribution-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 8, bottom: 0 }}
                barCategoryGap={6}
              >
                <CartesianGrid stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  domain={[0, 'dataMax']}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={130}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                  contentStyle={{
                    backgroundColor: 'var(--card)',
                    border: '1px solid var(--border)',
                    borderRadius: '8px',
                  }}
                  labelStyle={{ color: 'var(--foreground)' }}
                  itemStyle={{ color: 'var(--foreground)' }}
                  formatter={(value) => [value, 'Assets']}
                />
                <Bar dataKey="count" fill="var(--primary)" radius={[0, 4, 4, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
