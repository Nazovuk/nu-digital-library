import { AppPageContainer } from '@/components/layout/app-page-container';
import { PublicState } from '@/components/library/public-state';
import { getDictionary } from '@/lib/utils/i18n';
import { getAppLocale } from '@/lib/utils/locale-server';

export default async function PublicLibraryLoading() {
  const dict = getDictionary(await getAppLocale());
  return <AppPageContainer><PublicState variant="loading" title={dict.share.loadingPublicLibrary} testId="public-library-loading" /></AppPageContainer>;
}
