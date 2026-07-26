import * as React from 'react';
import { BookCard } from './book-card';
import type { LibraryEntryWithBook } from '@/lib/queries/library';
import type { Dictionary } from '@/lib/utils/i18n';

interface BookGridProps {
  entries: LibraryEntryWithBook[];
  dict: Dictionary;
}

export function BookGrid({ entries, dict }: BookGridProps) {
  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-5 lg:gap-6"
      data-testid="book-grid"
    >
      {entries.map((entry) => (
        <BookCard
          key={entry.id}
          entryId={entry.id}
          title={entry.book.title}
          authors={entry.authors.map((a) => a.name)}
          coverUrl={entry.book.cover_url}
          status={entry.status}
          readAt={entry.read_at}
          dict={dict}
        />
      ))}
    </div>
  );
}
