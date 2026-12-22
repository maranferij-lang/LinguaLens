export default {
  // common
  cancel: 'Cancel', delete: 'Delete', close: 'Close', next: 'Continue', retry: 'Try again', back: 'Back',
  openSettings: 'Open Settings', openFailed: 'Could not open the page. Check your internet.',

  // tabs
  tabProfile: 'Profile', tabDict: 'Words', tabScan: 'Scan', tabLearn: 'Learn', tabSettings: 'Settings',

  // onboarding
  obLangTitle: 'What are we learning?', obLearn: 'I’m learning', obNative: 'I speak',
  ob1t: 'Point at the world', ob1d: 'Aim your camera at any object around you and tap the shutter.',
  ob2t: 'Get the word instantly', ob2d: 'AI names the object in the language you’re learning, with transcription, translation and an example.',
  ob3t: 'Make words stick', ob3d: 'Save words, review them with flashcards and quizzes, keep your daily streak alive.',
  obSkip: 'Skip', obStart: 'Let’s go',
  notifTitle: 'A new word every day', notifText: 'One notification a day with a word and its translation. Turn it off any time in Settings.',

  // consent
  aiTitle: 'Your photo is recognized by AI',
  aiText: 'When you tap the shutter, the photo goes through our server to {provider}, which names the object. We don’t keep the photo after that. Please don’t photograph people or documents.',
  aiAgree: 'I agree', aiNo: 'Not now',

  // scanner
  permTitle: 'LinguaLens needs the camera', permText: 'Point it at objects and learn what they’re called in another language.',
  permDenied: 'Camera access is turned off. Turn it on in Settings to scan objects.',
  hint: 'Point at an object and tap the button', scanning: 'Recognizing…', shutter: 'Take a photo',
  saveScan: 'Save word', saved: 'Saved', scanAgain: 'Scan again', listen: 'Listen',
  scansLeftN: { one: '{n} scan left today', many: '{n} scans left today' },
  scanErrSlow: 'This is taking too long. Try again.', scanErrOffline: 'No connection. Check your internet.',
  scanErrRate: 'Too many scans. Try again later.', scanErrServer: 'That didn’t work. Try again.',
  scanErrBusy: 'Too many people are scanning right now. Try again later.',
  scanErrEmpty: 'Can’t make out the object. Move closer.', scanErrCamera: 'The camera isn’t ready. Try again.',
  sessionEnded: 'Your session has ended. Sign in again, your words are safe on this device.',
  accountGone: 'This account has been deleted. Your words are safe on this device.',

  // dictionary
  dictTitle: 'Words', dictSub: { one: '{n} word · tap to expand', many: '{n} words · tap to expand' },
  search: 'Search', all: 'All', nothingFound: 'Nothing found',
  dictEmptyTitle: 'Nothing here yet', dictEmptyText: 'Scan things around you and the words will be saved here.', scanFirstWord: 'Scan your first word',
  delWordTitle: 'Delete word?', delWordMsg: '“{w}” will be removed.',

  // learning
  learnTitle: 'Learn', flashcards: 'Flashcards', quiz: 'Quiz', quizHint: 'Test yourself',
  quizNeed: 'Save at least {n} different words to unlock the quiz',
  cardsEmptyTitle: 'Nothing to review', cardsEmptyText: 'Save a few words and they will show up here.',
  dueToday: { one: 'Due now: {n} word', many: 'Due now: {n} words' }, nextRep: 'Next review {t}. Tap to practice now.',
  dueNow: 'now', inLessHour: 'in less than an hour', inHours: 'in {n} h', inDays: { one: 'in {n} day', many: 'in {n} days' },
  tapFlip: 'tap to flip', showAnswer: 'Show answer', know: 'I know it', stillLearning: 'Still learning',
  done: 'Done!', resultOf: 'Correct: {c} of {n}',
  quizStreak: '{n} in a row', quizDone: 'Quiz finished!', quizAgain: 'Play again', finish: 'Finish',

  // word of the day
  wordOfDay: 'Word of the day', saveWord: 'Save', wodLoading: 'Picking a word for you…', wodFailed: 'Couldn’t load today’s word.',
  dailyPush: 'Word of the day', dailyPushHint: 'A new word in a notification every day', pushTime: 'At what time',
  pushDenied: 'Notifications are turned off for LinguaLens. Turn them on in Settings.',
  backTitle: 'Your words miss you', backText: 'Two minutes of flashcards and they’re yours again.',

  // profile
  guest: 'Guest', guestHint: 'Sign in to save your words', level: 'Level {n}',
  tabStats: 'Progress', achievements: 'Achievements', unlocked: 'Unlocked',
  streakN: { one: '{n} day in a row', many: '{n} days in a row' }, streakGo: 'Keep it up! Come back tomorrow.', streakStart: 'Learn something today to start a streak.',
  wordsTotal: 'total words', wordsWeek: 'this week', reviewsN: 'reviews', activity7: 'Last 7 days', byLangs: 'By language', dowLetters: 'SMTWTFS',
  editProfile: 'Edit profile', yourName: 'Your name', namePlaceholder: 'What should we call you?', chooseAvatar: 'Choose your Lingo', saveProfile: 'Save',

  // settings
  setTitle: 'Settings', account: 'Account', signInHint: 'So your words don’t get lost',
  logout: 'Log out', logoutTitle: 'Log out?', logoutMsg: 'Your words stay on this device.',
  deleteAccount: 'Delete account', deleteTitle: 'Delete your account?',
  deleteMsg: 'Your account and the copy of your words on the server will be deleted forever. The words on this device will stay.',
  deleteSub: 'This does not cancel your subscription. Cancel it in your Apple ID settings.',
  deleteFailed: 'Couldn’t delete the account. Check your internet and try again.', deleteDone: 'Your account has been deleted.',
  learnLang: 'I’m learning', learnLangHint: 'Language to name objects in', myLang: 'My language', myLangHint: 'Translations and interface',
  themeLabel: 'Theme', themeAuto: 'Auto', themeLight: 'Light', themeDark: 'Dark',
  data: 'Data', inDict: { one: '{n} word saved', many: '{n} words saved' },
  synced: 'Backed up to your account', notSynced: 'Only on this device. Sign in to back them up.', syncFailed: 'Not backed up yet: no connection.',
  analytics: 'Help improve the app', analyticsHint: 'Usage counters and crash reports. No words, photos or email.',
  aiRevoke: 'Stop sending photos to AI',
  clearDict: 'Erase all words', clearTitle: 'Erase all words?', clearMsg: { one: '{n} word will be deleted forever.', many: 'All {n} words will be deleted forever.' },
  clearEverywhere: 'The copy in your account and on your other devices will be deleted too.',
  clearPhone: 'The words will be deleted from this phone. What is already in your account stays there and comes back when you sign in.', clear: 'Erase',
  about: 'About', replayOnb: 'Watch the intro again', privacy: 'Privacy Policy', terms: 'Terms of Use', support: 'Support', checkConn: 'Check connection',

  // sign in
  authTagline: 'Point your camera at the world\nand take its words with you.',
  signIn: 'Sign in', signUp: 'Sign up', createAccount: 'Create account', continueGuest: 'Continue without an account',
  email: 'Email', password: 'Password', passwordHint: 'At least 8 characters', showPassword: 'Show password',
  forgot: 'Forgot your password?', forgotTitle: 'Reset password', forgotText: 'Enter your email and we’ll send a 6-digit code.', sendCode: 'Send code',
  codeText: 'If {e} is registered, a code is on its way. Check spam too.', code: 'Code from the email', newPassword: 'New password', setPassword: 'Save and sign in',
  errFillAll: 'Please fill in every field.', errInvalidEmail: 'That email doesn’t look right.', errWeakPassword: 'The password must be at least 8 characters.',
  errEmailTaken: 'This email is already registered. Try signing in.', errBadCredentials: 'Wrong email or password.', errBadCode: 'The code is wrong or has expired.',
  errMailOff: 'Password reset is unavailable right now. Write to support.', errTooMany: 'Too many attempts. Try again in 15 minutes.',
  errOffline: 'No connection. Check your internet.', errTimeout: 'The server is taking too long. Try again.', errGeneric: 'Something went wrong. Try again.',

  // Pro
  getPro: 'Get Pro', getProHint: 'No limits on scans or words', proActive: 'Pro is active', proTrial: 'Pro trial', proUntil: 'until {d} · manage',
  pwTitle: 'Remove the limits', pwText: 'Scan as much as you want and keep every word.',
  pwScansTitle: 'No scans left today', pwScansText: 'Free gives you {n} scans a day. Pro removes the daily limit.',
  pwWordsTitle: 'Your dictionary is full', pwWordsText: 'Free holds {n} words. Pro has no limit.',
  pwLangsTitle: 'A second language is Pro', pwLangsText: 'Free covers one language. Pro opens all {n} at once.',
  colFree: 'Free', cmp_scans: 'Scans per day', cmp_words: 'Words saved', cmp_langs: 'Languages at once', cmp_wod: 'Word of the day', cmp_srs: 'Flashcards and quiz', cmp_speech: 'Pronunciation',
  planWeek: 'Week', planMonth: 'Month', planQuarter: '3 months', planYear: 'Year', perMonth: '{p} per month', save: '−{n}%',
  trialDays: { one: '{n} day free', many: '{n} days free' }, startTrial: 'Try it free', subscribe: 'Get Pro',
  trialLegal: 'Free until {d}, then {p} / {period}. Renews automatically until you cancel.',
  renewLegal: '{p} / {period}. Renews automatically until you cancel.',
  cancelLegal: 'Payment is charged to your Apple ID. Cancel in Apple ID settings at least 24 hours before the period ends.',
  trialRemind: 'If notifications are on, we’ll remind you 2 days before the charge.',
  restore: 'Restore purchases', restored: 'Pro is active again.', restoredNone: 'No active subscription was found for this Apple ID.',
  storeOff: 'The App Store is unavailable. Check your internet and try again.', buyFailed: 'The purchase didn’t go through. You weren’t charged.',
  buyPending: 'Waiting for approval. Pro will turn on as soon as the purchase is confirmed.',
  buyUnconfirmed: 'The purchase went through but we couldn’t confirm it yet. Pro will turn on when the connection is back. You won’t be charged twice.',
  trialEndTitle: 'Your trial is ending', trialEndBody: 'Unless you cancelled, the paid subscription starts in 2 days. You can cancel in your Apple ID settings.',

  // crash screen
  crashTitle: 'Something went wrong', crashText: 'The app stumbled. Your words are safe on this device.',

  // achievements
  ach_first_word: 'First word', ach_words_10: 'Ten words', ach_words_25: 'Twenty-five', ach_words_50: 'Fifty', ach_words_100: 'One hundred', ach_words_250: 'Two fifty', ach_words_500: 'Five hundred',
  ach_streak_3: 'Three days', ach_streak_7: 'One week', ach_streak_14: 'Two weeks', ach_streak_30: 'One month', ach_streak_100: 'Hundred days',
  ach_reviews_25: '25 reviews', ach_reviews_100: '100 reviews', ach_reviews_500: '500 reviews',
  ach_langs_2: 'Two languages', ach_langs_3: 'Three languages', ach_langs_5: 'Five languages',
  ach_quiz_first: 'First quiz', ach_quiz_perfect: 'Flawless', ach_quiz_10: 'Ten quizzes', ach_quiz_perfect_5: 'Five flawless',
  ach_wod_7: 'A week of words', ach_wod_30: 'A month of words', ach_photo_10: 'Ten snapshots', ach_night_owl: 'Night owl', ach_early_bird: 'Early bird',
};
