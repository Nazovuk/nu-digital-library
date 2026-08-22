import { createServerClient } from '@/lib/supabase/server';
import { loadOwnerLibraryExport } from '@/lib/queries/library-export';
import { libraryExportFilename, serializeLibraryExportCsv } from '@/lib/export/library-export';

export const dynamic = 'force-dynamic';

const PRIVATE_DOWNLOAD_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
};

function errorResponse(status: number) {
  return Response.json(
    { error: status === 401 ? 'authentication_required' : 'export_failed' },
    { status, headers: PRIVATE_DOWNLOAD_HEADERS }
  );
}

export async function GET(request: Request) {
  const format = new URL(request.url).searchParams.get('format');
  if (format !== 'json' && format !== 'csv') return errorResponse(400);

  const supabase = await createServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return errorResponse(401);

  try {
    const exportedAt = new Date().toISOString();
    const document = await loadOwnerLibraryExport(user.id, exportedAt, supabase);
    const filename = libraryExportFilename(format, exportedAt);
    const body = format === 'json'
      ? `${JSON.stringify(document, null, 2)}\n`
      : serializeLibraryExportCsv(document);

    return new Response(body, {
      status: 200,
      headers: {
        ...PRIVATE_DOWNLOAD_HEADERS,
        'Content-Type': format === 'json' ? 'application/json; charset=utf-8' : 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return errorResponse(500);
  }
}
