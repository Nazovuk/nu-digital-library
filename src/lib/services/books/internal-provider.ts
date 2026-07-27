/**
 * Internal Database Catalog Provider — NU Digital Library
 * Checks local database for matching ISBN or title/author records before calling external providers.
 */

import { createServerClient } from '@/lib/supabase/server';
import { normalizeIsbn } from './isbn';
import { normalizeTurkishText } from './normalization';
import type { BookCandidate, BookMetadataProvider } from './types';

export class InternalCatalogProvider implements BookMetadataProvider {
  id = 'internal' as const;
  enabled = true;

  async lookupByIsbn(isbn13: string): Promise<BookCandidate[]> {
    const norm = normalizeIsbn(isbn13);
    if (!norm.isValid || !norm.canonicalIsbn13) return [];

    try {
      const supabase = await createServerClient();

      const { data: book, error } = await supabase
        .from('books')
        .select(`
          id,
          title,
          subtitle,
          description,
          cover_url,
          publication_year,
          language,
          publisher,
          primary_isbn,
          metadata_source,
          created_at
        `)
        .eq('primary_isbn', norm.canonicalIsbn13)
        .single();

      if (error || !book) return [];

      const { data: bookAuthors } = await supabase
        .from('book_authors')
        .select(`
          author:authors!inner (
            name
          )
        `)
        .eq('book_id', book.id)
        .order('author_order', { ascending: true });

      const authors = (bookAuthors || [])
        .map((ba: { author: { name: string } }) => ba.author.name)
        .filter(Boolean);

      return [
        {
          provider: 'internal',
          providerId: book.id,
          title: book.title,
          subtitle: book.subtitle,
          authors: authors.length > 0 ? authors : ['Unknown Author'],
          description: book.description,
          publicationYear: book.publication_year,
          publishedDate: book.publication_year ? String(book.publication_year) : null,
          publisher: book.publisher,
          language: book.language,
          isbn10: null,
          isbn13: book.primary_isbn,
          coverUrl: book.cover_url,
          editionKey: null,
          sourceUrl: null,
          confidence: 'high',
          matchType: 'exact_isbn',
          matchReasons: ['Exact ISBN match in local library catalog'],
        },
      ];
    } catch {
      // Degrade cleanly if outside Next.js request context
      return [];
    }
  }

  async searchByTitleAuthor(input: {
    title: string;
    author?: string | null;
    language?: string | null;
  }): Promise<BookCandidate[]> {
    if (!input.title.trim()) return [];

    try {
      const supabase = await createServerClient();

      const { data: books, error } = await supabase
        .from('books')
        .select(`
          id,
          title,
          subtitle,
          description,
          cover_url,
          publication_year,
          language,
          publisher,
          primary_isbn
        `)
        .ilike('title', `%${input.title.trim()}%`)
        .limit(5);

      if (error || !books || books.length === 0) return [];

      const bookIds = books.map((b) => b.id);
      const { data: bookAuthors } = await supabase
        .from('book_authors')
        .select(`
          book_id,
          author:authors!inner (
            name
          )
        `)
        .in('book_id', bookIds);

      const authorMap = new Map<string, string[]>();
      if (bookAuthors) {
        for (const ba of bookAuthors as unknown as Array<{ book_id: string; author: { name: string } }>) {
          const list = authorMap.get(ba.book_id) || [];
          list.push(ba.author.name);
          authorMap.set(ba.book_id, list);
        }
      }

      const inputNorm = normalizeTurkishText(input.title);

      return books.map((book) => {
        const authors = authorMap.get(book.id) || ['Unknown Author'];
        const titleNorm = normalizeTurkishText(book.title);
        const isExactTitle = titleNorm === inputNorm;

        return {
          provider: 'internal',
          providerId: book.id,
          title: book.title,
          subtitle: book.subtitle,
          authors,
          description: book.description,
          publicationYear: book.publication_year,
          publishedDate: book.publication_year ? String(book.publication_year) : null,
          publisher: book.publisher,
          language: book.language,
          isbn10: null,
          isbn13: book.primary_isbn,
          coverUrl: book.cover_url,
          editionKey: null,
          sourceUrl: null,
          confidence: isExactTitle ? 'high' : 'medium',
          matchType: isExactTitle ? 'exact_provider_edition' : 'work_level',
          matchReasons: ['Matched in local library catalog'],
        };
      });
    } catch {
      // Degrade cleanly if outside Next.js request context
      return [];
    }
  }
}
