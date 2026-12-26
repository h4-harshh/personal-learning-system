import type { LucideIcon } from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { Badge, Card, CardContent, EmptyState } from '../components/ui';

export interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  icon: LucideIcon;
  endpointHint: string;
}

export function ModulePlaceholderPage({
  title,
  description,
  icon: Icon,
  endpointHint,
}: ModulePlaceholderPageProps) {
  return (
    <PageContainer
      title={title}
      description={description}
      actions={<Badge variant="outline">Shell Ready</Badge>}
    >
      <Card>
        <CardContent className="pt-6">
          <EmptyState
            icon={<Icon className="h-5 w-5" aria-hidden="true" />}
            title={`${title} view coming next`}
            description={`Route shell and layout are ready. Data integration will use ${endpointHint}.`}
          />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
