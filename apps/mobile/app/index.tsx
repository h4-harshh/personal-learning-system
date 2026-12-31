import { LoadingIndicator, ScreenContainer } from '../src/components/ui';

export default function IndexScreen() {
  return (
    <ScreenContainer>
      <LoadingIndicator label="Loading workspace..." />
    </ScreenContainer>
  );
}
