'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createServerClient } from '@/lib/supabase/server';

const categoryNameSchema = z.string().trim().min(1).max(60).transform((value) => value.replace(/\s+/g, ' '));
const uuidSchema = z.string().uuid();

export type CategoryActionResult = {
  success: boolean;
  categoryId?: string;
  error?: 'authentication' | 'invalid_input' | 'duplicate' | 'not_found' | 'database';
};

async function getAuthenticatedContext() {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

function revalidateCategorySurfaces(entryId?: string) {
  revalidatePath('/library');
  if (entryId) revalidatePath(`/library/${entryId}`);
}

export async function createCategoryAction(name: string): Promise<CategoryActionResult> {
  const parsedName = categoryNameSchema.safeParse(name);
  if (!parsedName.success) return { success: false, error: 'invalid_input' };

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return { success: false, error: 'authentication' };

  const { data, error } = await supabase
    .from('library_categories')
    .insert({ user_id: user.id, name: parsedName.data, normalized_name: parsedName.data })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: error.code === '23505' ? 'duplicate' : 'database' };
  }

  revalidateCategorySurfaces();
  return { success: true, categoryId: data.id };
}

export async function renameCategoryAction(categoryId: string, name: string): Promise<CategoryActionResult> {
  const parsedId = uuidSchema.safeParse(categoryId);
  const parsedName = categoryNameSchema.safeParse(name);
  if (!parsedId.success || !parsedName.success) return { success: false, error: 'invalid_input' };

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return { success: false, error: 'authentication' };

  const { data, error } = await supabase
    .from('library_categories')
    .update({ name: parsedName.data, normalized_name: parsedName.data })
    .eq('id', parsedId.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) {
    return { success: false, error: error.code === '23505' ? 'duplicate' : 'database' };
  }
  if (!data) return { success: false, error: 'not_found' };

  revalidateCategorySurfaces();
  return { success: true, categoryId: data.id };
}

export async function deleteCategoryAction(categoryId: string): Promise<CategoryActionResult> {
  const parsedId = uuidSchema.safeParse(categoryId);
  if (!parsedId.success) return { success: false, error: 'invalid_input' };

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return { success: false, error: 'authentication' };

  const { data, error } = await supabase
    .from('library_categories')
    .delete()
    .eq('id', parsedId.data)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();

  if (error) return { success: false, error: 'database' };
  if (!data) return { success: false, error: 'not_found' };

  revalidateCategorySurfaces();
  return { success: true, categoryId: data.id };
}

export async function setEntryCategoryAction(
  entryId: string,
  categoryId: string,
  assigned: boolean
): Promise<CategoryActionResult> {
  const parsedEntryId = uuidSchema.safeParse(entryId);
  const parsedCategoryId = uuidSchema.safeParse(categoryId);
  if (!parsedEntryId.success || !parsedCategoryId.success) {
    return { success: false, error: 'invalid_input' };
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) return { success: false, error: 'authentication' };

  const { data: ownedEntry } = await supabase
    .from('user_library_entries')
    .select('id')
    .eq('id', parsedEntryId.data)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!ownedEntry) return { success: false, error: 'not_found' };

  const operation = assigned
    ? supabase.from('user_library_entry_categories').insert({
        entry_id: parsedEntryId.data,
        category_id: parsedCategoryId.data,
      })
    : supabase
        .from('user_library_entry_categories')
        .delete()
        .eq('entry_id', parsedEntryId.data)
        .eq('category_id', parsedCategoryId.data);

  const { error } = await operation;
  if (error && !(assigned && error.code === '23505')) {
    return { success: false, error: 'database' };
  }

  revalidateCategorySurfaces(parsedEntryId.data);
  return { success: true, categoryId: parsedCategoryId.data };
}
