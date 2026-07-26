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
    profile: string;
    signIn: string;
    signUp: string;
    signOut: string;
    status: string;
  };
  auth: {
    signInTitle: string;
    signInSubtitle: string;
    signUpTitle: string;
    signUpSubtitle: string;
    forgotPasswordTitle: string;
    forgotPasswordSubtitle: string;
    resetPasswordTitle: string;
    resetPasswordSubtitle: string;
    emailLabel: string;
    passwordLabel: string;
    confirmPasswordLabel: string;
    signInButton: string;
    signUpButton: string;
    sendResetLinkButton: string;
    updatePasswordButton: string;
    forgotPasswordLink: string;
    hasAccountLink: string;
    needAccountLink: string;
    verificationNoticeTitle: string;
    verificationNoticeMessage: string;
    verificationSuccessNotice: string;
    invalidVerificationLinkError: string;
    passwordMismatchError: string;
    invalidEmailError: string;
    shortPasswordError: string;
    generalAuthError: string;
    resetEmailSentSuccess: string;
    passwordUpdatedSuccess: string;
  };
  profile: {
    title: string;
    subtitle: string;
    displayNameLabel: string;
    displayNamePlaceholder: string;
    avatarLabel: string;
    avatarUploadButton: string;
    avatarRemoveButton: string;
    avatarUploadError: string;
    languageLabel: string;
    languageEnglish: string;
    languageTurkish: string;
    visibilityLabel: string;
    visibilityPrivate: string;
    visibilityPrivateDesc: string;
    visibilityPublic: string;
    visibilityPublicDesc: string;
    saveButton: string;
    savingButton: string;
    saveSuccess: string;
    saveError: string;
  };
  library: {
    title: string;
    subtitle: string;
    filterAll: string;
    filterRead: string;
    filterReading: string;
    filterWantToRead: string;
    addBookButton: string;
    addBookTooltip: string;
    emptyTitle: string;
    emptySubtitle: string;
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
      library: 'My Library',
      profile: 'Profile Settings',
      signIn: 'Sign In',
      signUp: 'Sign Up',
      signOut: 'Sign Out',
      status: 'Active',
    },
    auth: {
      signInTitle: 'Welcome back',
      signInSubtitle: 'Sign in to access your personal digital library.',
      signUpTitle: 'Create your digital library',
      signUpSubtitle: 'Organise, discover, and showcase your book collection.',
      forgotPasswordTitle: 'Reset your password',
      forgotPasswordSubtitle: 'Enter your email to receive a password reset link.',
      resetPasswordTitle: 'Set new password',
      resetPasswordSubtitle: 'Enter a strong new password for your account.',
      emailLabel: 'Email address',
      passwordLabel: 'Password',
      confirmPasswordLabel: 'Confirm password',
      signInButton: 'Sign In',
      signUpButton: 'Create Account',
      sendResetLinkButton: 'Send Reset Link',
      updatePasswordButton: 'Update Password',
      forgotPasswordLink: 'Forgot your password?',
      hasAccountLink: 'Already have an account? Sign in',
      needAccountLink: "Don't have an account? Sign up",
      verificationNoticeTitle: 'Check your email',
      verificationNoticeMessage:
        'We sent a confirmation link to your email address. Please click the link to verify your account.',
      verificationSuccessNotice: 'Your email address has been verified successfully. Please sign in.',
      invalidVerificationLinkError: 'Verification link is invalid or has expired.',
      passwordMismatchError: 'Passwords do not match.',
      invalidEmailError: 'Please enter a valid email address.',
      shortPasswordError: 'Password must be at least 6 characters.',
      generalAuthError: 'An unexpected authentication error occurred.',
      resetEmailSentSuccess: 'Password reset link has been sent to your email.',
      passwordUpdatedSuccess: 'Your password has been updated successfully.',
    },
    profile: {
      title: 'Profile & Settings',
      subtitle: 'Manage your account identity, display language, and library visibility.',
      displayNameLabel: 'Display Name',
      displayNamePlaceholder: 'Enter your name or preferred title',
      avatarLabel: 'Profile Avatar',
      avatarUploadButton: 'Upload Avatar',
      avatarRemoveButton: 'Remove',
      avatarUploadError: 'Avatar image must be JPEG, PNG, WebP or GIF and under 5MB.',
      languageLabel: 'Interface Language',
      languageEnglish: 'English',
      languageTurkish: 'Türkçe',
      visibilityLabel: 'Library Visibility',
      visibilityPrivate: 'Private',
      visibilityPrivateDesc: 'Your library is visible only to you.',
      visibilityPublic: 'Public',
      visibilityPublicDesc: 'Your library can be viewed via shared link.',
      saveButton: 'Save Profile Changes',
      savingButton: 'Saving...',
      saveSuccess: 'Profile settings updated successfully.',
      saveError: 'Failed to update profile settings.',
    },
    library: {
      title: 'My Library',
      subtitle: 'Your personal digital bookshelf',
      filterAll: 'All Books',
      filterRead: 'Read',
      filterReading: 'Reading',
      filterWantToRead: 'Want to Read',
      addBookButton: '+ Add Book',
      addBookTooltip: 'Book adding will be available soon.',
      emptyTitle: 'Your digital library is empty',
      emptySubtitle: 'Scan or add your first book to start building your bookshelf.',
    },
    shell: {
      welcome: 'Digital Library Architecture Operational',
      description:
        'NU Digital Library authentication, session management, profile settings, and bookshelf shell are operational.',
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
      library: 'Kütüphanem',
      profile: 'Profil Ayarları',
      signIn: 'Giriş Yap',
      signUp: 'Kayıt Ol',
      signOut: 'Çıkış Yap',
      status: 'Aktif',
    },
    auth: {
      signInTitle: 'Tekrar hoş geldiniz',
      signInSubtitle: 'Kişisel dijital kütüphanenize erişmek için giriş yapın.',
      signUpTitle: 'Dijital kütüphanenizi oluşturun',
      signUpSubtitle: 'Kitap koleksiyonunuzu düzenleyin, keşfedin ve sergileyin.',
      forgotPasswordTitle: 'Şifrenizi sıfırlayın',
      forgotPasswordSubtitle: 'Şifre sıfırlama bağlantısı almak için e-postanızı girin.',
      resetPasswordTitle: 'Yeni şifre belirleyin',
      resetPasswordSubtitle: 'Hesabınız için güçlü yeni bir şifre girin.',
      emailLabel: 'E-posta adresi',
      passwordLabel: 'Şifre',
      confirmPasswordLabel: 'Şifreyi doğrula',
      signInButton: 'Giriş Yap',
      signUpButton: 'Hesap Oluştur',
      sendResetLinkButton: 'Sıfırlama Bağlantısı Gönder',
      updatePasswordButton: 'Şifreyi Güncelle',
      forgotPasswordLink: 'Şifrenizi mi unuttunuz?',
      hasAccountLink: 'Zaten bir hesabınız var mı? Giriş yapın',
      needAccountLink: 'Hesabınız yok mu? Kayıt olun',
      verificationNoticeTitle: 'E-postanızı kontrol edin',
      verificationNoticeMessage:
        'E-posta adresinize bir doğrulama bağlantısı gönderdik. Hesabınızı doğrulamak için lütfen bağlantıya tıklayın.',
      verificationSuccessNotice: 'E-posta adresiniz başarıyla doğrulandı. Lütfen giriş yapın.',
      invalidVerificationLinkError: 'Doğrulama bağlantısı geçersiz veya süresi dolmuş.',
      passwordMismatchError: 'Şifreler eşleşmiyor.',
      invalidEmailError: 'Lütfen geçerli bir e-posta adresi girin.',
      shortPasswordError: 'Şifre en az 6 karakter olmalıdır.',
      generalAuthError: 'Beklenmeyen bir kimlik doğrulama hatası oluştu.',
      resetEmailSentSuccess: 'Şifre sıfırlama bağlantısı e-postanıza gönderildi.',
      passwordUpdatedSuccess: 'Şifreniz başarıyla güncellendi.',
    },
    profile: {
      title: 'Profil ve Ayarlar',
      subtitle: 'Hesap kimliğinizi, arayüz dilinizi ve kütüpane görünürlüğünüzü yönetin.',
      displayNameLabel: 'Görüntülenen Ad',
      displayNamePlaceholder: 'Adınızı veya tercih ettiğiniz unvanı girin',
      avatarLabel: 'Profil Avatarı',
      avatarUploadButton: 'Avatar Yükle',
      avatarRemoveButton: 'Kaldır',
      avatarUploadError: 'Avatar görseli JPEG, PNG, WebP veya GIF olmalı ve 5MB’ı geçmemelidir.',
      languageLabel: 'Arayüz Dili',
      languageEnglish: 'English',
      languageTurkish: 'Türkçe',
      visibilityLabel: 'Kütüphane Görünürlüğü',
      visibilityPrivate: 'Gizli (Özel)',
      visibilityPrivateDesc: 'Kütüphaneniz yalnızca sizin tarafınızdan görülebilir.',
      visibilityPublic: 'Açık (Herkese Açık)',
      visibilityPublicDesc: 'Kütüphaneniz paylaşılan bağlantı üzerinden görüntülenebilir.',
      saveButton: 'Değişiklikleri Kaydet',
      savingButton: 'Kaydediliyor...',
      saveSuccess: 'Profil ayarları başarıyla güncellendi.',
      saveError: 'Profil ayarları güncellenemedi.',
    },
    library: {
      title: 'Kütüphanem',
      subtitle: 'Kişisel dijital kitaplığınız',
      filterAll: 'Tüm Kitaplar',
      filterRead: 'Okundu',
      filterReading: 'Okunuyor',
      filterWantToRead: 'Okunacak',
      addBookButton: '+ Kitap Ekle',
      addBookTooltip: 'Kitap ekleme yakında aktif olacaktır.',
      emptyTitle: 'Dijital kütüphaneniz henüz boş',
      emptySubtitle: 'Kitaplığınızı oluşturmaya başlamak için ilk kitabınızı tarayın veya ekleyin.',
    },
    shell: {
      welcome: 'Dijital Kütüphane Mimarisi Aktif',
      description:
        'NU Dijital Kütüphane kimlik doğrulama, oturum yönetimi, profil ayarları ve kütüphane kabuğu çalışmaktadır.',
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
