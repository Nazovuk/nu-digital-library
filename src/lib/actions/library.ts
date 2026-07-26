'use server';

import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { z } from 'zod';
import type { Database } from '@/types/database';

type BookStatus = Database['public']['Enums']['book_status'];

const addBookSchema = z.object({
  title: z.string().trim().min(1, 'Book title is required'),
  authorName: z.string().trim().min(1, 'Author name is required'),
  status: z.enum(['read', 'reading', 'want_to_read']).default('want_to_read'),
  publicationYear: z.coerce.number().int().min(1000).max(2100).nullable().optional(),
  coverStoragePath: z.string().nullable().optional(),
});

export type AddBookResult = {
  success: boolean;
  entryId?: string;
  error?: string;
};

export async function addBookToLibrary(formData: FormData): Promise<AddBookResult> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  let coverUrl: string | null = null;
  const coverFile = formData.get('cover') as File | null;
  if (coverFile && coverFile.size > 0) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(coverFile.type)) {
      return { success: false, error: 'Cover must be JPEG, PNG, or WebP.' };
    }
    if (coverFile.size > 5 * 1024 * 1024) {
      return { success: false, error: 'Cover must be under 5 MB.' };
    }

    const ext = coverFile.type === 'image/jpeg' ? 'jpg' : coverFile.type === 'image/png' ? 'png' : 'webp';
    const safeFilename = `${user.id}/${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('book-covers')
      .upload(safeFilename, coverFile, {
        contentType: coverFile.type,
        upsert: false,
      });

    if (uploadError) {
      return { success: false, error: 'Cover upload failed. Please try again.' };
    }

    coverUrl = safeFilename;
  }

  const parsed = addBookSchema.safeParse({
    title: formData.get('title'),
    authorName: formData.get('authorName'),
    status: formData.get('status') || 'want_to_read',
    publicationYear: formData.get('publicationYear') || null,
    coverStoragePath: coverUrl,
  });

  if (!parsed.success) {
    if (coverUrl) {
      await supabase.storage.from('book-covers').remove([coverUrl]);
    }
    const firstError = parsed.error.issues[0]?.message || 'Invalid input';
    return { success: false, error: firstError };
  }

  const { title, authorName, status, publicationYear, coverStoragePath } = parsed.data;

  let dbCoverUrl: string | null = null;
  if (coverStoragePath) {
    const { data: publicUrlData } = supabase.storage
      .from('book-covers')
      .getPublicUrl(coverStoragePath);
    dbCoverUrl = publicUrlData.publicUrl;
  }

  const { data: entryId, error: rpcError } = await supabase.rpc('add_manual_book_to_library', {
    p_title: title,
    p_author_name: authorName,
    p_status: status as BookStatus,
    p_publication_year: publicationYear ?? undefined,
    p_cover_url: dbCoverUrl ?? undefined,
  });

  if (rpcError) {
    if (coverUrl) {
      await supabase.storage.from('book-covers').remove([coverUrl]);
    }
    return { success: false, error: rpcError.message || 'Failed to add book.' };
  }

  revalidatePath('/library');
  return { success: true, entryId: entryId as string };
}

const updateStatusSchema = z.object({
  entryId: z.string().uuid(),
  status: z.enum(['read', 'reading', 'want_to_read']),
});

export async function updateEntryStatus(entryId: string, newStatus: BookStatus): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = updateStatusSchema.safeParse({ entryId, status: newStatus });
  if (!parsed.success) return { success: false, error: 'Invalid input' };

  const { error } = await supabase
    .from('user_library_entries')
    .update({ status: parsed.data.status })
    .eq('id', parsed.data.entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  revalidatePath(`/library/${entryId}`);
  return { success: true };
}

const updateReadDateSchema = z.object({
  entryId: z.string().uuid(),
  readAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
});

export async function updateEntryReadDate(entryId: string, readAt: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  const parsed = updateReadDateSchema.safeParse({ entryId, readAt });
  if (!parsed.success) return { success: false, error: 'Invalid date format' };

  const { error } = await supabase
    .from('user_library_entries')
    .update({ read_at: parsed.data.readAt })
    .eq('id', parsed.data.entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  revalidatePath(`/library/${entryId}`);
  return { success: true };
}

export async function removeLibraryEntry(entryId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { success: false, error: 'Authentication required' };

  if (!z.string().uuid().safeParse(entryId).success) {
    return { success: false, error: 'Invalid entry ID' };
  }

  const { error } = await supabase
    .from('user_library_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', user.id);

  if (error) return { success: false, error: error.message };

  revalidatePath('/library');
  return { success: true };
}
