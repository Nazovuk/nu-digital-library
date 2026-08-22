import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from '../../src/components/ui/button';
import { ShareModal } from '../../src/components/library/share-modal';
import { StatusSelector } from '../../src/components/library/status-selector';
import { bookStatusToneClass } from '../../src/lib/ui/book-status';
import { getDictionary } from '../../src/lib/utils/i18n';

const dict = getDictionary('en');

describe('UI foundation', () => {
  it('keeps primary, destructive, and disabled button identities explicit', () => {
    render(
      <>
        <Button>Primary</Button>
        <Button variant="destructive">Delete</Button>
        <Button disabled>Disabled</Button>
      </>
    );

    expect(screen.getByRole('button', { name: 'Primary' }).className).toContain('bg-action');
    expect(screen.getByRole('button', { name: 'Delete' }).className).toContain('bg-danger');
    expect((screen.getByRole('button', { name: 'Disabled' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('exposes an accessible dialog name and closes it with Escape', () => {
    const onClose = vi.fn();
    render(
      <ShareModal
        isOpen
        onClose={onClose}
        title="A shared shelf"
        text="Recommended books"
        url="https://example.test/share/token"
        dict={dict}
      />
    );

    const dialog = screen.getByRole('dialog', { name: dict.share.shareBookTitle });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('button', { name: dict.duplicateModal.closeButton }).className).toContain('h-11');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the centralized status tone in the actual status selector', () => {
    render(<StatusSelector value="reading" onChange={vi.fn()} dict={dict} />);

    const selected = screen.getByRole('button', { name: dict.status.reading });
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(selected.className).toContain('status-tone-reading');
    expect(bookStatusToneClass('reading')).toContain('status-tone-reading');
    expect(bookStatusToneClass('read')).toContain('status-tone-read');
    expect(bookStatusToneClass('want_to_read')).toContain('status-tone-want-to-read');
    expect(bookStatusToneClass('to_buy')).toContain('status-tone-to-buy');
  });
});
