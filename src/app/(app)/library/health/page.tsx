import { redirect } from 'next/navigation';
import { AppPageContainer } from '@/components/layout/app-page-container';
import { LibraryHealthDashboard } from '@/components/library/library-health-dashboard';
import { getLibraryHealth } from '@/lib/queries/library-health';
import { createServerClient } from '@/lib/supabase/server';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';

export default async function LibraryHealthPage() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/sign-in');

  const locale = await getAppLocale();
  const dict = getDictionary(locale);
  const result = await getLibraryHealth(user.id);

  return <AppPageContainer testId="library-health-page"><LibraryHealthDashboard result={result} dict={dict} /></AppPageContainer>;
}
