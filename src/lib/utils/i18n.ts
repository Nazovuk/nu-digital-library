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
    toggleLanguage: string;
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
    loading: string;
    identityTitle: string;
    identityDescription: string;
    displayNameDescription: string;
    emailLabel: string;
    avatarAlt: string;
    languageDescription: string;
    sharingTitle: string;
    sharingDescription: string;
    libraryHealthTitle: string;
    libraryHealthDescription: string;
    openLibraryHealth: string;
    sharingPrivateSummary: string;
    sharingPublicSummary: string;
    shareLinkLabel: string;
    copyShareLink: string;
    linkCopied: string;
    copyFailed: string;
    unsavedSharingNotice: string;
    stopSharingNotice: string;
    yourDataTitle: string;
    exportLibraryDescription: string;
    exportJsonDescription: string;
    exportCsvDescription: string;
    exportJsonButton: string;
    exportCsvButton: string;
    preparingExport: string;
    exportReady: string;
    exportFailed: string;
    importLibraryTitle: string;
    importLibraryDescription: string;
    importChooseFile: string;
    importReplaceFile: string;
    importFileHelp: string;
    importPreviewButton: string;
    importPreviewing: string;
    importBooksInFile: string;
    importNewBooks: string;
    importAlreadyPresent: string;
    importWillMerge: string;
    importNeedsReview: string;
    importInvalid: string;
    importReviewTitle: string;
    importReviewDescription: string;
    importSharedNotice: string;
    importConfirmButton: string;
    importConfirmTitle: string;
    importConfirmDescription: string;
    importCancelButton: string;
    importRunning: string;
    importComplete: string;
    importPartial: string;
    importResetButton: string;
    importUnsupportedFile: string;
    importInvalidJson: string;
    importUnsupportedVersion: string;
    importFileTooLarge: string;
    importMalformed: string;
    importAuthenticationRequired: string;
    importPreviewUnavailable: string;
    importFailed: string;
    accountSecurityTitle: string;
    accountSecurityDescription: string;
    passwordAction: string;
    advancedTitle: string;
    advancedDescription: string;
    providersTitle: string;
    providersDescription: string;
    configureProviders: string;
  };
  library: {
    title: string;
    subtitle: string;
    filterAll: string;
    filterRead: string;
    filterReading: string;
    filterWantToRead: string;
    filterToBuy: string;
    addBookButton: string;
    addBookTooltip: string;
    emptyTitle: string;
    emptySubtitle: string;
    searchPlaceholder: string;
    sortLabel: string;
    noResultsTitle: string;
    noResultsSubtitle: string;
    clearAllFilters: string;
    clearSearch: string;
    booksCount: string;
    selectButton: string;
    cancelSelectionButton: string;
    selectAllButton: string;
    clearSelectionButton: string;
    selectedCount: string;
    organizeSelectedButton: string;
    bulkDeleteButton: string;
    bulkDeleteConfirmTitle: string;
    bulkDeleteConfirmMessage: string;
    bulkDeleteConfirmCount: string;
    bulkDeleteSuccess: string;
    bulkDeleteError: string;
    noCoverFoundWarning: string;
    coverImportFailedTitle: string;
    coverImportFailedMessage: string;
    retryCoverButton: string;
    useScannedCoverButton: string;
    addWithoutCoverButton: string;
    didYouMeanPrefix: string;
    didYouMeanSuffix: string;
  };
  insights: {
    title: string;
    subtitle: string;
    backToLibrary: string;
    totalBooks: string;
    read: string;
    reading: string;
    wantToRead: string;
    toBuy: string;
    averageRating: string;
    ratedBooks: string;
    ratedBooksSummary: string;
    statusDistribution: string;
    booksAddedOverTime: string;
    ratingDistribution: string;
    topCategories: string;
    topGenres: string;
    noRatingsYet: string;
    noCategoriesYet: string;
    noGenresYet: string;
    emptyTitle: string;
    emptyDescription: string;
    addBook: string;
    booksCount: string;
    privacyNote: string;
  };
  health: {
    title: string;
    subtitle: string;
    navigation: string;
    backToLibrary: string;
    healthyTitle: string;
    healthyDescription: string;
    itemsToReview: string;
    scannedBooks: string;
    possibleDuplicates: string;
    editionDecisions: string;
    all: string;
    duplicates: string;
    editions: string;
    metadata: string;
    exactDuplicate: string;
    possibleDuplicate: string;
    multipleEditions: string;
    metadataNeedsReview: string;
    exactDuplicateDescription: string;
    possibleDuplicateDescription: string;
    multipleEditionsDescription: string;
    metadataNeedsReviewDescription: string;
    exactMatch: string;
    possibleMatch: string;
    differentEditions: string;
    review: string;
    viewEditions: string;
    reviewBook: string;
    coverIssue: string;
    subtitleIssue: string;
    descriptionIssue: string;
    authorIssue: string;
    isbnIssue: string;
    publisherIssue: string;
    yearIssue: string;
    languageIssue: string;
    genreIssue: string;
    someFieldsRecoverable: string;
    noAutomaticCleanup: string;
    ownerOnlyNote: string;
    noHealthFindings: string;
  };
  organization: {
    categoryLabel: string;
    allCategories: string;
    genreLabel: string;
    allGenres: string;
    manageCategories: string;
    manageCategoriesDescription: string;
    manageCategoriesShort: string;
    createCategory: string;
    newCategoryPlaceholder: string;
    emptyCategories: string;
    renameCategory: string;
    deleteCategory: string;
    saveRename: string;
    cancel: string;
    usageCount: string;
    deleteConfirmTitle: string;
    deleteConfirmAssigned: string;
    deleteConfirmEmpty: string;
    deleteConfirmNamed: string;
    deleteConfirmAssignedOne: string;
    deleteConfirmAssignedMany: string;
    deleteConfirmUnusedNamed: string;
    confirmDelete: string;
    duplicateError: string;
    genericError: string;
    categoriesForBook: string;
    categoriesForBookDescription: string;
    noAssignedCategories: string;
    assignmentUpdated: string;
    categoryRenamed: string;
    categoryDeleted: string;
    categoryRenameError: string;
    categoryDeleteError: string;
    removeCategoryFromBook: string;
    assignCategoryToBook: string;
    genresLabel: string;
    activeCategory: string;
    activeGenre: string;
    clearFilter: string;
    bulkOrganizeTitle: string;
    bulkOrganizeDescription: string;
    chooseCategory: string;
    addCategoryToSelected: string;
    removeCategoryFromSelected: string;
    changeSelectedStatus: string;
    noCategoriesForBulk: string;
    bulkCategoryAdded: string;
    bulkCategoryRemoved: string;
    bulkCategoryAlreadyAdded: string;
    bulkCategoryAlreadyRemoved: string;
    bulkStatusChanged: string;
    bulkStatusAlreadySet: string;
    bulkSelectionInvalid: string;
    bulkMutationError: string;
  };
  discovery: {
    filtersButton: string;
    activeFilterCount: string;
    activeFiltersLabel: string;
    ratingLabel: string;
    ratingAny: string;
    ratingFive: string;
    ratingFourPlus: string;
    ratingThreePlus: string;
    ratingTwoPlus: string;
    ratingOnePlus: string;
    ratingUnrated: string;
    activeRating: string;
    hasNotes: string;
    hasQuotes: string;
    clearRating: string;
    clearNotes: string;
    clearQuotes: string;
  };
  bookDetail: {
    myLibraryTitle: string;
    bookInformationTitle: string;
    editionsAdditionalTitle: string;
    editionCountLabel: string;
    sharingTitle: string;
    advancedTitle: string;
    noCoverLabel: string;
    unknownAuthorLabel: string;
    statusLabel: string;
    addedToLibraryLabel: string;
    startedReadingLabel: string;
    addedToBuyListLabel: string;
    notSetLabel: string;
    readDateLabel: string;
    startDateEdit: string;
    readDateEdit: string;
    readDateSave: string;
    readDateCancel: string;
    publicationYearLabel: string;
    publisherLabel: string;
    isbnLabel: string;
    languageLabel: string;
    subtitleLabel: string;
    coverLabel: string;
    descriptionLabel: string;
    removeButton: string;
    removeConfirmTitle: string;
    removeConfirmMessage: string;
    removeConfirmButton: string;
    removeCancelButton: string;
    removeSuccess: string;
    removeError: string;
    statusUpdateSuccess: string;
    statusUpdateError: string;
    startDateUpdateSuccess: string;
    startDateUpdateError: string;
    readDateUpdateSuccess: string;
    readDateUpdateError: string;
    notFound: string;
    backToLibrary: string;
    findMetadataButton: string;
    findMissingMetadataButton: string;
    improveMetadataButton: string;
    enrichError: string;
    enrichChecking: string;
    enrichUpdated: string;
    enrichNoImprovements: string;
    enrichUnavailable: string;
    genreCountLabel: string;
    genreLabel: string;
    preferredEditionLabel: string;
    setPreferredEdition: string;
    preferredEditionUpdated: string;
    preferredEditionUpdateError: string;
  };
  personalBook: {
    title: string;
    privateDescription: string;
    ratingLabel: string;
    setRating: string;
    clearRating: string;
    notesTitle: string;
    quotesTitle: string;
    noteLabel: string;
    quoteLabel: string;
    locationLabel: string;
    notePlaceholder: string;
    quotePlaceholder: string;
    locationPlaceholder: string;
    addNote: string;
    addQuote: string;
    emptyNotes: string;
    emptyQuotes: string;
    editNote: string;
    deleteNote: string;
    editQuote: string;
    deleteQuote: string;
    edit: string;
    delete: string;
    save: string;
    cancel: string;
    confirmDeleteTitle: string;
    confirmDelete: string;
    genericError: string;
  };
  addBook: {
    title: string;
    subtitle: string;
    titleLabel: string;
    titlePlaceholder: string;
    authorLabel: string;
    authorPlaceholder: string;
    statusLabel: string;
    publicationYearLabel: string;
    publicationYearPlaceholder: string;
    coverLabel: string;
    coverUploadButton: string;
    coverRemoveButton: string;
    coverFormatHint: string;
    submitButton: string;
    submittingButton: string;
    successMessage: string;
    errorMessage: string;
    unsupportedFormat: string;
    imageTooLarge: string;
    validationTitleRequired: string;
    validationAuthorRequired: string;
    requiredDetailsTitle: string;
    optionalDetailsTitle: string;
    isbnLabel: string;
    isbnPlaceholder: string;
    preservedIsbn: string;
    removeCoverLabel: string;
  };
  addHub: {
    title: string;
    description: string;
    scanBarcodeTitle: string;
    scanBarcodeDesc: string;
    scanBarcodeBadge: string;
    scanCoverTitle: string;
    scanCoverDesc: string;
    scanBookshelfTitle: string;
    scanBookshelfDesc: string;
    scanBookshelfBadge: string;
    searchTitle: string;
    searchDesc: string;
    manualTitle: string;
    manualDesc: string;
    manualBadge: string;
    privacyNotice: string;
    primaryMethodsTitle: string;
    otherMethodsTitle: string;
    scanBarcodeAction: string;
    scanBookshelfAction: string;
    searchAction: string;
    scanCoverAction: string;
    manualAction: string;
  };
  barcodeScan: {
    title: string;
    instruction: string;
    startCamera: string;
    stopCamera: string;
    permissionDenied: string;
    permissionInstruction: string;
    cameraUnavailable: string;
    flipCamera: string;
    torch: string;
    uploadImage: string;
    manualIsbnInput: string;
    invalidIsbn: string;
    scanning: string;
    noResultTitle: string;
    noResultInstruction: string;
    btnScanCover: string;
    btnAddWithIsbn: string;
    btnSearchTitle: string;
    btnTryAnother: string;
    guidanceAlign: string;
    guidanceHold: string;
    guidanceDistance: string;
    guidanceLighting: string;
    scannedIsbn: string;
    unrecognizedTitle: string;
    unrecognizedInstruction: string;
    chooseFile: string;
    searchButtonLabel: string;
    zoomLabel: string;
  };
  coverScan: {
    title: string;
    instruction: string;
    takePhoto: string;
    uploadCover: string;
    analyzing: string;
    extractingText: string;
    ocrReviewTitle: string;
    ocrReviewSubtitle: string;
    editTitleLabel: string;
    editAuthorLabel: string;
    searchCandidatesButton: string;
    retake: string;
    noTextFound: string;
    titlePlaceholder: string;
    authorPlaceholder: string;
    noCoverTitle: string;
    noCoverMessage: string;
    findAnotherCover: string;
    scanFrontCover: string;
    uploadFrontCover: string;
    barcodeLinked: string;
    stopUsingBarcode: string;
    selectMatch: string;
    noCover: string;
    unknownAuthor: string;
    unknownPublisher: string;
    selectButton: string;
  };
  bookshelfScan: {
    title: string;
    instruction: string;
    guidanceTitle: string;
    guidanceRow: string;
    guidanceParallel: string;
    guidanceHeight: string;
    guidanceLighting: string;
    guidanceDistance: string;
    btnStartScan: string;
    btnUploadGallery: string;
    btnRetake: string;
    stagePreparing: string;
    stageDetecting: string;
    stageReading: string;
    stageMatching: string;
    stageReady: string;
    unfinishedSessionNotice: string;
    btnContinueSession: string;
    btnDiscardSession: string;
    reviewTitle: string;
    reviewSubtitle: string;
    statusReadyToAdd: string;
    statusNeedsReview: string;
    statusAlreadyInLibrary: string;
    statusMultipleMatches: string;
    statusUnresolved: string;
    btnSelectAll: string;
    btnDeselectAll: string;
    btnBatchAdd: string;
    btnBatchStatus: string;
    btnEnhanceWithAi: string;
    enhancingWithAi: string;
    btnAdjustSpine: string;
    btnSplitSpine: string;
    btnMergeSpine: string;
    btnDeleteSpine: string;
    btnAddManualSpine: string;
    batchAddSuccess: string;
    batchAddPartial: string;
    noSpinesDetected: string;
    scanModesTitle: string;
    enhancedDescription: string;
    quickDescription: string;
    recommended: string;
    reviewSummary: string;
    readyLabel: string;
    coverRequiredLabel: string;
    needsReviewLabel: string;
    resolveIssues: string;
    addSelected: string;
    fallbackTitle: string;
    fallbackDescription: string;
    privacyTitle: string;
    privacyMessage: string;
    privacyConfirm: string;
    confirmTitle: string;
    selectedBooks: string;
    confirmMessage: string;
    confirmButton: string;
    resultsTitle: string;
    addedLabel: string;
    existingLabel: string;
    failedLabel: string;
  };
  providersSettings: {
    title: string;
    subtitle: string;
    freeGroupTitle: string;
    connectedGroupTitle: string;
    subscriptionNoticeTitle: string;
    subscriptionNoticeBody: string;
    connectButton: string;
    disconnectButton: string;
    testConnectionButton: string;
    connectedBadge: string;
    untestedBadge: string;
    statusEnabled: string;
    statusFree: string;
    scanPreferencesTitle: string;
    modeQuick: string;
    modeEnhanced: string;
    enhancedDisabledNotice: string;
    consentDisabledNotice: string;
    askBeforeSendLabel: string;
    unresolvedOnlyLabel: string;
    maxRequestsLabel: string;
    savePreferencesButton: string;
    usageLabel: string;
    privacyLabel: string;
    configureCardButton: string;
    updateCardButton: string;
  };
  search: {
    title: string;
    subtitle: string;
    inputPlaceholder: string;
    minCharNotice: string;
    searching: string;
    noResultsTitle: string;
    noResultsSubtitle: string;
    providerDisabled: string;
    providerError: string;
    retryButton: string;
    resultsLabel: string;
    editionsAvailable: string;
    selectBook: string;
    viewEditions: string;
    hideEditions: string;
    noCover: string;
    unknownAuthor: string;
    unknownPublisher: string;
  };
  duplicateModal: {
    title: string;
    message: string;
    currentStatusLabel: string;
    viewBookButton: string;
    closeButton: string;
    possibleTitle: string;
    possibleMessage: string;
    sameBookButton: string;
    differentBookButton: string;
    noCover: string;
  };
  candidate: {
    confirmTitle: string;
    isCorrectEdition: string;
    selectStatusLabel: string;
    addButton: string;
    addingButton: string;
    confidenceHigh: string;
    confidenceMedium: string;
    confidenceLow: string;
    matchReasonsLabel: string;
    tryAnotherScan: string;
    useThisCover: string;
    noCoverTitle: string;
    noCoverMessage: string;
    uploadCoverButton: string;
    isbnLabel: string;
  };
  status: {
    read: string;
    reading: string;
    wantToRead: string;
    toBuy: string;
  };
  sort: {
    recentlyAdded: string;
    titleAZ: string;
    authorAZ: string;
    publicationYear: string;
  };
  footer: {
    attribution: string;
  };
  share: {
    shareBookTitle: string;
    shareLibraryTitle: string;
    shareButton: string;
    shareLibraryButton: string;
    copyLinkButton: string;
    linkCopiedToast: string;
    sharedFromOwnerPrefix: string;
    ownerLibraryTitle: string;
    privateLibraryNoticeTitle: string;
    privateLibraryNoticeMessage: string;
    shareMenuTitle: string;
    shareOnWhatsApp: string;
    shareOnX: string;
    shareOnFacebook: string;
    shareOnLinkedIn: string;
    viewOwnerLibrary: string;
    backToOwnLibrary: string;
    privateStateLabel: string;
    sharedStateLabel: string;
    bookPrivateDescription: string;
    bookSharedDescription: string;
    libraryPrivateDescription: string;
    librarySharedDescription: string;
    enableBookButton: string;
    stopSharingButton: string;
    stopSharingConfirmTitle: string;
    stopSharingBookConfirmMessage: string;
    stopSharingConfirmButton: string;
    cancelButton: string;
    openSharingSettings: string;
    shareActionError: string;
    copyError: string;
    publicCollectionLabel: string;
    sharedBookLabel: string;
    publicLibraryContext: string;
    publicLibraryShareText: string;
    publicBookShareText: string;
    unknownAuthor: string;
    libraryMember: string;
    noCover: string;
    publicLibraryEmptyTitle: string;
    publicLibraryEmptyMessage: string;
    publicLibraryNoResultsTitle: string;
    publicLibraryNoResultsMessage: string;
    publicBookUnavailableTitle: string;
    publicBookUnavailableMessage: string;
    publicSearchLabel: string;
    loadingPublicLibrary: string;
    loadingPublicBook: string;
    publicLoadErrorTitle: string;
    publicLoadErrorMessage: string;
    tryAgainButton: string;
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
      toggleLanguage: 'Toggle language',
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
      loading: 'Loading profile settings...',
      identityTitle: 'Profile identity',
      identityDescription: 'Choose how your name and avatar appear on shared pages.',
      displayNameDescription: 'Shown on public links instead of your email address.',
      emailLabel: 'Account email',
      avatarAlt: 'Profile avatar',
      languageDescription: 'Choose the language used throughout your library.',
      sharingTitle: 'Library sharing',
      sharingDescription: 'Your library stays private until you explicitly make it public.',
      libraryHealthTitle: 'Library Health',
      libraryHealthDescription: 'Review possible duplicates, editions, and metadata issues in your library.',
      openLibraryHealth: 'Open Library Health',
      sharingPrivateSummary: 'Only you can view your full library.',
      sharingPublicSummary: 'Anyone with your public link can view the books in your library. Personal account controls are never shown.',
      shareLinkLabel: 'Public library link',
      copyShareLink: 'Copy public link',
      linkCopied: 'Public link copied.',
      copyFailed: 'The link could not be copied. Please try again.',
      unsavedSharingNotice: 'Save changes to apply this sharing setting.',
      stopSharingNotice: 'Saving will make the full library private. Existing individual book links keep their own sharing setting.',
      yourDataTitle: 'Your data',
      exportLibraryDescription: 'Download a portable copy of your personal library. Exports are created privately when you request them.',
      exportJsonDescription: 'JSON includes your complete library, Categories, Rating, Notes and Quotes.',
      exportCsvDescription: 'CSV is a spreadsheet-friendly summary without full Note or Quote text.',
      exportJsonButton: 'Export JSON',
      exportCsvButton: 'Export CSV',
      preparingExport: 'Preparing export…',
      exportReady: 'Export ready. Your download has started.',
      exportFailed: "We couldn't create your library export. Try again.",
      importLibraryTitle: 'Import Library',
      importLibraryDescription: 'Preview a NU Digital Library JSON backup, then import only entries that can be resolved safely.',
      importChooseFile: 'Choose JSON backup',
      importReplaceFile: 'Choose another file',
      importFileHelp: 'JSON export version 1 only. Maximum 5 MB and 1,000 books.',
      importPreviewButton: 'Preview import',
      importPreviewing: 'Checking backup…',
      importBooksInFile: 'Books in file',
      importNewBooks: 'New',
      importAlreadyPresent: 'Already in library',
      importWillMerge: 'Will merge',
      importNeedsReview: 'Needs review',
      importInvalid: 'Invalid',
      importReviewTitle: 'Items not imported automatically',
      importReviewDescription: 'Ambiguous or malformed items will be skipped. Other safe items can still be imported.',
      importSharedNotice: 'Sharing from the backup is informational only. Imported books remain private unless you share them separately.',
      importConfirmButton: 'Import backup',
      importConfirmTitle: 'Import this backup?',
      importConfirmDescription: 'Safe entries will be imported or merged. Existing owner data wins, and items needing review are skipped.',
      importCancelButton: 'Cancel',
      importRunning: 'Importing…',
      importComplete: 'Import complete.',
      importPartial: 'Import complete. Some items were skipped for review or validation.',
      importResetButton: 'Clear import',
      importUnsupportedFile: 'Choose a NU Digital Library JSON backup.',
      importInvalidJson: 'This file is not valid JSON.',
      importUnsupportedVersion: 'This backup format or version is not supported.',
      importFileTooLarge: 'This backup exceeds the 5 MB limit.',
      importMalformed: 'The backup structure is invalid.',
      importAuthenticationRequired: 'Sign in again before importing your library.',
      importPreviewUnavailable: 'The import preview is unavailable. Try again.',
      importFailed: 'The library import failed. No success was recorded.',
      accountSecurityTitle: 'Account & security',
      accountSecurityDescription: 'Your email and password are managed through your secure sign-in account.',
      passwordAction: 'Reset password',
      advancedTitle: 'Advanced settings',
      advancedDescription: 'Optional technical controls for connected services.',
      providersTitle: 'Connected services',
      providersDescription: 'Manage built-in catalogues and optional services you connect yourself.',
      configureProviders: 'Open connected services',
    },
    library: {
      title: 'My Library',
      subtitle: 'Your personal digital bookshelf',
      filterAll: 'All Books',
      filterRead: 'Read',
      filterReading: 'Reading',
      filterWantToRead: 'Want to Read',
      filterToBuy: 'To Buy',
      addBookButton: 'Add Book',
      addBookTooltip: 'Add a book to your personal library.',
      emptyTitle: 'Your digital library is empty',
      emptySubtitle: 'Add your first book to start building your personal bookshelf.',
      searchPlaceholder: 'Search by title or author...',
      sortLabel: 'Sort by',
      noResultsTitle: 'No books match your search',
      noResultsSubtitle: 'Try adjusting your search or filters.',
      clearAllFilters: 'Clear all',
      clearSearch: 'Clear search query',
      booksCount: 'books',
      selectButton: 'Select',
      cancelSelectionButton: 'Cancel',
      selectAllButton: 'Select All',
      clearSelectionButton: 'Clear',
      selectedCount: 'selected',
      organizeSelectedButton: 'Organize',
      bulkDeleteButton: 'Delete',
      bulkDeleteConfirmTitle: 'Remove Selected Books?',
      bulkDeleteConfirmMessage: 'This will remove the selected books from your library. Book details remain in the global catalog.',
      bulkDeleteConfirmCount: '{count} books selected',
      bulkDeleteSuccess: 'books removed from your library.',
      bulkDeleteError: 'Failed to remove selected books.',
      noCoverFoundWarning: 'No provider cover found for this edition.',
      coverImportFailedTitle: 'Cover Import Failed',
      coverImportFailedMessage: 'Metadata was retrieved, but downloading the cover image failed.',
      retryCoverButton: 'Retry Cover Import',
      useScannedCoverButton: 'Use Scanned Cover',
      addWithoutCoverButton: 'Add Without Cover',
      didYouMeanPrefix: 'Did you mean ',
      didYouMeanSuffix: '?',
    },
    insights: {
      title: 'Insights',
      subtitle: 'A clear view of your personal library, based on the books you have added.',
      backToLibrary: 'Back to My Library',
      totalBooks: 'Total books',
      read: 'Read',
      reading: 'Reading',
      wantToRead: 'Want to Read',
      toBuy: 'To Buy',
      averageRating: 'Average rating',
      ratedBooks: '{count} rated books',
      ratedBooksSummary: '{rated} of {total} rated books',
      statusDistribution: 'Status distribution',
      booksAddedOverTime: 'Books added over time',
      ratingDistribution: 'Rating distribution',
      topCategories: 'Top categories',
      topGenres: 'Top genres',
      noRatingsYet: 'No ratings yet',
      noCategoriesYet: 'No personal categories yet',
      noGenresYet: 'No genres available for these books yet',
      emptyTitle: 'Your insights will appear here',
      emptyDescription: 'Add a few books to see status, rating, growth, category and genre patterns.',
      addBook: 'Add your first book',
      booksCount: 'books',
      privacyNote: 'Insights are based only on your library data. Private Notes and Quotes are not used, and no AI or provider analysis runs.',
    },
    health: {
      title: 'Library Health',
      subtitle: 'Review possible duplicates, editions, and metadata issues in your library.',
      navigation: 'Library Health',
      backToLibrary: 'Back to My Library',
      healthyTitle: 'Your library looks good.',
      healthyDescription: 'No duplicate or edition issues need your attention.',
      itemsToReview: '{count} items to review',
      scannedBooks: '{count} books checked',
      possibleDuplicates: '{count} possible duplicates',
      editionDecisions: '{count} edition decisions',
      all: 'All',
      duplicates: 'Duplicates',
      editions: 'Editions',
      metadata: 'Metadata',
      exactDuplicate: 'Exact duplicate',
      possibleDuplicate: 'Possible duplicate work',
      multipleEditions: 'Multiple editions available',
      metadataNeedsReview: 'Metadata needs review',
      exactDuplicateDescription: 'The same validated identity appears more than once in your library.',
      possibleDuplicateDescription: 'The title and primary author match, but the canonical Works are different.',
      multipleEditionsDescription: 'Different editions are legitimate and are not duplicate errors.',
      metadataNeedsReviewDescription: 'Important edition details are missing or invalid.',
      exactMatch: 'Exact match',
      possibleMatch: 'Possible match',
      differentEditions: 'Different editions',
      review: 'Review',
      viewEditions: 'View editions',
      reviewBook: 'Review book',
      coverIssue: 'Cover missing or weak',
      subtitleIssue: 'Subtitle missing',
      descriptionIssue: 'Description missing or weak',
      authorIssue: 'Author missing',
      isbnIssue: 'ISBN missing',
      publisherIssue: 'Publisher missing',
      yearIssue: 'Publication year missing',
      languageIssue: 'Language missing',
      genreIssue: 'Genre missing',
      someFieldsRecoverable: 'Some fields may be recoverable with Improve Metadata.',
      noAutomaticCleanup: 'Nothing is changed automatically. Review each item before taking action.',
      ownerOnlyNote: 'This review is private to your library.',
      noHealthFindings: 'No findings match this view.',
    },
    organization: {
      categoryLabel: 'Category',
      allCategories: 'All categories',
      genreLabel: 'Genre',
      allGenres: 'All genres',
      manageCategories: 'Manage categories',
      manageCategoriesDescription: 'Create and maintain personal labels for organizing your library.',
      manageCategoriesShort: 'Manage',
      createCategory: 'Create category',
      newCategoryPlaceholder: 'Category name',
      emptyCategories: 'No categories yet.',
      renameCategory: 'Rename',
      deleteCategory: 'Delete',
      saveRename: 'Save',
      cancel: 'Cancel',
      usageCount: '{count} books',
      deleteConfirmTitle: 'Delete this category?',
      deleteConfirmAssigned: 'This removes the category from {count} books. The books remain in your library.',
      deleteConfirmEmpty: 'The category will be deleted. No books will be removed.',
      deleteConfirmNamed: 'Delete "{name}"?',
      deleteConfirmAssignedOne: 'This category is assigned to 1 book. Deleting this category will remove the label from that book. The book itself will not be deleted.',
      deleteConfirmAssignedMany: 'This category is assigned to {count} books. Deleting this category will remove the label from those books. The books themselves will not be deleted.',
      deleteConfirmUnusedNamed: 'Delete "{name}"? This category is not assigned to any books.',
      confirmDelete: 'Delete category',
      duplicateError: 'A category with this name already exists.',
      genericError: 'The category change could not be saved.',
      categoriesForBook: 'Categories',
      categoriesForBookDescription: 'Personal labels visible only in your library.',
      noAssignedCategories: 'No categories assigned.',
      assignmentUpdated: 'Categories updated.',
      categoryRenamed: 'Category renamed.',
      categoryDeleted: 'Category deleted.',
      categoryRenameError: 'Category could not be renamed.',
      categoryDeleteError: 'Category could not be deleted.',
      removeCategoryFromBook: 'Remove {category} from this book',
      assignCategoryToBook: 'Assign {category} to this book',
      genresLabel: 'Genres',
      activeCategory: 'Category: {name}',
      activeGenre: 'Genre: {name}',
      clearFilter: 'Clear {name} filter',
      bulkOrganizeTitle: 'Organize selected books',
      bulkOrganizeDescription: 'Apply one personal Category or reading status change to {count} selected books.',
      chooseCategory: 'Choose a Category',
      addCategoryToSelected: 'Add Category',
      removeCategoryFromSelected: 'Remove Category',
      changeSelectedStatus: 'Change Status',
      noCategoriesForBulk: 'Create a Category from Manage Categories before assigning one here.',
      bulkCategoryAdded: '{count} books added to {name}.',
      bulkCategoryRemoved: '{count} books removed from {name}.',
      bulkCategoryAlreadyAdded: 'These books are already in {name}.',
      bulkCategoryAlreadyRemoved: 'These books are not in {name}.',
      bulkStatusChanged: '{count} books moved to {status}.',
      bulkStatusAlreadySet: 'These books are already set to {status}.',
      bulkSelectionInvalid: 'Some selected books are no longer available. Select the visible books again.',
      bulkMutationError: 'The selected books could not be updated. Try again.',
    },
    discovery: {
      filtersButton: 'Filters',
      activeFilterCount: '{count} active filters',
      activeFiltersLabel: 'Active library filters',
      ratingLabel: 'Rating',
      ratingAny: 'Any rating',
      ratingFive: '5 stars',
      ratingFourPlus: '4+ stars',
      ratingThreePlus: '3+ stars',
      ratingTwoPlus: '2+ stars',
      ratingOnePlus: '1+ star',
      ratingUnrated: 'Not rated',
      activeRating: 'Rating: {rating}',
      hasNotes: 'Has notes',
      hasQuotes: 'Has quotes',
      clearRating: 'Clear rating filter',
      clearNotes: 'Clear notes filter',
      clearQuotes: 'Clear quotes filter',
    },
    bookDetail: {
      myLibraryTitle: 'My Library',
      bookInformationTitle: 'Book Information',
      editionsAdditionalTitle: 'Editions & additional metadata',
      editionCountLabel: '{count} editions',
      sharingTitle: 'Sharing',
      advancedTitle: 'Advanced',
      noCoverLabel: 'No cover',
      unknownAuthorLabel: 'Unknown author',
      statusLabel: 'Reading Status',
      addedToLibraryLabel: 'Added to Library',
      startedReadingLabel: 'Started Reading',
      addedToBuyListLabel: 'Added to Buy List',
      notSetLabel: 'Not set',
      readDateLabel: 'Read on',
      startDateEdit: 'Edit start date',
      readDateEdit: 'Edit read date',
      readDateSave: 'Save',
      readDateCancel: 'Cancel',
      publicationYearLabel: 'Publication Year',
      publisherLabel: 'Publisher',
      isbnLabel: 'ISBN',
      languageLabel: 'Language',
      subtitleLabel: 'Subtitle',
      coverLabel: 'Cover',
      descriptionLabel: 'Description',
      removeButton: 'Remove from Library',
      removeConfirmTitle: 'Remove this book?',
      removeConfirmMessage: 'This will remove the book from your personal library. The book record itself is preserved.',
      removeConfirmButton: 'Remove',
      removeCancelButton: 'Cancel',
      removeSuccess: 'Book removed from your library.',
      removeError: 'Failed to remove book.',
      statusUpdateSuccess: 'Reading status updated.',
      statusUpdateError: 'Failed to update reading status.',
      startDateUpdateSuccess: 'Start date updated.',
      startDateUpdateError: 'Failed to update start date.',
      readDateUpdateSuccess: 'Read date updated.',
      readDateUpdateError: 'Failed to update read date.',
      notFound: 'Book not found in your library.',
      backToLibrary: 'Back to Library',
      findMetadataButton: 'Find Cover & Metadata',
      findMissingMetadataButton: 'Find Missing Metadata',
      improveMetadataButton: 'Improve Metadata',
      enrichError: 'Failed to update book metadata.',
      enrichChecking: 'Checking…',
      enrichUpdated: 'Updated {fields}.',
      enrichNoImprovements: 'No reliable metadata improvements were found.',
      enrichUnavailable: 'Metadata services are temporarily unavailable. Please try again later.',
      genreCountLabel: '{count} genre(s)',
      genreLabel: 'Genre',
      preferredEditionLabel: 'Preferred edition',
      setPreferredEdition: 'Set as preferred edition',
      preferredEditionUpdated: 'Preferred edition updated.',
      preferredEditionUpdateError: 'The preferred edition could not be updated.',
    },
    personalBook: {
      title: 'Personal',
      privateDescription: 'Your rating, notes, and quotes are private and never included in shared links.',
      ratingLabel: 'My Rating',
      setRating: 'Set rating to {rating} of 5',
      clearRating: 'Clear rating',
      notesTitle: 'Notes',
      quotesTitle: 'Quotes',
      noteLabel: 'Note',
      quoteLabel: 'Quote',
      locationLabel: 'Location (optional)',
      notePlaceholder: 'Write a private note…',
      quotePlaceholder: 'Save a private quote…',
      locationPlaceholder: 'Page, chapter, or section',
      addNote: 'Add note',
      addQuote: 'Add quote',
      emptyNotes: 'No notes yet.',
      emptyQuotes: 'No quotes yet.',
      editNote: 'Edit note',
      deleteNote: 'Delete note',
      editQuote: 'Edit quote',
      deleteQuote: 'Delete quote',
      edit: 'Edit',
      delete: 'Delete',
      save: 'Save',
      cancel: 'Cancel',
      confirmDeleteTitle: 'Delete this private item?',
      confirmDelete: 'Delete',
      genericError: 'The personal change could not be saved.',
    },
    addBook: {
      title: 'Add a Book',
      subtitle: 'Manually add a book to your personal library.',
      titleLabel: 'Book Title',
      titlePlaceholder: 'Enter the book title',
      authorLabel: 'Author',
      authorPlaceholder: 'Enter the author name',
      statusLabel: 'Reading Status',
      publicationYearLabel: 'Publication Year',
      publicationYearPlaceholder: 'e.g. 2024',
      coverLabel: 'Cover Image',
      coverUploadButton: 'Upload Cover',
      coverRemoveButton: 'Remove',
      coverFormatHint: 'JPEG, PNG or WebP. Max 5 MB.',
      submitButton: 'Add to Library',
      submittingButton: 'Adding...',
      successMessage: 'Book added to your library!',
      errorMessage: 'We could not add this book. Please try again.',
      unsupportedFormat: 'This image format could not be processed. Choose another image or add the book without a cover.',
      imageTooLarge: 'The cover image is too large. Please choose a smaller image.',
      validationTitleRequired: 'Book title is required.',
      validationAuthorRequired: 'Author name is required.',
      requiredDetailsTitle: 'Book details',
      optionalDetailsTitle: 'Optional details',
      isbnLabel: 'ISBN (optional)',
      isbnPlaceholder: 'e.g. 9786256896246',
      preservedIsbn: 'Scanned ISBN',
      removeCoverLabel: 'Remove cover',
    },
    addHub: {
      title: 'Add a Book',
      description: 'Choose the quickest way to add one book or several books.',
      scanBarcodeTitle: 'Scan Barcode',
      scanBarcodeDesc: 'Point your camera at the ISBN barcode on the back of the book.',
      scanBarcodeBadge: 'Fastest',
      scanCoverTitle: 'Scan Book Cover',
      scanCoverDesc: 'Take or upload a front-cover photo to identify the book.',
      scanBookshelfTitle: 'Scan Bookshelf',
      scanBookshelfDesc: 'Photograph a shelf row of books to identify and add multiple books in one batch.',
      scanBookshelfBadge: 'Batch Add',
      searchTitle: 'Search for a Book',
      searchDesc: 'Find a book by title, author, or ISBN.',
      manualTitle: 'Enter Manually',
      manualDesc: 'Type title and author details manually if automatic lookup is unavailable.',
      manualBadge: 'Fallback',
      privacyNotice: 'Camera feeds and scans are processed locally in your browser. Images are never shared publicly.',
      primaryMethodsTitle: 'Quick ways to add',
      otherMethodsTitle: 'Other ways',
      scanBarcodeAction: 'Scan now',
      scanBookshelfAction: 'Add several books',
      searchAction: 'Search',
      scanCoverAction: 'Choose a photo',
      manualAction: 'Enter details',
    },
    barcodeScan: {
      title: 'Scan Barcode',
      instruction: 'Align the ISBN barcode inside the frame',
      startCamera: 'Start Camera',
      stopCamera: 'Stop Camera',
      permissionDenied: 'Camera Access Denied',
      permissionInstruction: 'Please allow camera permissions in your browser settings to scan barcodes.',
      cameraUnavailable: 'No camera device found',
      flipCamera: 'Switch Camera',
      torch: 'Toggle Flash',
      uploadImage: 'Upload Barcode Image',
      manualIsbnInput: 'Type ISBN Manually',
      invalidIsbn: 'Invalid ISBN checksum or length',
      scanning: 'Looking up ISBN...',
      noResultTitle: 'The barcode was read successfully, but this edition is not available in the connected catalogues.',
      noResultInstruction: 'You can scan the cover, search by title, or add the book while keeping this ISBN.',
      btnScanCover: 'Scan Cover',
      btnAddWithIsbn: 'Add with this ISBN',
      btnSearchTitle: 'Search by Title or Author',
      btnTryAnother: 'Try Another Scan',
      guidanceAlign: 'Align barcode inside the wide frame',
      guidanceHold: 'Hold steady',
      guidanceDistance: 'Move phone slightly farther away and include white margins',
      guidanceLighting: 'Reduce glare or adjust lighting',
      scannedIsbn: 'Scanned ISBN',
      unrecognizedTitle: 'This is not a book ISBN',
      unrecognizedInstruction: 'Try another barcode, search by title or author, or enter the book manually.',
      chooseFile: 'Choose barcode image',
      searchButtonLabel: 'Look up ISBN',
      zoomLabel: 'Camera zoom',
    },
    coverScan: {
      title: 'Scan Book Cover',
      instruction: 'Take a clear photo or upload an image of the front cover',
      takePhoto: 'Take Photo',
      uploadCover: 'Upload Cover Image',
      analyzing: 'Reading cover...',
      extractingText: 'Identifying book...',
      ocrReviewTitle: 'Check the details',
      ocrReviewSubtitle: 'Correct the title or author before finding the book.',
      editTitleLabel: 'Book title',
      editAuthorLabel: 'Author',
      searchCandidatesButton: 'Find Matching Books',
      retake: 'Retake Photo',
      noTextFound: 'No clear text could be detected from the cover image. Please enter the title to search.',
      titlePlaceholder: 'Book title',
      authorPlaceholder: 'Author name',
      noCoverTitle: 'This result has no cover',
      noCoverMessage: 'Choose another result or add a front-cover photo.',
      findAnotherCover: 'Find another result',
      scanFrontCover: 'Take a cover photo',
      uploadFrontCover: 'Upload a cover photo',
      barcodeLinked: 'Using scanned ISBN',
      stopUsingBarcode: 'Use cover only',
      selectMatch: 'Choose the matching book',
      noCover: 'No cover',
      unknownAuthor: 'Unknown author',
      unknownPublisher: 'Unknown publisher',
      selectButton: 'Select',
    },
    bookshelfScan: {
      title: 'Scan Bookshelf',
      instruction: 'Photograph a shelf row to identify multiple books at once.',
      guidanceTitle: 'Photography Guidance',
      guidanceRow: 'Photograph one shelf row at a time',
      guidanceParallel: 'Keep phone parallel to the books',
      guidanceHeight: 'Include full height of book spines',
      guidanceLighting: 'Avoid glare and heavy shadows',
      guidanceDistance: 'Move close enough for titles to be readable',
      btnStartScan: 'Start Bookshelf Scan',
      btnUploadGallery: 'Upload Shelf Photo',
      btnRetake: 'Retake Photo',
      stagePreparing: 'Preparing image...',
      stageDetecting: 'Detecting book spines...',
      stageReading: 'Reading spine text...',
      stageMatching: 'Finding book matches...',
      stageReady: 'Ready for Review',
      unfinishedSessionNotice: 'You have an unfinished bookshelf scan.',
      btnContinueSession: 'Continue Scan',
      btnDiscardSession: 'Discard',
      reviewTitle: 'Review Bookshelf Candidates',
      reviewSubtitle: 'Review detected spines and select books to add in batch.',
      statusReadyToAdd: 'Ready to Add',
      statusNeedsReview: 'Needs Review',
      statusAlreadyInLibrary: 'Already in Library',
      statusMultipleMatches: 'Multiple Matches',
      statusUnresolved: 'Unresolved',
      btnSelectAll: 'Select High Confidence',
      btnDeselectAll: 'Deselect All',
      btnBatchAdd: 'Add Selected Books',
      btnBatchStatus: 'Set Reading Status',
      btnEnhanceWithAi: 'Use enhanced scan',
      enhancingWithAi: 'Finding books...',
      btnAdjustSpine: 'Adjust Spine',
      btnSplitSpine: 'Split Region',
      btnMergeSpine: 'Merge Region',
      btnDeleteSpine: 'Remove Region',
      btnAddManualSpine: 'Add Undetected Book',
      batchAddSuccess: 'books added to your library!',
      batchAddPartial: 'books added, duplicates skipped.',
      noSpinesDetected: 'No book spines were detected. Try another photograph.',
      scanModesTitle: 'Choose how to scan',
      enhancedDescription: 'Use your connected image service to find more books from the shelf photo.',
      quickDescription: 'Scan the shelf photo on this device.',
      recommended: 'Recommended',
      reviewSummary: 'Review summary',
      readyLabel: 'Ready',
      coverRequiredLabel: 'Cover required',
      needsReviewLabel: 'Needs review',
      resolveIssues: 'Review issues',
      addSelected: 'Add selected books',
      fallbackTitle: 'Could not identify every book?',
      fallbackDescription: 'Use another add method or remove that book from this batch.',
      privacyTitle: 'Share photo for enhanced scan?',
      privacyMessage: 'Your selected shelf photo will be sent to your connected image service for this scan.',
      privacyConfirm: 'Share photo and scan',
      confirmTitle: 'Add selected books?',
      selectedBooks: 'Selected books',
      confirmMessage: 'Only the selected books shown here will be added. Books already in your library keep their current status.',
      confirmButton: 'Confirm and add',
      resultsTitle: 'Bookshelf results',
      addedLabel: 'Added',
      existingLabel: 'Already in library',
      failedLabel: 'Could not add',
    },
    providersSettings: {
      title: 'AI & Data Providers',
      subtitle: 'Manage built-in free providers and connect your own AI subscriptions.',
      freeGroupTitle: 'Free & Built-In Providers',
      connectedGroupTitle: 'Connect Your Own AI Provider (BYOP)',
      subscriptionNoticeTitle: 'API Key & Billing Notice',
      subscriptionNoticeBody: 'Consumer chat subscriptions (ChatGPT Plus, Claude Pro, Gemini Advanced) do not automatically include developer API access. A separate API key and billing account are required. Local endpoints (Ollama) require a user-managed server or tunnel.',
      connectButton: 'Save Credentials',
      disconnectButton: 'Disconnect Provider',
      testConnectionButton: 'Test Connection',
      connectedBadge: 'Connected & Active',
      untestedBadge: 'Not Connected',
      statusEnabled: '100% Free Baseline',
      statusFree: 'Built-In',
      scanPreferencesTitle: 'Bookshelf Scan Routing & Consent',
      modeQuick: 'Quick Scan (Free processing only)',
      modeEnhanced: 'Enhanced Scan (Use connected AI when helpful)',
      enhancedDisabledNotice: 'Connect a vision-capable provider to enable Enhanced Scan',
      consentDisabledNotice: 'External-AI consent options are active when a vision-capable provider is connected.',
      askBeforeSendLabel: 'Ask before sending each shelf photograph to external AI',
      unresolvedOnlyLabel: 'Send only unresolved / low-confidence spines to AI',
      maxRequestsLabel: 'Maximum AI requests per Bookshelf Scan',
      savePreferencesButton: 'Save Preferences',
      usageLabel: 'Usage',
      privacyLabel: 'Privacy',
      configureCardButton: 'Configure Provider',
      updateCardButton: 'Update Key & Model',
    },
    search: {
      title: 'Search for a Book',
      subtitle: 'Search by title, author, or ISBN',
      inputPlaceholder: 'Enter book title, author, or ISBN...',
      minCharNotice: 'Type at least 2 characters to search',
      searching: 'Finding books...',
      noResultsTitle: 'No books found',
      noResultsSubtitle: 'Check your search spelling or try searching by ISBN.',
      providerDisabled: 'Online provider is currently unavailable',
      providerError: 'Failed to fetch results from catalog',
      retryButton: 'Try Again',
      resultsLabel: 'Books found',
      editionsAvailable: 'editions available',
      selectBook: 'Review book',
      viewEditions: 'View editions',
      hideEditions: 'Hide editions',
      noCover: 'No cover',
      unknownAuthor: 'Unknown author',
      unknownPublisher: 'Unknown publisher',
    },
    duplicateModal: {
      title: 'Already in your library',
      message: 'This edition is already on your bookshelf.',
      currentStatusLabel: 'Current Status',
      viewBookButton: 'View Book Details',
      closeButton: 'Close',
      possibleTitle: 'Is this the same book?',
      possibleMessage: 'Choose whether this is another edition of the same book or a different book.',
      sameBookButton: 'Same book, another edition',
      differentBookButton: 'A different book',
      noCover: 'No cover',
    },
    candidate: {
      confirmTitle: 'We found this book',
      isCorrectEdition: 'Is this the correct edition?',
      selectStatusLabel: 'Select Reading Status',
      addButton: 'Add to My Library',
      addingButton: 'Adding Book...',
      confidenceHigh: 'High Match',
      confidenceMedium: 'Medium Match',
      confidenceLow: 'Low Match',
      matchReasonsLabel: 'Match Evidence',
      tryAnotherScan: 'Try Another Scan',
      useThisCover: 'Use Scanned Cover',
      noCoverTitle: 'No cover is available for this edition.',
      noCoverMessage: 'Add a cover photo, or continue without one.',
      uploadCoverButton: 'Add cover photo',
      isbnLabel: 'ISBN',
    },
    status: {
      read: 'Read',
      reading: 'Reading',
      wantToRead: 'Want to Read',
      toBuy: 'To Buy',
    },
    sort: {
      recentlyAdded: 'Recently Added',
      titleAZ: 'Title (A–Z)',
      authorAZ: 'Author (A–Z)',
      publicationYear: 'Publication Year',
    },
    footer: {
      attribution: 'NU Digital Library · by Nazov Ventures',
    },
    share: {
      shareBookTitle: 'Share Book',
      shareLibraryTitle: 'Share Library',
      shareButton: 'Share',
      shareLibraryButton: 'Share Library',
      copyLinkButton: 'Copy Link',
      linkCopiedToast: 'Link copied to clipboard!',
      sharedFromOwnerPrefix: 'From {name}’s Library',
      ownerLibraryTitle: '{name}’s Library',
      privateLibraryNoticeTitle: 'This library is private',
      privateLibraryNoticeMessage: 'The owner has not made their library public.',
      shareMenuTitle: 'Share via',
      shareOnWhatsApp: 'WhatsApp',
      shareOnX: 'X (Twitter)',
      shareOnFacebook: 'Facebook',
      shareOnLinkedIn: 'LinkedIn',
      viewOwnerLibrary: 'View Full Library',
      backToOwnLibrary: 'Back to My Library',
      privateStateLabel: 'Private',
      sharedStateLabel: 'Shared',
      bookPrivateDescription: 'Only you can view this book. Sharing it creates a read-only public page with its cover and bibliographic details.',
      bookSharedDescription: 'Anyone with this link can view this book. Your private controls and personal information stay hidden.',
      libraryPrivateDescription: 'Your full library is private. Turn on library sharing from Profile Settings before copying a public link.',
      librarySharedDescription: 'Anyone with this link can view the books in your public library. Private account controls stay hidden.',
      enableBookButton: 'Share this book',
      stopSharingButton: 'Stop sharing',
      stopSharingConfirmTitle: 'Stop sharing this book?',
      stopSharingBookConfirmMessage: 'The public link will no longer open this book unless your full library is public.',
      stopSharingConfirmButton: 'Stop sharing book',
      cancelButton: 'Cancel',
      openSharingSettings: 'Open sharing settings',
      shareActionError: 'Sharing could not be updated. Please try again.',
      copyError: 'The link could not be copied. Please try again.',
      publicCollectionLabel: 'Shared library',
      sharedBookLabel: 'Shared book',
      publicLibraryContext: 'A read-only collection shared by {name}.',
      publicLibraryShareText: 'Explore {name}’s shared book library.',
      publicBookShareText: 'by {authors}',
      unknownAuthor: 'Unknown author',
      libraryMember: 'Library member',
      noCover: 'No cover',
      publicLibraryEmptyTitle: 'No books are shared yet',
      publicLibraryEmptyMessage: 'This public library does not currently contain any books.',
      publicLibraryNoResultsTitle: 'No shared books match',
      publicLibraryNoResultsMessage: 'Try a different search or filter.',
      publicBookUnavailableTitle: 'This shared book is unavailable',
      publicBookUnavailableMessage: 'The link may be invalid, expired, or no longer shared.',
      publicSearchLabel: 'Search shared books',
      loadingPublicLibrary: 'Loading shared library...',
      loadingPublicBook: 'Loading shared book...',
      publicLoadErrorTitle: 'This shared page could not be loaded',
      publicLoadErrorMessage: 'Please try again. No private information has been shown.',
      tryAgainButton: 'Try again',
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
      toggleLanguage: 'Dili değiştir',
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
      subtitle: 'Hesap kimliğinizi, arayüz dilinizi ve kütüphane görünürlüğünüzü yönetin.',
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
      loading: 'Profil ayarları yükleniyor...',
      identityTitle: 'Profil kimliği',
      identityDescription: 'Paylaşılan sayfalarda adınızın ve avatarınızın nasıl görüneceğini seçin.',
      displayNameDescription: 'Herkese açık bağlantılarda e-posta adresiniz yerine gösterilir.',
      emailLabel: 'Hesap e-postası',
      avatarAlt: 'Profil avatarı',
      languageDescription: 'Kütüphanenizin tamamında kullanılacak dili seçin.',
      sharingTitle: 'Kütüphane paylaşımı',
      sharingDescription: 'Siz açıkça herkese açana kadar kütüphaneniz gizli kalır.',
      libraryHealthTitle: 'Kütüphane Sağlığı',
      libraryHealthDescription: 'Kütüphanenizdeki olası tekrarları, baskıları ve metadata sorunlarını inceleyin.',
      openLibraryHealth: 'Kütüphane Sağlığını Aç',
      sharingPrivateSummary: 'Kütüphanenizin tamamını yalnızca siz görebilirsiniz.',
      sharingPublicSummary: 'Herkese açık bağlantıya sahip kişiler kütüphanenizdeki kitapları görebilir. Kişisel hesap kontrolleriniz asla gösterilmez.',
      shareLinkLabel: 'Herkese açık kütüphane bağlantısı',
      copyShareLink: 'Herkese açık bağlantıyı kopyala',
      linkCopied: 'Herkese açık bağlantı kopyalandı.',
      copyFailed: 'Bağlantı kopyalanamadı. Lütfen tekrar deneyin.',
      unsavedSharingNotice: 'Bu paylaşım ayarını uygulamak için değişiklikleri kaydedin.',
      stopSharingNotice: 'Kaydettiğinizde kütüphanenin tamamı gizli olacaktır. Tek tek paylaşılan kitap bağlantıları kendi paylaşım ayarlarını korur.',
      yourDataTitle: 'Verileriniz',
      exportLibraryDescription: 'Kişisel kütüphanenizin taşınabilir bir kopyasını indirin. Dışa aktarımlar yalnızca siz istediğinizde gizli olarak oluşturulur.',
      exportJsonDescription: 'JSON; tüm kütüphanenizi, Kategorileri, Puanı, Notları ve Alıntıları içerir.',
      exportCsvDescription: 'CSV, tam Not veya Alıntı metinlerini içermeyen elektronik tablo uyumlu bir özettir.',
      exportJsonButton: 'JSON Dışa Aktar',
      exportCsvButton: 'CSV Dışa Aktar',
      preparingExport: 'Dışa aktarım hazırlanıyor…',
      exportReady: 'Dışa aktarım hazır. İndirme başladı.',
      exportFailed: 'Kütüphane dışa aktarımı oluşturulamadı. Tekrar deneyin.',
      importLibraryTitle: 'Kütüphaneyi İçe Aktar',
      importLibraryDescription: 'NU Digital Library JSON yedeğini önizleyin; ardından yalnızca güvenle çözümlenen kayıtları içe aktarın.',
      importChooseFile: 'JSON yedeği seç',
      importReplaceFile: 'Başka dosya seç',
      importFileHelp: 'Yalnızca JSON dışa aktarım sürümü 1. En fazla 5 MB ve 1.000 kitap.',
      importPreviewButton: 'İçe aktarımı önizle',
      importPreviewing: 'Yedek kontrol ediliyor…',
      importBooksInFile: 'Dosyadaki kitaplar',
      importNewBooks: 'Yeni',
      importAlreadyPresent: 'Kütüphanede mevcut',
      importWillMerge: 'Birleştirilecek',
      importNeedsReview: 'İnceleme gerekli',
      importInvalid: 'Geçersiz',
      importReviewTitle: 'Otomatik aktarılmayacak öğeler',
      importReviewDescription: 'Belirsiz veya hatalı öğeler atlanır. Diğer güvenli öğeler yine içe aktarılabilir.',
      importSharedNotice: 'Yedekteki paylaşım bilgisi yalnızca bilgilendirme amaçlıdır. İçe aktarılan kitaplar ayrıca paylaşılmadıkça gizli kalır.',
      importConfirmButton: 'Yedeği içe aktar',
      importConfirmTitle: 'Bu yedek içe aktarılsın mı?',
      importConfirmDescription: 'Güvenli kayıtlar içe aktarılır veya birleştirilir. Mevcut sahip verileri korunur, inceleme gerekenler atlanır.',
      importCancelButton: 'İptal',
      importRunning: 'İçe aktarılıyor…',
      importComplete: 'İçe aktarım tamamlandı.',
      importPartial: 'İçe aktarım tamamlandı. Bazı öğeler inceleme veya doğrulama nedeniyle atlandı.',
      importResetButton: 'İçe aktarımı temizle',
      importUnsupportedFile: 'Bir NU Digital Library JSON yedeği seçin.',
      importInvalidJson: 'Bu dosya geçerli JSON değil.',
      importUnsupportedVersion: 'Bu yedek biçimi veya sürümü desteklenmiyor.',
      importFileTooLarge: 'Bu yedek 5 MB sınırını aşıyor.',
      importMalformed: 'Yedek yapısı geçersiz.',
      importAuthenticationRequired: 'Kütüphanenizi içe aktarmadan önce yeniden oturum açın.',
      importPreviewUnavailable: 'İçe aktarım önizlemesi kullanılamıyor. Tekrar deneyin.',
      importFailed: 'Kütüphane içe aktarımı başarısız oldu. Başarı kaydedilmedi.',
      accountSecurityTitle: 'Hesap ve güvenlik',
      accountSecurityDescription: 'E-posta ve şifreniz güvenli oturum açma hesabınız üzerinden yönetilir.',
      passwordAction: 'Şifreyi sıfırla',
      advancedTitle: 'Gelişmiş ayarlar',
      advancedDescription: 'Bağladığınız hizmetler için isteğe bağlı teknik kontroller.',
      providersTitle: 'Bağlı hizmetler',
      providersDescription: 'Yerleşik katalogları ve isteğe bağlı olarak bağladığınız hizmetleri yönetin.',
      configureProviders: 'Bağlı hizmetleri aç',
    },
    library: {
      title: 'Kütüphanem',
      subtitle: 'Kişisel dijital kitaplığınız',
      filterAll: 'Tüm Kitaplar',
      filterRead: 'Okundu',
      filterReading: 'Okunuyor',
      filterWantToRead: 'Okumak İstiyorum',
      filterToBuy: 'Satın Alınacak',
      addBookButton: 'Kitap Ekle',
      addBookTooltip: 'Kişisel kütüphanenize kitap ekleyin.',
      emptyTitle: 'Dijital kütüphaneniz henüz boş',
      emptySubtitle: 'Kişisel kitaplığınızı oluşturmaya başlamak için ilk kitabınızı ekleyin.',
      searchPlaceholder: 'Başlık veya yazara göre ara...',
      sortLabel: 'Sıralama',
      noResultsTitle: 'Aramanızla eşleşen kitap yok',
      noResultsSubtitle: 'Aramanızı veya filtrelerinizi ayarlamayı deneyin.',
      clearAllFilters: 'Tümünü temizle',
      clearSearch: 'Aramayı temizle',
      booksCount: 'kitap',
      selectButton: 'Seç',
      cancelSelectionButton: 'İptal',
      selectAllButton: 'Tümünü Seç',
      clearSelectionButton: 'Temizle',
      selectedCount: 'seçildi',
      organizeSelectedButton: 'Düzenle',
      bulkDeleteButton: 'Sil',
      bulkDeleteConfirmTitle: 'Seçilen Kitaplar Kaldırılsın mı?',
      bulkDeleteConfirmMessage: 'Seçilen kitaplar kişisel kütüphanenizden kaldırılacaktır. Kitap detayları genel katalogda korunur.',
      bulkDeleteConfirmCount: '{count} kitap seçildi',
      bulkDeleteSuccess: 'kitap kütüphanenizden kaldırıldı.',
      bulkDeleteError: 'Seçilen kitaplar kaldırılamadı.',
      noCoverFoundWarning: 'Bu baskı için sağlayıcı kapağı bulunamadı.',
      coverImportFailedTitle: 'Kapak Aktarımı Başarısız',
      coverImportFailedMessage: 'Kitap bilgileri alındı ancak kapak görseli indirilemedi.',
      retryCoverButton: 'Kapağı Tekrar Dene',
      useScannedCoverButton: 'Taranan Kapağı Kullan',
      addWithoutCoverButton: 'Kapaksız Ekle',
      didYouMeanPrefix: '',
      didYouMeanSuffix: ' mi demek istediniz?',
    },
    insights: {
      title: 'İstatistikler',
      subtitle: 'Eklediğiniz kitaplara göre kişisel kütüphanenizin anlaşılır bir görünümü.',
      backToLibrary: 'Kütüphaneme dön',
      totalBooks: 'Toplam kitap',
      read: 'Okundu',
      reading: 'Okunuyor',
      wantToRead: 'Okumak İstiyorum',
      toBuy: 'Satın Alınacak',
      averageRating: 'Ortalama puan',
      ratedBooks: '{count} puanlı kitap',
      ratedBooksSummary: '{rated} / {total} puanlı kitap',
      statusDistribution: 'Durum dağılımı',
      booksAddedOverTime: 'Zamana göre eklenen kitaplar',
      ratingDistribution: 'Puan dağılımı',
      topCategories: 'Öne çıkan kategoriler',
      topGenres: 'Öne çıkan türler',
      noRatingsYet: 'Henüz puan yok',
      noCategoriesYet: 'Henüz kişisel kategori yok',
      noGenresYet: 'Bu kitaplar için henüz tür bulunmuyor',
      emptyTitle: 'İstatistikleriniz burada görünecek',
      emptyDescription: 'Durum, puan, büyüme, kategori ve tür desenlerini görmek için birkaç kitap ekleyin.',
      addBook: 'İlk kitabınızı ekleyin',
      booksCount: 'kitap',
      privacyNote: 'İstatistikler yalnızca kütüphane verilerinize dayanır. Özel Notlar ve Alıntılar kullanılmaz; AI veya sağlayıcı analizi çalıştırılmaz.',
    },
    health: {
      title: 'Kütüphane Sağlığı',
      subtitle: 'Kütüphanenizdeki olası tekrarları, baskıları ve bilgi eksiklerini inceleyin.',
      navigation: 'Kütüphane Sağlığı',
      backToLibrary: 'Kütüphaneme dön',
      healthyTitle: 'Kütüphaneniz iyi görünüyor.',
      healthyDescription: 'İlginizi gerektiren tekrar veya baskı sorunu bulunmuyor.',
      itemsToReview: '{count} incelenecek öğe',
      scannedBooks: '{count} kitap kontrol edildi',
      possibleDuplicates: '{count} olası tekrar',
      editionDecisions: '{count} baskı kararı',
      all: 'Tümü',
      duplicates: 'Tekrarlar',
      editions: 'Baskılar',
      metadata: 'Kitap bilgileri',
      exactDuplicate: 'Kesin tekrar',
      possibleDuplicate: 'Olası tekrar eser',
      multipleEditions: 'Birden fazla baskı mevcut',
      metadataNeedsReview: 'Kitap bilgileri incelenmeli',
      exactDuplicateDescription: 'Aynı doğrulanmış kimlik kütüphanenizde birden fazla kez görünüyor.',
      possibleDuplicateDescription: 'Başlık ve birincil yazar eşleşiyor, ancak eser kayıtları farklı.',
      multipleEditionsDescription: 'Farklı baskılar geçerlidir ve tekrar hatası değildir.',
      metadataNeedsReviewDescription: 'Önemli baskı bilgileri eksik veya geçersiz.',
      exactMatch: 'Kesin eşleşme',
      possibleMatch: 'Olası eşleşme',
      differentEditions: 'Farklı baskılar',
      review: 'İncele',
      viewEditions: 'Baskıları gör',
      reviewBook: 'Kitabı incele',
      coverIssue: 'Kapak eksik veya zayıf',
      subtitleIssue: 'Alt başlık eksik',
      descriptionIssue: 'Açıklama eksik veya zayıf',
      authorIssue: 'Yazar eksik',
      isbnIssue: 'ISBN eksik',
      publisherIssue: 'Yayınevi eksik',
      yearIssue: 'Yayın yılı eksik',
      languageIssue: 'Dil eksik',
      genreIssue: 'Tür eksik',
      someFieldsRecoverable: 'Bazı alanlar Bilgileri İyileştir ile bulunabilir.',
      noAutomaticCleanup: 'Hiçbir şey otomatik olarak değiştirilmez. Her öğeyi inceleyip sonra karar verin.',
      ownerOnlyNote: 'Bu inceleme yalnızca sizin kütüphanenize özeldir.',
      noHealthFindings: 'Bu görünümle eşleşen bulgu yok.',
    },
    organization: {
      categoryLabel: 'Kategori',
      allCategories: 'Tüm kategoriler',
      genreLabel: 'Tür',
      allGenres: 'Tüm türler',
      manageCategories: 'Kategorileri yönet',
      manageCategoriesDescription: 'Kütüphanenizi düzenlemek için kişisel etiketler oluşturun ve yönetin.',
      manageCategoriesShort: 'Yönet',
      createCategory: 'Kategori oluştur',
      newCategoryPlaceholder: 'Kategori adı',
      emptyCategories: 'Henüz kategori yok.',
      renameCategory: 'Yeniden adlandır',
      deleteCategory: 'Sil',
      saveRename: 'Kaydet',
      cancel: 'İptal',
      usageCount: '{count} kitap',
      deleteConfirmTitle: 'Bu kategori silinsin mi?',
      deleteConfirmAssigned: 'Kategori {count} kitaptan kaldırılacak. Kitaplar kütüphanenizde kalır.',
      deleteConfirmEmpty: 'Kategori silinecek. Hiçbir kitap kaldırılmayacak.',
      deleteConfirmNamed: '"{name}" silinsin mi?',
      deleteConfirmAssignedOne: 'Bu kategori 1 kitaba atanmış. Kategori silinince bu kitaptaki etiket kaldırılır. Kitabın kendisi silinmez.',
      deleteConfirmAssignedMany: 'Bu kategori {count} kitaba atanmış. Kategori silinince bu kitaplardaki etiket kaldırılır. Kitapların kendisi silinmez.',
      deleteConfirmUnusedNamed: '"{name}" silinsin mi? Bu kategori hiçbir kitaba atanmamış.',
      confirmDelete: 'Kategoriyi sil',
      duplicateError: 'Bu adla bir kategori zaten var.',
      genericError: 'Kategori değişikliği kaydedilemedi.',
      categoriesForBook: 'Kategoriler',
      categoriesForBookDescription: 'Yalnızca kişisel kütüphanenizde görünen etiketler.',
      noAssignedCategories: 'Kategori atanmamış.',
      assignmentUpdated: 'Kategoriler güncellendi.',
      categoryRenamed: 'Kategori yeniden adlandırıldı.',
      categoryDeleted: 'Kategori silindi.',
      categoryRenameError: 'Kategori yeniden adlandırılamadı.',
      categoryDeleteError: 'Kategori silinemedi.',
      removeCategoryFromBook: '{category} kategorisini bu kitaptan kaldır',
      assignCategoryToBook: '{category} kategorisini bu kitaba ata',
      genresLabel: 'Türler',
      activeCategory: 'Kategori: {name}',
      activeGenre: 'Tür: {name}',
      clearFilter: '{name} filtresini temizle',
      bulkOrganizeTitle: 'Seçilen kitapları düzenle',
      bulkOrganizeDescription: 'Seçilen {count} kitaba tek bir kişisel Kategori veya okuma durumu değişikliği uygulayın.',
      chooseCategory: 'Kategori seçin',
      addCategoryToSelected: 'Kategori Ekle',
      removeCategoryFromSelected: 'Kategoriyi Kaldır',
      changeSelectedStatus: 'Durumu Değiştir',
      noCategoriesForBulk: 'Burada atama yapmadan önce Kategorileri Yönet bölümünden bir Kategori oluşturun.',
      bulkCategoryAdded: '{count} kitap {name} kategorisine eklendi.',
      bulkCategoryRemoved: '{count} kitap {name} kategorisinden kaldırıldı.',
      bulkCategoryAlreadyAdded: 'Bu kitaplar zaten {name} kategorisinde.',
      bulkCategoryAlreadyRemoved: 'Bu kitaplar {name} kategorisinde değil.',
      bulkStatusChanged: '{count} kitap {status} durumuna taşındı.',
      bulkStatusAlreadySet: 'Bu kitaplar zaten {status} durumunda.',
      bulkSelectionInvalid: 'Seçilen kitaplardan bazıları artık kullanılamıyor. Görünen kitapları yeniden seçin.',
      bulkMutationError: 'Seçilen kitaplar güncellenemedi. Tekrar deneyin.',
    },
    discovery: {
      filtersButton: 'Filtreler',
      activeFilterCount: '{count} etkin filtre',
      activeFiltersLabel: 'Etkin kütüphane filtreleri',
      ratingLabel: 'Puan',
      ratingAny: 'Tüm puanlar',
      ratingFive: '5 yıldız',
      ratingFourPlus: '4+ yıldız',
      ratingThreePlus: '3+ yıldız',
      ratingTwoPlus: '2+ yıldız',
      ratingOnePlus: '1+ yıldız',
      ratingUnrated: 'Puanlanmamış',
      activeRating: 'Puan: {rating}',
      hasNotes: 'Notu var',
      hasQuotes: 'Alıntısı var',
      clearRating: 'Puan filtresini temizle',
      clearNotes: 'Not filtresini temizle',
      clearQuotes: 'Alıntı filtresini temizle',
    },
    bookDetail: {
      myLibraryTitle: 'Kütüphanem',
      bookInformationTitle: 'Kitap Bilgileri',
      editionsAdditionalTitle: 'Baskılar ve ek bilgiler',
      editionCountLabel: '{count} baskı',
      sharingTitle: 'Paylaşım',
      advancedTitle: 'Gelişmiş',
      noCoverLabel: 'Kapak yok',
      unknownAuthorLabel: 'Bilinmeyen yazar',
      statusLabel: 'Okuma Durumu',
      addedToLibraryLabel: 'Kütüphaneye Eklendi',
      startedReadingLabel: 'Okunmaya Başlandı',
      addedToBuyListLabel: 'Satın Alma Listesine Eklendi',
      notSetLabel: 'Belirtilmedi',
      readDateLabel: 'Okunma tarihi',
      startDateEdit: 'Başlangıç tarihini düzenle',
      readDateEdit: 'Okunma tarihini düzenle',
      readDateSave: 'Kaydet',
      readDateCancel: 'İptal',
      publicationYearLabel: 'Yayın Yılı',
      publisherLabel: 'Yayınevi',
      isbnLabel: 'ISBN',
      languageLabel: 'Dil',
      subtitleLabel: 'Alt Başlık',
      coverLabel: 'Kapak',
      descriptionLabel: 'Açıklama',
      removeButton: 'Kütüphaneden Kaldır',
      removeConfirmTitle: 'Bu kitap kaldırılsın mı?',
      removeConfirmMessage: 'Bu kitap kişisel kütüphanenizden kaldırılacaktır. Kitap kaydı korunur.',
      removeConfirmButton: 'Kaldır',
      removeCancelButton: 'İptal',
      removeSuccess: 'Kitap kütüphanenizden kaldırıldı.',
      removeError: 'Kitap kaldırılamadı.',
      statusUpdateSuccess: 'Okuma durumu güncellendi.',
      statusUpdateError: 'Okuma durumu güncellenemedi.',
      startDateUpdateSuccess: 'Okunma başlangıç tarihi güncellendi.',
      startDateUpdateError: 'Okunma başlangıç tarihi güncellenemedi.',
      readDateUpdateSuccess: 'Okunma tarihi güncellendi.',
      readDateUpdateError: 'Okunma tarihi güncellenemedi.',
      notFound: 'Kitap kütüphanenizde bulunamadı.',
      backToLibrary: 'Kütüphaneye Dön',
      findMetadataButton: 'Kapak ve Bilgileri Bul',
      findMissingMetadataButton: 'Eksik Bilgileri Tamamla',
      improveMetadataButton: 'Bilgileri İyileştir',
      enrichError: 'Kitap bilgileri güncellenemedi.',
      enrichChecking: 'Kontrol ediliyor…',
      enrichUpdated: '{fields} güncellendi.',
      enrichNoImprovements: 'Güvenilir bir bilgi iyileştirmesi bulunamadı.',
      enrichUnavailable: 'Bilgi hizmetlerine şu anda ulaşılamıyor. Lütfen daha sonra tekrar deneyin.',
      genreCountLabel: '{count} tür',
      genreLabel: 'Tür',
      preferredEditionLabel: 'Tercih edilen baskı',
      setPreferredEdition: 'Tercih edilen baskı yap',
      preferredEditionUpdated: 'Tercih edilen baskı güncellendi.',
      preferredEditionUpdateError: 'Tercih edilen baskı güncellenemedi.',
    },
    personalBook: {
      title: 'Kişisel',
      privateDescription: 'Puanınız, notlarınız ve alıntılarınız gizlidir; paylaşılan bağlantılara asla eklenmez.',
      ratingLabel: 'Puanım',
      setRating: 'Puanı 5 üzerinden {rating} olarak ayarla',
      clearRating: 'Puanı temizle',
      notesTitle: 'Notlar',
      quotesTitle: 'Alıntılar',
      noteLabel: 'Not',
      quoteLabel: 'Alıntı',
      locationLabel: 'Konum (isteğe bağlı)',
      notePlaceholder: 'Gizli bir not yazın…',
      quotePlaceholder: 'Gizli bir alıntı kaydedin…',
      locationPlaceholder: 'Sayfa, bölüm veya kısım',
      addNote: 'Not ekle',
      addQuote: 'Alıntı ekle',
      emptyNotes: 'Henüz not yok.',
      emptyQuotes: 'Henüz alıntı yok.',
      editNote: 'Notu düzenle',
      deleteNote: 'Notu sil',
      editQuote: 'Alıntıyı düzenle',
      deleteQuote: 'Alıntıyı sil',
      edit: 'Düzenle',
      delete: 'Sil',
      save: 'Kaydet',
      cancel: 'İptal',
      confirmDeleteTitle: 'Bu gizli öğe silinsin mi?',
      confirmDelete: 'Sil',
      genericError: 'Kişisel değişiklik kaydedilemedi.',
    },
    addBook: {
      title: 'Kitap Ekle',
      subtitle: 'Kişisel kütüphanenize manuel olarak bir kitap ekleyin.',
      titleLabel: 'Kitap Başlığı',
      titlePlaceholder: 'Kitap başlığını girin',
      authorLabel: 'Yazar',
      authorPlaceholder: 'Yazar adını girin',
      statusLabel: 'Okuma Durumu',
      publicationYearLabel: 'Yayın Yılı',
      publicationYearPlaceholder: 'ör. 2024',
      coverLabel: 'Kapak Görseli',
      coverUploadButton: 'Kapak Yükle',
      coverRemoveButton: 'Kaldır',
      coverFormatHint: 'JPEG, PNG veya WebP. Maksimum 5 MB.',
      submitButton: 'Kütüphaneye Ekle',
      submittingButton: 'Ekleniyor...',
      successMessage: 'Kitap kütüphanenize eklendi!',
      errorMessage: 'Bu kitap eklenemedi. Lütfen tekrar deneyin.',
      unsupportedFormat: 'Bu görsel biçimi işlenemedi. Başka bir görsel seçin veya kitabı kapaksız ekleyin.',
      imageTooLarge: 'Kapak görseli çok büyük. Lütfen daha küçük bir görsel seçin.',
      validationTitleRequired: 'Kitap başlığı zorunludur.',
      validationAuthorRequired: 'Yazar adı zorunludur.',
      requiredDetailsTitle: 'Kitap bilgileri',
      optionalDetailsTitle: 'İsteğe bağlı bilgiler',
      isbnLabel: 'ISBN (isteğe bağlı)',
      isbnPlaceholder: 'ör. 9786256896246',
      preservedIsbn: 'Taranan ISBN',
      removeCoverLabel: 'Kapağı kaldır',
    },
    addHub: {
      title: 'Kitap Ekle',
      description: 'Bir veya birden fazla kitap eklemek için en hızlı yolu seçin.',
      scanBarcodeTitle: 'Barkod Tara',
      scanBarcodeDesc: 'Kameranızı kitabın arkasındaki ISBN barkoduna doğrultun.',
      scanBarcodeBadge: 'En Hızlı',
      scanCoverTitle: 'Kitap Kapağı Tara',
      scanCoverDesc: 'Kitabı tanımlamak için ön kapak fotoğrafı çekin veya yükleyin.',
      scanBookshelfTitle: 'Kitaplık Rafı Tara',
      scanBookshelfDesc: 'Bir raf dolusu kitabın fotoğrafını çekerek birden fazla kitabı tek seferde tanımlayın ve ekleyin.',
      scanBookshelfBadge: 'Toplu Ekle',
      searchTitle: 'Kitap Ara',
      searchDesc: 'Başlık, yazar veya ISBN ile kitap bulun.',
      manualTitle: 'Manuel Girin',
      manualDesc: 'Otomatik tanımlama yapılamadığında başlık ve yazar bilgilerini elle girin.',
      manualBadge: 'Yedek',
      privacyNotice: 'Kamera akışları ve taramalar tarayıcınızda yerel olarak işlenir. Görseller asla kamuya açık paylaşılmaz.',
      primaryMethodsTitle: 'Hızlı ekleme yolları',
      otherMethodsTitle: 'Diğer yollar',
      scanBarcodeAction: 'Şimdi tara',
      scanBookshelfAction: 'Birden fazla kitap ekle',
      searchAction: 'Ara',
      scanCoverAction: 'Fotoğraf seç',
      manualAction: 'Bilgileri gir',
    },
    barcodeScan: {
      title: 'Barkod Tara',
      instruction: 'ISBN barkodunu çerçevenin içine hizalayın',
      startCamera: 'Kamerayı Başlat',
      stopCamera: 'Kamerayı Durdur',
      permissionDenied: 'Kamera Erişimi Engellendi',
      permissionInstruction: 'Barkod taramak için lütfen tarayıcı ayarlarınızdan kamera izni verin.',
      cameraUnavailable: 'Kamera cihazı bulunamadı',
      flipCamera: 'Kamerayı Değiştir',
      torch: 'Flaş',
      uploadImage: 'Barkod Görseli Yükle',
      manualIsbnInput: 'ISBN’yi Manuel Girin',
      invalidIsbn: 'Geçersiz ISBN kontrol rakamı veya uzunluk',
      scanning: 'ISBN aranıyor...',
      noResultTitle: 'Barkod başarıyla okundu ancak bu baskı bağlı kataloglarda bulunamadı.',
      noResultInstruction: 'Kapağı tarayabilir, başlıkla arayabilir veya bu ISBN’yi koruyarak kitabı ekleyebilirsiniz.',
      btnScanCover: 'Kapağı Tara',
      btnAddWithIsbn: 'Bu ISBN ile Ekle',
      btnSearchTitle: 'Başlıkla veya Yazarla Ara',
      btnTryAnother: 'Başka Bir Barkod Tara',
      guidanceAlign: 'Barkodu geniş çerçevenin içine hizalayın',
      guidanceHold: 'Kamerayı sabit tutun',
      guidanceDistance: 'Telefonu biraz uzaklaştırın ve beyaz kenarları dahil edin',
      guidanceLighting: 'Yansımayı azaltın veya ışığı ayarlayın',
      scannedIsbn: 'Taranan ISBN',
      unrecognizedTitle: 'Bu bir kitap ISBN’si değil',
      unrecognizedInstruction: 'Başka bir barkod deneyin, başlık veya yazarla arayın ya da kitabı elle girin.',
      chooseFile: 'Barkod görseli seç',
      searchButtonLabel: 'ISBN’yi ara',
      zoomLabel: 'Kamera yakınlaştırma',
    },
    coverScan: {
      title: 'Kitap Kapağı Tara',
      instruction: 'Ön kapağın net bir fotoğrafını çekin veya bir görsel yükleyin',
      takePhoto: 'Fotoğraf Çek',
      uploadCover: 'Kapak Görseli Yükle',
      analyzing: 'Kapak okunuyor...',
      extractingText: 'Kitap tanımlanıyor...',
      ocrReviewTitle: 'Bilgileri kontrol edin',
      ocrReviewSubtitle: 'Kitabı bulmadan önce başlık veya yazarı düzeltin.',
      editTitleLabel: 'Kitap başlığı',
      editAuthorLabel: 'Yazar',
      searchCandidatesButton: 'Eşleşen Kitapları Bul',
      retake: 'Yeniden Çek',
      noTextFound: 'Kapak görselinden net bir metin okunamadı. Lütfen aramak istediğiniz başlığı girin.',
      titlePlaceholder: 'Kitap başlığı',
      authorPlaceholder: 'Yazar adı',
      noCoverTitle: 'Bu sonuçta kapak yok',
      noCoverMessage: 'Başka bir sonuç seçin veya ön kapak fotoğrafı ekleyin.',
      findAnotherCover: 'Başka sonuç bul',
      scanFrontCover: 'Kapak fotoğrafı çek',
      uploadFrontCover: 'Kapak fotoğrafı yükle',
      barcodeLinked: 'Taranan ISBN kullanılıyor',
      stopUsingBarcode: 'Yalnızca kapağı kullan',
      selectMatch: 'Eşleşen kitabı seçin',
      noCover: 'Kapak yok',
      unknownAuthor: 'Bilinmeyen yazar',
      unknownPublisher: 'Bilinmeyen yayınevi',
      selectButton: 'Seç',
    },
    bookshelfScan: {
      title: 'Kitaplık Rafı Tara',
      instruction: 'Birden fazla kitabı tek seferde tanımlamak için bir kitaplık sırasının fotoğrafını çekin.',
      guidanceTitle: 'Fotoğraf Çekim Rehberi',
      guidanceRow: 'Her seferinde tek bir kitap raf sırasının fotoğrafını çekin',
      guidanceParallel: 'Telefonu kitaplara paralel tutun',
      guidanceHeight: 'Kitap sırtlarının tam yüksekliğini kareye dahil edin',
      guidanceLighting: 'Parlama ve ağır gölgelerden kaçının',
      guidanceDistance: 'Başlıklar okunabilecek kadar yakınlaşın',
      btnStartScan: 'Kitaplık Taramasını Başlat',
      btnUploadGallery: 'Raf Fotoğrafı Yükle',
      btnRetake: 'Yeniden Çek',
      stagePreparing: 'Görsel hazırlanıyor...',
      stageDetecting: 'Kitap sırtları tespit ediliyor...',
      stageReading: 'Sırt metinleri okunuyor...',
      stageMatching: 'Katalog eşleşmeleri bulunuyor...',
      stageReady: 'İncelemeye Hazır',
      unfinishedSessionNotice: 'Tamamlanmamış bir kitaplık taramanız var.',
      btnContinueSession: 'Taramaya Devam Et',
      btnDiscardSession: 'Vazgeç',
      reviewTitle: 'Tespit Edilen Kitapları İnceleyin',
      reviewSubtitle: 'Tespit edilen kitap sırtlarını inceleyin ve toplu eklenecek kitapları seçin.',
      statusReadyToAdd: 'Eklemeye Hazır',
      statusNeedsReview: 'İnceleme Gerekli',
      statusAlreadyInLibrary: 'Zaten Kütüphanede',
      statusMultipleMatches: 'Birden Fazla Eşleşme',
      statusUnresolved: 'Tanımlanamadı',
      btnSelectAll: 'Yüksek Güvenilirlikleri Seç',
      btnDeselectAll: 'Seçimi Temizle',
      btnBatchAdd: 'Seçili Kitapları Ekle',
      btnBatchStatus: 'Okuma Durumunu Ayarla',
      btnEnhanceWithAi: 'Gelişmiş taramayı kullan',
      enhancingWithAi: 'Kitaplar bulunuyor...',
      btnAdjustSpine: 'Kitap Sırtını Düzenle',
      btnSplitSpine: 'Bölgeyi Böl',
      btnMergeSpine: 'Bölgeyi Birleştir',
      btnDeleteSpine: 'Bölgeyi Kaldır',
      btnAddManualSpine: 'Eksik Kitap Ekle',
      batchAddSuccess: 'kitap kütüphanenize eklendi!',
      batchAddPartial: 'kitap eklendi, mükerrer kitaplar atlandı.',
      noSpinesDetected: 'Fotoğrafta kitap sırtı tespit edilemedi. Başka bir fotoğraf deneyin.',
      scanModesTitle: 'Tarama yöntemini seçin',
      enhancedDescription: 'Raf fotoğrafında daha fazla kitap bulmak için bağlı görsel hizmetinizi kullanın.',
      quickDescription: 'Raf fotoğrafını bu cihazda tarayın.',
      recommended: 'Önerilen',
      reviewSummary: 'İnceleme özeti',
      readyLabel: 'Hazır',
      coverRequiredLabel: 'Kapak gerekli',
      needsReviewLabel: 'İnceleme gerekli',
      resolveIssues: 'Sorunları incele',
      addSelected: 'Seçili kitapları ekle',
      fallbackTitle: 'Tüm kitaplar tanımlanamadı mı?',
      fallbackDescription: 'Başka bir ekleme yöntemi kullanın veya bu kitabı gruptan çıkarın.',
      privacyTitle: 'Gelişmiş tarama için fotoğraf paylaşılsın mı?',
      privacyMessage: 'Seçtiğiniz raf fotoğrafı bu tarama için bağlı görsel hizmetinize gönderilecektir.',
      privacyConfirm: 'Fotoğrafı paylaş ve tara',
      confirmTitle: 'Seçili kitaplar eklensin mi?',
      selectedBooks: 'Seçili kitaplar',
      confirmMessage: 'Yalnızca burada gösterilen seçili kitaplar eklenir. Kütüphanenizde olan kitapların durumu korunur.',
      confirmButton: 'Onayla ve ekle',
      resultsTitle: 'Kitaplık sonuçları',
      addedLabel: 'Eklendi',
      existingLabel: 'Zaten kütüphanede',
      failedLabel: 'Eklenemedi',
    },
    providersSettings: {
      title: 'Yapay Zeka ve Veri Sağlayıcıları',
      subtitle: 'Yerleşik ücretsiz sağlayıcıları yönetin ve kendi yapay zeka aboneliğinizi bağlayın.',
      freeGroupTitle: 'Ücretsiz & Yerleşik Sağlayıcılar',
      connectedGroupTitle: 'Kendi Yapay Zeka Sağlayıcını Bağla (BYOP)',
      subscriptionNoticeTitle: 'API Anahtarı ve Faturalandırma Uyarısı',
      subscriptionNoticeBody: 'Tüketici sohbet abonelikleri (ChatGPT Plus, Claude Pro, Gemini Advanced) otomatik olarak API erişimi içermez. Ayrı bir API anahtarı ve faturalandırma hesabı gereklidir. Yerel modeller (Ollama) kullanıcı tarafından yönetilen bir sunucu gerektirir.',
      connectButton: 'Kimlik Bilgilerini Kaydet',
      disconnectButton: 'Sağlayıcı Bağlantısını Kes',
      testConnectionButton: 'Bağlantıyı Test Et',
      connectedBadge: 'Bağlı & Aktif',
      untestedBadge: 'Bağlı Değil',
      statusEnabled: '%100 Ücretsiz Başlangıç',
      statusFree: 'Yerleşik',
      scanPreferencesTitle: 'Kitaplık Taraması Yönlendirme ve Rıza',
      modeQuick: 'Hızlı Tarama (Yalnızca ücretsiz yerel işlem)',
      modeEnhanced: 'Gelişmiş Tarama (Faydalı olduğunda bağlı AI kullan)',
      enhancedDisabledNotice: 'Gelişmiş Tarama için görsel destekli bir yapay zeka sağlayıcısı bağlayın',
      consentDisabledNotice: 'Harici AI izin seçenekleri görsel destekli bir sağlayıcı bağlandığında aktif olur.',
      askBeforeSendLabel: 'Fotoğrafı harici AI sağlayıcısına göndermeden önce sor',
      unresolvedOnlyLabel: 'Sadece çözülemeyen / düşük güvenilirlikteki kitapları AIye gönder',
      maxRequestsLabel: 'Kitaplık taraması başına maksimum AI isteği',
      savePreferencesButton: 'Tercihleri Kaydet',
      usageLabel: 'Kullanım',
      privacyLabel: 'Gizlilik',
      configureCardButton: 'Sağlayıcıyı Yapılandır',
      updateCardButton: 'Anahtar ve Modeli Güncelle',
    },
    search: {
      title: 'Kitap Ara',
      subtitle: 'Başlık, yazar veya ISBN ile arayın',
      inputPlaceholder: 'Kitap başlığı, yazar veya ISBN girin...',
      minCharNotice: 'Aramak için en az 2 karakter girin',
      searching: 'Kitaplar bulunuyor...',
      noResultsTitle: 'Kitap bulunamadı',
      noResultsSubtitle: 'Arama yazımını kontrol edin veya ISBN ile aramayı deneyin.',
      providerDisabled: 'Çevrimiçi veritabanı şu an kullanılamıyor',
      providerError: 'Katalogdan sonuç alınamadı',
      retryButton: 'Tekrar Dene',
      resultsLabel: 'Bulunan kitaplar',
      editionsAvailable: 'baskı mevcut',
      selectBook: 'Kitabı incele',
      viewEditions: 'Baskıları göster',
      hideEditions: 'Baskıları gizle',
      noCover: 'Kapak yok',
      unknownAuthor: 'Bilinmeyen yazar',
      unknownPublisher: 'Bilinmeyen yayınevi',
    },
    duplicateModal: {
      title: 'Zaten kütüphanenizde',
      message: 'Bu kitap baskısı zaten kitaplığınızda mevcut.',
      currentStatusLabel: 'Mevcut Durum',
      viewBookButton: 'Kitap Detaylarını Gör',
      closeButton: 'Kapat',
      possibleTitle: 'Bu aynı kitap mı?',
      possibleMessage: 'Bunun aynı kitabın başka bir baskısı mı, yoksa farklı bir kitap mı olduğunu seçin.',
      sameBookButton: 'Aynı kitap, başka baskı',
      differentBookButton: 'Farklı bir kitap',
      noCover: 'Kapak yok',
    },
    candidate: {
      confirmTitle: 'Bu kitabı bulduk',
      isCorrectEdition: 'Doğru kitap baskısı bu mu?',
      selectStatusLabel: 'Okuma Durumunu Seçin',
      addButton: 'Kütüphaneme Ekle',
      addingButton: 'Kitap Ekleniyor...',
      confidenceHigh: 'Yüksek Eşleşme',
      confidenceMedium: 'Orta Eşleşme',
      confidenceLow: 'Düşük Eşleşme',
      matchReasonsLabel: 'Eşleşme Kanıtı',
      tryAnotherScan: 'Başka Bir Tarama Dene',
      useThisCover: 'Taranan Kapağı Kullan',
      noCoverTitle: 'Bu baskı için kapak bulunamadı.',
      noCoverMessage: 'Kapak fotoğrafı ekleyin veya kapaksız devam edin.',
      uploadCoverButton: 'Kapak fotoğrafı ekle',
      isbnLabel: 'ISBN',
    },
    status: {
      read: 'Okundu',
      reading: 'Okunuyor',
      wantToRead: 'Okumak İstiyorum',
      toBuy: 'Satın Alınacak',
    },
    sort: {
      recentlyAdded: 'Son Eklenenler',
      titleAZ: 'Başlık (A–Z)',
      authorAZ: 'Yazar (A–Z)',
      publicationYear: 'Yayın Yılı',
    },
    footer: {
      attribution: 'NU Digital Library · by Nazov Ventures',
    },
    share: {
      shareBookTitle: 'Kitabı Paylaş',
      shareLibraryTitle: 'Kütüphaneyi Paylaş',
      shareButton: 'Paylaş',
      shareLibraryButton: 'Kütüphaneyi Paylaş',
      copyLinkButton: 'Bağlantıyı Kopyala',
      linkCopiedToast: 'Bağlantı panoya kopyalandı!',
      sharedFromOwnerPrefix: '{name} kullanıcısının Kütüphanesinden',
      ownerLibraryTitle: '{name} kullanıcısının Kütüphanesi',
      privateLibraryNoticeTitle: 'Bu kütüphane gizli',
      privateLibraryNoticeMessage: 'Kütüphane sahibi kütüphanesini herkese açık yapmamış.',
      shareMenuTitle: 'Şununla paylaş',
      shareOnWhatsApp: 'WhatsApp',
      shareOnX: 'X (Twitter)',
      shareOnFacebook: 'Facebook',
      shareOnLinkedIn: 'LinkedIn',
      viewOwnerLibrary: 'Tüm Kütüphaneyi Görüntüle',
      backToOwnLibrary: 'Kütüphaneme Dön',
      privateStateLabel: 'Gizli',
      sharedStateLabel: 'Paylaşılıyor',
      bookPrivateDescription: 'Bu kitabı yalnızca siz görebilirsiniz. Paylaşmak; kapak ve bibliyografik bilgileri içeren salt okunur bir sayfa oluşturur.',
      bookSharedDescription: 'Bu bağlantıya sahip herkes kitabı görebilir. Özel kontrolleriniz ve kişisel bilgileriniz gizli kalır.',
      libraryPrivateDescription: 'Kütüphanenizin tamamı gizli. Herkese açık bağlantıyı kopyalamadan önce Profil Ayarlarından kütüphane paylaşımını açın.',
      librarySharedDescription: 'Bu bağlantıya sahip herkes herkese açık kütüphanenizdeki kitapları görebilir. Özel hesap kontrolleriniz gizli kalır.',
      enableBookButton: 'Bu kitabı paylaş',
      stopSharingButton: 'Paylaşımı durdur',
      stopSharingConfirmTitle: 'Bu kitabın paylaşımı durdurulsun mu?',
      stopSharingBookConfirmMessage: 'Kütüphanenizin tamamı herkese açık değilse bu bağlantı artık kitabı açmayacaktır.',
      stopSharingConfirmButton: 'Kitap paylaşımını durdur',
      cancelButton: 'İptal',
      openSharingSettings: 'Paylaşım ayarlarını aç',
      shareActionError: 'Paylaşım güncellenemedi. Lütfen tekrar deneyin.',
      copyError: 'Bağlantı kopyalanamadı. Lütfen tekrar deneyin.',
      publicCollectionLabel: 'Paylaşılan kütüphane',
      sharedBookLabel: 'Paylaşılan kitap',
      publicLibraryContext: '{name} tarafından paylaşılan salt okunur koleksiyon.',
      publicLibraryShareText: '{name} kullanıcısının paylaşılan kitap kütüphanesini keşfedin.',
      publicBookShareText: 'Yazar: {authors}',
      unknownAuthor: 'Bilinmeyen yazar',
      libraryMember: 'Kütüphane üyesi',
      noCover: 'Kapak yok',
      publicLibraryEmptyTitle: 'Henüz paylaşılan kitap yok',
      publicLibraryEmptyMessage: 'Bu herkese açık kütüphanede şu anda kitap bulunmuyor.',
      publicLibraryNoResultsTitle: 'Eşleşen paylaşılan kitap yok',
      publicLibraryNoResultsMessage: 'Farklı bir arama veya filtre deneyin.',
      publicBookUnavailableTitle: 'Bu paylaşılan kitap kullanılamıyor',
      publicBookUnavailableMessage: 'Bağlantı geçersiz, süresi dolmuş veya artık paylaşılmıyor olabilir.',
      publicSearchLabel: 'Paylaşılan kitaplarda ara',
      loadingPublicLibrary: 'Paylaşılan kütüphane yükleniyor...',
      loadingPublicBook: 'Paylaşılan kitap yükleniyor...',
      publicLoadErrorTitle: 'Bu paylaşılan sayfa yüklenemedi',
      publicLoadErrorMessage: 'Lütfen tekrar deneyin. Hiçbir özel bilgi gösterilmedi.',
      tryAgainButton: 'Tekrar dene',
    },
  },
};

export function getDictionary(locale: Locale = DEFAULT_LOCALE): Dictionary {
  return dictionaries[locale] || dictionaries[DEFAULT_LOCALE];
}

export function formatBookCount(count: number, locale: Locale): string {
  if (locale === 'tr') {
    return `${count} kitap`;
  }
  return `${count} ${count === 1 ? 'book' : 'books'}`;
}
