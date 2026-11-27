import type { ResellerOrderState, ResellerShortagePolicy } from '@misebako/sdk/schemas'

export interface HelpFaqItem {
  id: string
  topic: string
  question: string
  answer: string
}

export interface NorenMessages {
  nav: {
    skip: string
    navLabel: string
    home: string
    products: string
    help: string
    about: string
    privacy: string
    orders: string
    account: string
    signIn: string
    cart: string
    region: string
    close: string
  }
  account: {
    title: string
    subtitle: string
    signedInAs: string
    mainAccountLinked: string
    guestOnlyBadge: string
    walletBalanceLabel: string
    walletManageHint: string
    sessionsTitle: string
    sessionsSubtitle: string
    sessionsEmpty: string
    currentDevice: string
    otherDevice: string
    signedInAt: string
    expiresAt: string
    revoke: string
    revokeConfirm: string
    cancel: string
    revokeOthers: string
    revokeAll: string
    revokeAllTitle: string
    revokeAllHint: string
    revokeAllConfirm: string
    revokedOne: string
    revokedOthers: (count: number) => string
    refresh: string
    recentOrdersTitle: string
    recentOrdersHint: string
    forgetRecentOrders: string
    openOrders: string
    openCart: string
  }
  appearance: {
    title: string
    auto: string
    light: string
    dark: string
  }
  region: {
    title: string
    language: string
    currency: string
    back: string
    search: string
    searchCurrency: string
    noLanguage: string
    noCurrency: string
    missingFx: string
    missingRate: (currency: string, base: string) => string
  }
  storefront: {
    ordersNav: string
    searchPlaceholder: string
    searchAction: string
    allCategories: string
    categories: string
    viewAll: string
    featured: string
    emptyFeatured: string
    heroEyebrow: string
    heroTitle: string
    heroHighlight: string
    heroSubtitle: string
    heroBullets: Array<{ strong: string; detail: string }>
    heroSecondaryCta: string
    heroPanelTitle: string
    inStock: string
    stockRemaining: string
    backorder: string
    outOfStock: string
    dynamicPriceLabel: string
    stalePriceLabel: string
    compareAtSave: string
    buyNow: string
    viewDetails: string
    emptyCatalog: string
    noSearchMatches: string
    clearFilters: string
    supportLabel: string
    announcementLabel: string
    itemCount: (count: number) => string
    sortLabel: string
    sortFeatured: string
    sortPriceAsc: string
    sortPriceDesc: string
    inStockOnly: string
    homeGuidesHeading: string
    allGuides: string
    readMore: string
    featuredBadge: string
    updatedOn: (date: string) => string
    relatedGuidesHeading: string
    articlesSectionHeading: string
    quickFaqHeading: string
    priceValidUntil: (time: string) => string
  }
  unavailable: {
    suspendedTitle: string
    suspendedBody: string
    disabledTitle: string
    disabledBody: string
    unconfiguredTitle: string
    unconfiguredBody: string
    errorTitle: string
    errorBody: string
    retry: string
  }
  product: {
    backToStore: string
    backToProducts: string
    variant: string
    purchaseModeLabel: string
    productDetails: string
    quantity: string
    subtotal: string
    holdAmount: string
    total: string
    savings: string
    purchaseMode: string
    fulfillmentMode: {
      REDEEM_CODE: string
      DIRECT: string
      MANUAL: string
    }
    optionalEmailLabel: string
    optionalEmailHint: string
    proceedToCheckout: string
    checkoutNow: string
    configureAndQuote: string
    addToCart: string
    addConfiguredToCart: string
    addedToCart: string
    inCart: (count: number) => string
    cartLimit: (max: number) => string
    checkoutRedirecting: string
    checkoutError: string
    requiredFieldError: string
    detailsHeading: string
    stockAvailable: string
    stockUnlimited: string
    outOfStock: string
    stalePriceNotice: string
    quotingStatus: string
    quoteDeclined: string
    quoteExpired: string
    reQuote: string
    getQuote: string
    cancelQuote: string
    quoteValidUntil: (time: string) => string
    quoteCountdown: (mins: number, secs: number) => string
    credentialPrivacyNote: string
    backorderBadge: string
    targetAccount: string
    eligibility: string
    stepRange: (min: string, max: string, step: string) => string
    invalidStep: string
    toggleSecret: string
  }
  gallery: {
    title: string
    view: (index: number) => string
    previous: string
    next: string
  }
  cart: {
    title: string
    items: string
    configuredItemsHeading: string
    fixedItemsHeading: string
    summary: string
    selectAll: string
    select: (title: string) => string
    empty: string
    emptyHint: string
    browse: string
    remove: string
    reQuote: string
    expiredBadge: string
    validUntilLabel: (time: string) => string
    total: string
    full: string
    unavailable: string
    checkout: string
    checkoutBusy: string
    maxStockHint: (max: number) => string
    shortagePolicyLabel: string
    policyRefund: string
    policyWait: string
    promoCodeLabel: string
    promoPlaceholder: string
    applyPromo: string
    clearPromo: string
    checkingPromo: string
    validPromo: string
    promoApplied: (code: string) => string
    promoDiscountLabel: string
    count: (count: number) => string
    referralCodeLabel: string
    referralPlaceholder: string
    referralAppliedNote: (code: string) => string
  }
  help: {
    title: string
    subtitle: string
    searchPlaceholder: string
    allTopics: string
    noMatches: string
    clearSearch: string
    contactTitle: string
    contactHint: string
    openOrders: string
    faqs: HelpFaqItem[]
  }
  about: {
    title: string
    subtitle: string
    highlights: Array<{ title: string; body: string }>
    contactHeading: string
    contactBody: string
  }
  privacy: {
    title: string
    subtitle: string
    sections: Array<{ title: string; body: string }>
    contactHeading: string
  }
  footer: {
    shop: string
    resources: string
    support: string
    aboutUs: string
    helpCenter: string
    privacy: string
    description: string
  }
  notFound: {
    title: string
    description: string
    backHome: string
  }
  orders: {
    title: string
    backToStore: string
    signInTitle: string
    signInSubtitle: string
    emailLabel: string
    emailPlaceholder: string
    sendCode: string
    sendingCode: string
    codeSentToast: string
    codeLabel: string
    verifyCode: string
    verifyingCode: string
    resendCode: string
    resendIn: (sec: number) => string
    startOver: string
    signedInAs: string
    walletBalanceLabel: string
    signOut: string
    emptyOrders: string
    noOrdersMatch: string
    filterLabel: string
    allStatuses: string
    openStatuses: string
    clearFilter: string
    browse: string
    searchOrderPlaceholder: string
    searchOrderAction: string
    clearSearch: string
    orderNumber: string
    copyOrderId: string
    orderIdCopied: string
    buyAgain: string
    productLabel: string
    statusColumn: string
    amountColumn: string
    actionsColumn: string
    viewOrder: string
    statusLabel: Record<ResellerOrderState, string>
    fulfillmentModeLabel: string
    policyLabel: string
    policyValue: Record<ResellerShortagePolicy, string>
    deadlineLabel: string
    cartLabelTag: string
    accountMaskTag: string
    pollingLiveLabel: string
    refundRequested: string
    refundApproved: string
    refundNotice: string
    refundDeclinedNotice: string
    priceChangedNotice: string
    reQuoteProduct: string
    actionError: string
    loadError: string
    retryLoad: string
    reasonLabels: Record<string, string>
    unknownReason: string
    quantityLabel: string
    totalPaidLabel: string
    createdAtLabel: string
    deliveriesTitle: string
    deliveriesEmpty: string
    deliveriesPending: string
    reveal: string
    copyCode: string
    copied: string
    copyAllCodes: string
    copiedAllCodes: string
    downloadCodes: string
    recentOnDeviceTitle: string
    recentOnDeviceHint: string
    forgetDeviceOrders: string
    promoCodeLabel: string
    originalTotalLabel: string
    discountLabel: string
    partialRefundedLabel: string
    needsInputTitle: string
    needsInputLabel: string
    needsInputNote: string
    needsInputSubmit: string
    needsInputSuccess: string
    needsInputBadge: string
    cancelOrder: string
    cancelOrderWarning: string
    cancelOrderConfirm: string
    cancelRequestedBadge: string
    keepOrder: string
    requestRefund: string
    requestRefundWarning: string
    requestRefundConfirm: string
    submittingLabel: string
    exchangingGrant: string
    exchangeFailed: string
    authFailed: string
    invalidOtpLength: string
    botCheckRequired: string
    orderCount: (count: number) => string
  }
  botCheck: {
    failed: string
    unavailable: string
    retry: string
    reload: string
  }
  phone: {
    sectionTitle: string
    verifiedBadge: string
    unverifiedBadge: string
    currentPhone: string
    bindButton: string
    rebindButton: string
    verifyEmailFirstHint: string
    verifyEmailFirstButton: string
    unavailableNotice: string
    modalBindTitle: string
    modalRebindTitle: string
    rebindStep1Title: string
    rebindStep1Desc: (mask: string) => string
    oldPhoneLostHint: string
    rebindStep2Title: string
    rebindStep2Desc: string
    callingCodeLabel: string
    phoneNumberLabel: string
    phoneNumberPlaceholder: string
    codeLabel: string
    sendCode: string
    resendIn: (sec: number) => string
    verifyAndBind: string
    verifyOldContinue: string
    verifyAndRebind: string
    codeSentHint: (mask: string) => string
    bindSuccess: string
    rebindSuccess: string
    failedFallback: string
  }
  errors: Record<string, string>
}
