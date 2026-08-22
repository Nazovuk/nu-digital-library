import type { Database } from '@/types/database';

export type BookStatus = Database['public']['Enums']['book_status'];

const BOOK_STATUS_TONE_CLASSES = {
  read: 'status-tone status-tone-read',
  reading: 'status-tone status-tone-reading',
  want_to_read: 'status-tone status-tone-want-to-read',
  to_buy: 'status-tone status-tone-to-buy',
} satisfies Record<BookStatus, string>;

export function bookStatusToneClass(status: BookStatus): string {
  return BOOK_STATUS_TONE_CLASSES[status];
}
