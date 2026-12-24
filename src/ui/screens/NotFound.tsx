import { ButtonLink, PageTitle } from '../components';
import { useApp } from '../context';
import { href } from '../router';

export function NotFound() {
  const { t } = useApp();
  return (
    <div class="narrow">
      <PageTitle title={t.common.notFound}>{t.common.notFound}</PageTitle>
      <ButtonLink href={href.dues} variant="primary">
        {t.common.goHome}
      </ButtonLink>
    </div>
  );
}
