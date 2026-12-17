/**
 * Site-wide settings. Values marked TODO are open questions in the HLD
 * and must be confirmed with TGS before launch.
 */
// Note: use `||`, not `??`, for env fallbacks. CI passes unset repository variables as empty
// strings, and an empty files base URL would silently break every file link.
export const site = {
  name: 'TGS',
  fullName: 'Tirumal Sir General Studies',
  tagline: 'Free exam notes. No sign-up. Open and study.',
  description:
    'Free PDF and PPT notes for SSC, Sub-Inspector, Police Constable, Railway (RRB), Intelligence Bureau, Group 2 and NCERT Classes 6 to 12. No login, no fees.',

  /**
   * WhatsApp number for mentor click-to-chat, in international format with no "+" or spaces.
   * TODO(open question): confirm the real number with TGS and set PUBLIC_WHATSAPP_NUMBER.
   */
  whatsappNumber: import.meta.env.PUBLIC_WHATSAPP_NUMBER || '919999999999',

  /** Contact e-mail shown in the privacy notice and takedown path. TODO: confirm. */
  contactEmail: import.meta.env.PUBLIC_CONTACT_EMAIL || 'contact@tgs.example.in',

  /**
   * Base URL for note files. Local dev serves sample files from /public/files.
   * Production points to the R2 bucket's public custom domain, e.g. https://files.tgs.example.in
   */
  filesBaseUrl: (import.meta.env.PUBLIC_FILES_BASE_URL || '/files').replace(/\/$/, ''),

  /** Optional serverless API (Cloudflare Worker) for download counts. Empty = disabled. */
  apiBaseUrl: (import.meta.env.PUBLIC_API_BASE_URL || '').replace(/\/$/, ''),

  /** Cloudflare Web Analytics token (cookie-free). Empty = disabled. */
  cfAnalyticsToken: import.meta.env.PUBLIC_CF_ANALYTICS_TOKEN || '',

  /**
   * Community channels (marketing). Each one shows up in the footer, the "join" cards and the
   * Organization structured data once it is set; empty = hidden.
   */
  social: {
    whatsappChannel: import.meta.env.PUBLIC_WHATSAPP_CHANNEL_URL || '',
    telegram: import.meta.env.PUBLIC_TELEGRAM_URL || '',
    youtube: import.meta.env.PUBLIC_YOUTUBE_URL || '',
    instagram: import.meta.env.PUBLIC_INSTAGRAM_URL || '',
  },

  /** Search engine ownership checks (the content value of each verification meta tag). */
  verification: {
    google: import.meta.env.PUBLIC_GOOGLE_SITE_VERIFICATION || '',
    bing: import.meta.env.PUBLIC_BING_SITE_VERIFICATION || '',
  },

  /** IndexNow key (public by design): lets the deploy tell Bing and others which pages changed. */
  indexNowKey: import.meta.env.PUBLIC_INDEXNOW_KEY || '',

  /** Time zone used to decide "today" for the question of the day. */
  timeZone: 'Asia/Kolkata',
} as const;
