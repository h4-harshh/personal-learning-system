import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import { Button, EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <PageContainer title="Page Not Found" description="The requested route does not exist.">
      <EmptyState
        icon={<Compass className="h-5 w-5" aria-hidden="true" />}
        title="404 — Page not found"
        description="The page you are looking for may have been moved or does not exist."
        action={
          <Link to="/dashboard">
            <Button size="sm">Back to Dashboard</Button>
          </Link>
        }
      />
    </PageContainer>
  );
}
