'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServerClient } from '@/lib/supabase/server';
import type { PersonalBookNote, PersonalBookQuote } from '@/lib/queries/library';

const uuidSchema = z.string().uuid();
const ratingSchema = z.union([z.number().int().min(1).max(5), z.null()]);
const noteBodySchema = z.string().trim().min(1).max(10000);
const quoteTextSchema = z.string().trim().min(1).max(5000);
const quoteLocationSchema = z.string().trim().max(200).transform((value) => value || null);

export type PersonalBookActionError = 'authentication' | 'invalid_input' | 'not_found' | 'database';
export type PersonalBookActionResult<T = undefined> = {
  success: boolean;
  data?: T;
  error?: PersonalBookActionError;
};

async function getOwnedEntry(entryId: string) {
  const parsedEntryId = uuidSchema.safeParse(entryId);
  if (!parsedEntryId.success) return { error: 'invalid_input' as const };

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'authentication' as const };

  const { data: entry, error } = await supabase
    .from('user_library_entries')
    .select('id')
    .eq('id', parsedEntryId.data)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) return { error: 'database' as const };
  if (!entry) return { error: 'not_found' as const };

  return { supabase, user, entry };
}

function revalidateEntry(entryId: string) {
  revalidatePath(`/library/${entryId}`);
}

export async function setPersonalRatingAction(
  entryId: string,
  rating: number | null
): Promise<PersonalBookActionResult<{ rating: number | null }>> {
  const parsedRating = ratingSchema.safeParse(rating);
  if (!parsedRating.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('user_library_entries')
    .update({ rating: parsedRating.data })
    .eq('id', context.entry.id)
    .eq('user_id', context.user.id)
    .select('rating')
    .maybeSingle();
  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateEntry(context.entry.id);
  return { success: true, data };
}

export async function createPersonalNoteAction(
  entryId: string,
  body: string
): Promise<PersonalBookActionResult<PersonalBookNote>> {
  const parsedBody = noteBodySchema.safeParse(body);
  if (!parsedBody.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_notes')
    .insert({ user_id: context.user.id, entry_id: context.entry.id, body: parsedBody.data })
    .select('id, body, created_at, updated_at')
    .single();
  if (error) return { success: false, error: 'database' };

  revalidateEntry(context.entry.id);
  return { success: true, data };
}

export async function updatePersonalNoteAction(
  entryId: string,
  noteId: string,
  body: string
): Promise<PersonalBookActionResult<PersonalBookNote>> {
  const parsedNoteId = uuidSchema.safeParse(noteId);
  const parsedBody = noteBodySchema.safeParse(body);
  if (!parsedNoteId.success || !parsedBody.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_notes')
    .update({ body: parsedBody.data })
    .eq('id', parsedNoteId.data)
    .eq('entry_id', context.entry.id)
    .eq('user_id', context.user.id)
    .select('id, body, created_at, updated_at')
    .maybeSingle();
  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateEntry(context.entry.id);
  return { success: true, data };
}

export async function deletePersonalNoteAction(
  entryId: string,
  noteId: string
): Promise<PersonalBookActionResult> {
  const parsedNoteId = uuidSchema.safeParse(noteId);
  if (!parsedNoteId.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_notes')
    .delete()
    .eq('id', parsedNoteId.data)
    .eq('entry_id', context.entry.id)
    .eq('user_id', context.user.id)
    .select('id')
    .maybeSingle();
  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateEntry(context.entry.id);
  return { success: true };
}

export async function createPersonalQuoteAction(
  entryId: string,
  quoteText: string,
  location: string
): Promise<PersonalBookActionResult<PersonalBookQuote>> {
  const parsedText = quoteTextSchema.safeParse(quoteText);
  const parsedLocation = quoteLocationSchema.safeParse(location);
  if (!parsedText.success || !parsedLocation.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_quotes')
    .insert({
      user_id: context.user.id,
      entry_id: context.entry.id,
      quote_text: parsedText.data,
      location: parsedLocation.data,
    })
    .select('id, quote_text, location, created_at, updated_at')
    .single();
  if (error) return { success: false, error: 'database' };

  revalidateEntry(context.entry.id);
  return { success: true, data };
}

export async function updatePersonalQuoteAction(
  entryId: string,
  quoteId: string,
  quoteText: string,
  location: string
): Promise<PersonalBookActionResult<PersonalBookQuote>> {
  const parsedQuoteId = uuidSchema.safeParse(quoteId);
  const parsedText = quoteTextSchema.safeParse(quoteText);
  const parsedLocation = quoteLocationSchema.safeParse(location);
  if (!parsedQuoteId.success || !parsedText.success || !parsedLocation.success) {
    return { success: false, error: 'invalid_input' };
  }
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_quotes')
    .update({ quote_text: parsedText.data, location: parsedLocation.data })
    .eq('id', parsedQuoteId.data)
    .eq('entry_id', context.entry.id)
    .eq('user_id', context.user.id)
    .select('id, quote_text, location, created_at, updated_at')
    .maybeSingle();
  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateEntry(context.entry.id);
  return { success: true, data };
}

export async function deletePersonalQuoteAction(
  entryId: string,
  quoteId: string
): Promise<PersonalBookActionResult> {
  const parsedQuoteId = uuidSchema.safeParse(quoteId);
  if (!parsedQuoteId.success) return { success: false, error: 'invalid_input' };
  const context = await getOwnedEntry(entryId);
  if ('error' in context) return { success: false, error: context.error };

  const { data, error } = await context.supabase
    .from('library_quotes')
    .delete()
    .eq('id', parsedQuoteId.data)
    .eq('entry_id', context.entry.id)
    .eq('user_id', context.user.id)
    .select('id')
    .maybeSingle();
  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateEntry(context.entry.id);
  return { success: true };
}
