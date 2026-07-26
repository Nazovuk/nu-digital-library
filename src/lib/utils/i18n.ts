export type Locale = 'en' | 'tr';

export const DEFAULT_LOCALE: Locale = 'en';

export interface Dictionary {
  branding: {
    title: string;
    attribution: string;
    tagline: string;
  };
  nav: {
    home: string;
    library: string;
    status: string;
  };
  shell: {
    welcome: string;
    description: string;
    readStatus: string;
    readingStatus: string;
    wantToReadStatus: string;
    systemHealth: string;
    environment: string;
    databaseStatus: string;
  };
  footer: {
    copyright: string;
  };
}

export const dictionaries: Record<Locale, Dictionary> = {
  en: {
    branding: {
      title: 'NU Digital Library',
      attribution: 'by Nazov Ventures',
      tagline: 'Your personal zero-entry digital bookshelf.',
    },
    nav: {
      home: 'Home',
      library: 'Library',
      status: 'Phase 1 Active',
    },
    shell: {
      welcome: 'Foundation Architecture Active',
      description:
        'NU Digital Library Phase 1 foundation and cloud integration shell is operational.',
      readStatus: 'Read',
      readingStatus: 'Reading',
      wantToReadStatus: 'Want to Read',
      systemHealth: 'System Health',
      environment: 'Environment',
      databaseStatus: 'Database Connectivity',
    },
    footer: {
      copyright: '© 2026 NU Digital Library. All rights reserved.',
    },
  },
  tr: {
    branding: {
      title: 'NU Dijital Kütüphane',
      attribution: 'Nazov Ventures tarafından',
      tagline: 'Kişisel sıfır veri girişli dijital kitaplığınız.',
    },
    nav: {
      home: 'Ana Sayfa',
      library: 'Kütüphane',
      status: 'Aşama 1 Aktif',
    },
    shell: {
      welcome: 'Temel Mimari Aktif',
      description:
        'NU Dijital Kütüphane Aşama 1 altyapı ve bulut entegrasyonu kabuğu çalışmaktadır.',
      readStatus: 'Okundu',
      readingStatus: 'Okunuyor',
      wantToReadStatus: 'Okunacak',
      systemHealth: 'Sistem Durumu',
      environment: 'Ortam',
      databaseStatus: 'Veritabanı Bağlantısı',
    },
    footer: {
      copyright: '© 2026 NU Dijital Kütüphane. Tüm hakları saklıdır.',
    },
  },
};

export function getDictionary(locale: Locale = DEFAULT_LOCALE): Dictionary {
  return dictionaries[locale] || dictionaries[DEFAULT_LOCALE];
}
