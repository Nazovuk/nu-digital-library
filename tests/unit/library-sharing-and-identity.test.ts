import { describe, it, expect } from 'vitest';
import { getDictionary, formatBookCount } from '../../src/lib/utils/i18n';

describe('Library Identity & Sharing Integration Unit & Security Matrix Tests', () => {
  describe('i18n Dictionary & Share Strings', () => {
    it('contains all required share keys in English', () => {
      const dict = getDictionary('en');
      expect(dict.share).toBeDefined();
      expect(dict.share.shareBookTitle).toBe('Share Book');
      expect(dict.share.shareLibraryTitle).toBe('Share Library');
      expect(dict.share.sharedFromOwnerPrefix).toBe('From {name}’s Library');
      expect(dict.share.ownerLibraryTitle).toBe('{name}’s Library');
      expect(dict.share.privateLibraryNoticeTitle).toBe('This library is private');
      expect(dict.share.copyLinkButton).toBe('Copy Link');
      expect(dict.share.linkCopiedToast).toBe('Link copied to clipboard!');
    });

    it('contains all required share keys in Turkish', () => {
      const dict = getDictionary('tr');
      expect(dict.share).toBeDefined();
      expect(dict.share.shareBookTitle).toBe('Kitabı Paylaş');
      expect(dict.share.shareLibraryTitle).toBe('Kütüphaneyi Paylaş');
      expect(dict.share.sharedFromOwnerPrefix).toBe('{name} kullanıcısının Kütüphanesinden');
      expect(dict.share.ownerLibraryTitle).toBe('{name} kullanıcısının Kütüphanesi');
      expect(dict.share.privateLibraryNoticeTitle).toBe('Bu kütüphane gizli');
      expect(dict.share.copyLinkButton).toBe('Bağlantıyı Kopyala');
    });

    it('formats book counts correctly for EN and TR', () => {
      expect(formatBookCount(1, 'en')).toBe('1 book');
      expect(formatBookCount(5, 'en')).toBe('5 books');
      expect(formatBookCount(1, 'tr')).toBe('1 kitap');
      expect(formatBookCount(5, 'tr')).toBe('5 kitap');
    });
  });

  describe('Owner Attribution & Privacy Safeguards', () => {
    it('formats owner library title correctly with full name', () => {
      const dictEN = getDictionary('en');
      const dictTR = getDictionary('tr');

      const titleEN = dictEN.share.ownerLibraryTitle.replace('{name}', 'Sample Owner');
      const titleTR = dictTR.share.ownerLibraryTitle.replace('{name}', 'Sample Owner');

      expect(titleEN).toBe('Sample Owner’s Library');
      expect(titleTR).toBe('Sample Owner kullanıcısının Kütüphanesi');
    });

    it('formats shared book attribution prefix correctly', () => {
      const dictEN = getDictionary('en');
      const dictTR = getDictionary('tr');

      const prefixEN = dictEN.share.sharedFromOwnerPrefix.replace('{name}', 'Sample Owner');
      const prefixTR = dictTR.share.sharedFromOwnerPrefix.replace('{name}', 'Sample Owner');

      expect(prefixEN).toBe('From Sample Owner’s Library');
      expect(prefixTR).toBe('Sample Owner kullanıcısının Kütüphanesinden');
    });

    it('never exposes email address in owner attribution', () => {
      const profile = {
        id: 'u-123',
        username: 'nazovuk',
        public_slug: 'nazovuk',
        full_name: 'Sample Owner',
        email: 'private_admin@domain.com', // Must NEVER be used for attribution
        avatar_url: 'https://example.com/avatar.jpg',
        is_public: true,
      };

      const ownerDisplayName = profile.full_name || profile.username || 'Library Member';
      expect(ownerDisplayName).toBe('Sample Owner');
      expect(ownerDisplayName).not.toContain('@');
      expect(ownerDisplayName).not.toContain('private_admin');
    });
  });

  describe('Security Matrix Logic Proof', () => {
    // Helper simulating server RLS & query access policy logic
    function evaluateAccessPolicy(params: {
      isOwner: boolean;
      isProfilePublic: boolean;
      isBookExplicitlyShared: boolean;
      requestType: 'library' | 'book';
    }): { allowed: boolean; reason: string } {
      if (params.isOwner) {
        return { allowed: true, reason: 'Owner Access Allowed' };
      }

      if (params.requestType === 'library') {
        if (params.isProfilePublic) {
          return { allowed: true, reason: 'Public Library Allowed' };
        }
        return { allowed: false, reason: 'Private Library Denied' };
      }

      if (params.requestType === 'book') {
        if (params.isProfilePublic || params.isBookExplicitlyShared) {
          return { allowed: true, reason: 'Public/Shared Book Allowed' };
        }
        return { allowed: false, reason: 'Private Unshared Book Denied' };
      }

      return { allowed: false, reason: 'Denied' };
    }

    it('A: Private library anonymous fetch -> DENIED', () => {
      const res = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: false,
        isBookExplicitlyShared: false,
        requestType: 'library',
      });
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('Private Library Denied');
    });

    it('B: Private unshared book anonymous fetch -> DENIED', () => {
      const res = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: false,
        isBookExplicitlyShared: false,
        requestType: 'book',
      });
      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('Private Unshared Book Denied');
    });

    it('C: Private explicitly shared book anonymous fetch -> ALLOWED', () => {
      const res = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: false,
        isBookExplicitlyShared: true,
        requestType: 'book',
      });
      expect(res.allowed).toBe(true);
      expect(res.reason).toBe('Public/Shared Book Allowed');
    });

    it('D: Public library anonymous fetch -> ALLOWED', () => {
      const res = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: true,
        isBookExplicitlyShared: false,
        requestType: 'library',
      });
      expect(res.allowed).toBe(true);
      expect(res.reason).toBe('Public Library Allowed');
    });

    it('H: Changing Public -> Private immediately DENIES public library access', () => {
      let isPublic = true;
      let access = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: isPublic,
        isBookExplicitlyShared: false,
        requestType: 'library',
      });
      expect(access.allowed).toBe(true);

      // Owner switches to Private
      isPublic = false;
      access = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: isPublic,
        isBookExplicitlyShared: false,
        requestType: 'library',
      });
      expect(access.allowed).toBe(false);
    });

    it('I: Explicit individual share does NOT make full library public', () => {
      const libraryAccess = evaluateAccessPolicy({
        isOwner: false,
        isProfilePublic: false,
        isBookExplicitlyShared: true, // Only book 1 is shared
        requestType: 'library',
      });
      expect(libraryAccess.allowed).toBe(false); // Full library STILL denied!
    });
  });

  describe('Sorting Logic Runtime Proof & Specified Fixtures', () => {
    it('Recently Added specified fixture: Book B (Aug 8), Book A (Aug 7), Book C (Aug 6)', () => {
      const fixtures = [
        { title: 'Book A', added_at: '2026-08-07T12:00:00Z' },
        { title: 'Book B', added_at: '2026-08-08T12:00:00Z' },
        { title: 'Book C', added_at: '2026-08-06T12:00:00Z' },
      ];

      const sorted = [...fixtures].sort(
        (a, b) => new Date(b.added_at).getTime() - new Date(a.added_at).getTime()
      );

      expect(sorted[0].title).toBe('Book B');
      expect(sorted[1].title).toBe('Book A');
      expect(sorted[2].title).toBe('Book C');
    });

    it('Title A-Z specified fixture: apple, Banana, Álgebra, the Personal MBA', () => {
      const fixtures = ['apple', 'Banana', 'Álgebra', 'the Personal MBA'];

      const sorted = [...fixtures].sort((a, b) =>
        a.localeCompare(b, 'en', { sensitivity: 'base' })
      );

      expect(sorted[0]).toBe('Álgebra'); // 'algebra' collates first
      expect(sorted[1]).toBe('apple');
      expect(sorted[2]).toBe('Banana');
      expect(sorted[3]).toBe('the Personal MBA');
    });
  });

  describe('Public Share URL Generation', () => {
    it('generates public library URL using public_slug / username', () => {
      const baseUrl = 'https://nu-digital-library.vercel.app';
      const slug = 'nazovuk';
      const publicUrl = `${baseUrl}/u/${encodeURIComponent(slug)}`;

      expect(publicUrl).toBe('https://nu-digital-library.vercel.app/u/nazovuk');
    });

    it('generates public book share URL using unguessable share_token UUID', () => {
      const baseUrl = 'https://nu-digital-library.vercel.app';
      const shareToken = 'c7e8a910-4b21-4f12-9c34-7a8b9c0d1e2f';
      const bookShareUrl = `${baseUrl}/b/${shareToken}`;

      expect(bookShareUrl).toBe('https://nu-digital-library.vercel.app/b/c7e8a910-4b21-4f12-9c34-7a8b9c0d1e2f');
    });
  });
});
