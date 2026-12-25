/**
 * PLV Admin Dashboard — configuration. This file is PUBLIC: never put a password, a key, a sheet ID or a sheet link here.
 * The /exec links below are public by design (the website uses the same ones); every admin action also needs the
 * password or the signed token, which each Apps Script checks on its side.
 */
export const CONFIG = Object.freeze({
  /* ---- Apps Script web apps ---- */
  // Chatbot script (maintained with the chatbot). Contract: the chatbot admin API contract
  CHATBOT_API_URL: 'https://script.google.com/macros/s/AKfycbxNHRYpdGLuToqMr0BzxEyQiehUbUJBhTFOeA8VgL7lxXHgknvpsXNIFu0CQAcxssML9w/exec',
  // Registration + website content script (maintained with the website). Public read: ?type=content&name=all
  SITE_API_URL: 'https://script.google.com/macros/s/AKfycbxmJXn9CupLrmG2ekdWcPPzNDlL1v0ViQr7QfcqdVwU7EYWMSPcatiYrQ4WY2FEiM4W/exec',
  // Feedback script (maintained with the website). Public read: ?type=feedback (Visible reviews only)
  FEEDBACK_API_URL: 'https://script.google.com/macros/s/AKfycby20FtYcsmiQtQanVFAQXq9tJqRM_pPnnzRcHX45T06DMTG7TUMdQuTtylZOkLh1FxOvA/exec',
  API_PATTERN: /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/,
  REQUEST_TIMEOUT_MS: 30000,

  /* ---- The live website and the bot files it uses ---- */
  SITE_URL: 'https://plvacademy.github.io/Website/',
  // The test chat imports the SAME bot files the website uses (never copied here).
  BOT_BASE_URL: 'https://plvacademy.github.io/chatbot-admin/js/bot/',
  BOT_VERSION: '11',
  // The website's own list of editable Home page texts and their default wording (read as text, never run).
  SITE_CONFIG_URL: 'https://plvacademy.github.io/Website/js/config.js',
  SITE_I18N_URL: 'https://plvacademy.github.io/Website/js/i18n.js',

  /* ---- Contact (shown in Website Content, used by the test chat). Same values as the website's js/config.js ---- */
  CONTACT: Object.freeze({
    whatsappNumber: '201556335340',
    whatsappDisplay: '+20 155 633 5340',
    socials: Object.freeze({
      facebook: 'https://www.facebook.com/share/1M6PYk11ft/',
      instagram: 'https://instagram.com/_plv25',
      tiktok: 'https://www.tiktok.com/@_plv25',
      youtube: '',
    }),
  }),

  // The logos that ship with the website: [white text, navy text] in its assets/images folder. Same names as the
  // website's js/logo.js and LOGO_IDS in Registration.gs. LOGO_DEFAULT shows while nothing is saved.
  LOGOS: Object.freeze({
    original: ['Logo.png', 'Logo-dark.png'],
    christmas: ['Logo-newyear.png', 'Logo-newyear-dark.png'],
    hat: ['Logo-newyear-hat.png', 'Logo-newyear-hat-dark.png'],
    fireworks: ['Logo-newyear-fireworks.png', 'Logo-newyear-fireworks-dark.png'],
  }),
  LOGO_DEFAULT: 'christmas',

  // Website pages the bot's buttons point to (relative to the website).
  SITE_LINKS: Object.freeze({
    register: 'programs.html#register',
    coaches: 'coaches.html',
    gallery: 'gallery.html',
    feedback: 'feedback.html',
  }),

  // Shown in the Registrations table before "Load more" (the server allows up to 2000).
  REG_PAGE: 200,
  REG_MAX: 2000,

  // Registration positions (same list and order as the website's registration form).
  POSITIONS: Object.freeze(['Setter', 'Outside Hitter', 'Opposite', 'Middle Blocker', 'Libero', 'Not Sure Yet']),

  STORAGE: Object.freeze({
    token: 'plv.dash.token', // sessionStorage: the signed admin token (never the password), only with "Remember me"
    legacyPassword: 'plv.dash.pw', // removed on sign-in/out: older versions stored the password here
    uiLang: 'plv.dash.lang', // localStorage: dashboard language (English by default)
    chatLang: 'plv.dash.chatLang', // localStorage: language of the test chat
    section: 'plv.dash.section', // localStorage: last opened section
  }),

  // Columns of the chatbot FAQ tab, in sheet order (must match Chatbot.gs).
  FAQ_COLUMNS: Object.freeze(['id', 'question', 'question_ar', 'keywords', 'answer', 'answer_ar', 'link', 'link_label', 'link_label_ar', 'published', 'order']),
});

export const VERSION = '9';
