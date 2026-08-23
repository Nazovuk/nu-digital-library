import { redirect } from 'next/navigation';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { LibraryInsightsDashboard } from '@/components/library/library-insights-dashboard';
import { getLibraryInsights } from '@/lib/queries/library-insights';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';

export default async function LibraryInsightsPage() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in');

  const locale = await getAppLocale();
  const dict = getDictionary(locale);
  const insights = await getLibraryInsights(user.id);

  return (
    <AppPageContainer testId="library-insights-page">
      <LibraryInsightsDashboard insights={insights} dict={dict} locale={locale} />
    </AppPageContainer>
  );
}
