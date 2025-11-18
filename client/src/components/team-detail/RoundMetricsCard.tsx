import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TeamRoundMetrics } from '@shared/schema';
import { DollarSign } from 'lucide-react';

interface RoundMetricsCardProps {
  metrics: TeamRoundMetrics | null | undefined;
  isLoading: boolean;
}

interface MetricBoxProps {
  title: string;
  value: number;
  icon?: React.ReactNode;
  color?: string;
  'data-testid'?: string;
}

const MetricBox: React.FC<MetricBoxProps> = ({ title, value, icon, color = "bg-blue-500", 'data-testid': testId }) => {
  // Format value as percentage
  const formattedValue = `${Math.round(value * 100)}%`;
  
  return (
    <Card className="bg-gray-800 border-gray-700" data-testid={testId}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-sm text-gray-400">{title}</p>
            <p className="text-2xl font-bold mt-1" data-testid={testId ? `${testId}-value` : undefined}>{formattedValue}</p>
          </div>
          <div className={`w-10 h-10 rounded-full ${color} flex items-center justify-center`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const RoundMetricsCard: React.FC<RoundMetricsCardProps> = ({ metrics, isLoading }) => {
  if (isLoading) {
    return (
      <Card className="w-full shadow-md">
        <CardHeader>
          <CardTitle>Round-Based Metrics</CardTitle>
          <CardDescription>Loading metrics...</CardDescription>
        </CardHeader>
        <CardContent className="h-[300px] flex items-center justify-center">
          <div className="animate-pulse h-48 w-full bg-slate-200 rounded"></div>
        </CardContent>
      </Card>
    );
  }

  if (!metrics) {
    return (
      <Card className="w-full shadow-md">
        <CardHeader>
          <CardTitle>Economy Metrics</CardTitle>
          <CardDescription>No round data available</CardDescription>
        </CardHeader>
        <CardContent className="h-[200px] flex items-center justify-center">
          <p className="text-muted-foreground">Round data has not been processed for this team</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full shadow-md">
      <CardHeader>
        <CardDescription>Economy performance metrics</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <MetricBox 
            title="Full Buy Win Rate" 
            value={metrics.fullBuyWinRate} 
            icon={<DollarSign className="text-white w-5 h-5" />}
            color="bg-blue-500"
            data-testid="metric-full-buy-win-rate"
          />
          <MetricBox 
            title="Force Buy Win Rate" 
            value={metrics.forceRoundWinRate} 
            icon={<DollarSign className="text-white w-5 h-5" />}
            color="bg-purple-500"
            data-testid="metric-force-buy-win-rate"
          />
          <MetricBox 
            title="Eco Win Rate" 
            value={metrics.ecoRoundWinRate} 
            icon={<DollarSign className="text-white w-5 h-5" />}
            color="bg-green-500"
            data-testid="metric-eco-win-rate"
          />
        </div>
      </CardContent>
    </Card>
  );
};

export default RoundMetricsCard;