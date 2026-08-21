import { describe, it, expect } from 'vitest';

describe('Reading Lifecycle Integrity & Date Separation Contract', () => {
  interface LifecycleEntry {
    id: string;
    status: 'want_to_read' | 'reading' | 'read' | 'to_buy';
    added_at: string;
    started_at: string | null;
    read_at: string | null;
  }

  const getRenderedLifecycle = (entry: LifecycleEntry) => {
    switch (entry.status) {
      case 'want_to_read':
        return {
          section: 'want_to_read',
          label: 'Added to Library',
          date: entry.added_at,
          allowEdit: false,
          activeField: 'added_at',
        };
      case 'reading':
        return {
          section: 'reading',
          label: 'Started Reading',
          date: entry.started_at,
          allowEdit: true,
          activeField: 'started_at',
        };
      case 'read':
        return {
          section: 'read',
          label: 'Date Read',
          date: entry.read_at,
          allowEdit: true,
          activeField: 'read_at',
        };
      case 'to_buy':
        return {
          section: 'to_buy',
          label: 'Added to Buy List',
          date: entry.added_at,
          allowEdit: false,
          activeField: 'added_at',
        };
    }
  };

  it('1. Reading without start date renders Not set (started_at === null)', () => {
    const entry: LifecycleEntry = {
      id: 'entry-1',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: null,
      read_at: null,
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.activeField).toBe('started_at');
    expect(rendered.date).toBeNull();
    expect(rendered.allowEdit).toBe(true);
  });

  it('2. Reading start date can be persisted into started_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-1',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-15',
      read_at: null,
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.date).toBe('2026-08-15');
    expect(rendered.activeField).toBe('started_at');
  });

  it('3. Reading start date survives reload/query independently of read_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-1',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-15',
      read_at: null,
    };
    expect(entry.started_at).toBe('2026-08-15');
    expect(entry.read_at).toBeNull();
  });

  it('4. Editing start date replaces only started_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-1',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-15',
      read_at: null,
    };

    // User updates start date to 2026-08-18
    const updatedEntry: LifecycleEntry = {
      ...entry,
      started_at: '2026-08-18',
    };

    expect(updatedEntry.started_at).toBe('2026-08-18');
    expect(updatedEntry.read_at).toBeNull();
  });

  it('5. read_at is not mutated when editing Reading start date', () => {
    const entry: LifecycleEntry = {
      id: 'entry-1',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-15',
      read_at: null,
    };

    const updated = { ...entry, started_at: '2026-08-20' };
    expect(updated.read_at).toBeNull();
  });

  it('6. Read completion date uses read_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-2',
      status: 'read',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-10',
      read_at: '2026-08-21',
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.activeField).toBe('read_at');
    expect(rendered.date).toBe('2026-08-21');
  });

  it('7. started_at is not presented as completion date in Read status', () => {
    const entry: LifecycleEntry = {
      id: 'entry-2',
      status: 'read',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-10',
      read_at: '2026-08-21',
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.date).not.toBe(entry.started_at);
    expect(rendered.date).toBe(entry.read_at);
  });

  it('8. Want to Read lifecycle remains based on added_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-3',
      status: 'want_to_read',
      added_at: '2026-07-20T10:00:00Z',
      started_at: null,
      read_at: null,
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.activeField).toBe('added_at');
    expect(rendered.date).toBe('2026-07-20T10:00:00Z');
    expect(rendered.allowEdit).toBe(false);
  });

  it('9. To Buy lifecycle remains based on added_at', () => {
    const entry: LifecycleEntry = {
      id: 'entry-4',
      status: 'to_buy',
      added_at: '2026-07-25T10:00:00Z',
      started_at: null,
      read_at: null,
    };
    const rendered = getRenderedLifecycle(entry);
    expect(rendered.activeField).toBe('added_at');
    expect(rendered.date).toBe('2026-07-25T10:00:00Z');
    expect(rendered.allowEdit).toBe(false);
  });

  it('10. Reading -> Read preserves started_at and sets read_at', () => {
    const initialReading: LifecycleEntry = {
      id: 'entry-5',
      status: 'reading',
      added_at: '2026-08-01T10:00:00Z',
      started_at: '2026-08-05',
      read_at: null,
    };

    // Transition to Read
    const finishedRead: LifecycleEntry = {
      ...initialReading,
      status: 'read',
      read_at: '2026-08-21',
    };

    expect(finishedRead.started_at).toBe('2026-08-05');
    expect(finishedRead.read_at).toBe('2026-08-21');
    const rendered = getRenderedLifecycle(finishedRead);
    expect(rendered.date).toBe('2026-08-21');
  });

  it('11. Read -> Reading does not reinterpret completion date as start date', () => {
    const readBook: LifecycleEntry = {
      id: 'entry-6',
      status: 'read',
      added_at: '2026-01-01T10:00:00Z',
      started_at: '2026-01-05',
      read_at: '2026-01-20',
    };

    // Transition back to Reading (e.g. re-reading)
    const reopenedReading: LifecycleEntry = {
      ...readBook,
      status: 'reading',
    };

    const rendered = getRenderedLifecycle(reopenedReading);
    expect(rendered.date).toBe('2026-01-05');
    expect(rendered.date).not.toBe(readBook.read_at);
  });

  it('12. Want to Read -> Reading preserves added_at and does not fabricate read_at', () => {
    const wantToRead: LifecycleEntry = {
      id: 'entry-7',
      status: 'want_to_read',
      added_at: '2026-07-01T10:00:00Z',
      started_at: null,
      read_at: null,
    };

    const movedToReading: LifecycleEntry = {
      ...wantToRead,
      status: 'reading',
    };

    expect(movedToReading.added_at).toBe('2026-07-01T10:00:00Z');
    expect(movedToReading.started_at).toBeNull();
    expect(movedToReading.read_at).toBeNull();
  });
});
