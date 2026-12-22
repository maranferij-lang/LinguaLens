export default {
  // common
  cancel: 'Abbrechen', delete: 'Löschen', close: 'Schließen', next: 'Weiter', retry: 'Nochmal versuchen', back: 'Zurück',
  openSettings: 'Einstellungen öffnen', openFailed: 'Die Seite ließ sich nicht öffnen. Prüfe deine Verbindung.',

  // tabs
  tabProfile: 'Profil', tabDict: 'Wörter', tabScan: 'Scannen', tabLearn: 'Lernen', tabSettings: 'Optionen',

  // onboarding
  obLangTitle: 'Was lernen wir?', obLearn: 'Ich lerne', obNative: 'Ich spreche',
  ob1t: 'Richte die Kamera auf die Welt', ob1d: 'Ziele auf ein beliebiges Objekt und drücke den Auslöser.',
  ob2t: 'Das Wort, sofort', ob2d: 'KI benennt das Objekt in deiner Lernsprache, mit Lautschrift, Übersetzung und Beispiel.',
  ob3t: 'Wörter behalten', ob3d: 'Speichere Wörter, wiederhole sie mit Karten und Quiz, halte deine tägliche Serie.',
  obSkip: 'Überspringen', obStart: 'Los geht’s',
  notifTitle: 'Jeden Tag ein neues Wort', notifText: 'Eine Mitteilung am Tag mit Wort und Übersetzung. Jederzeit in den Einstellungen abschaltbar.',

  // consent
  aiTitle: 'Dein Foto wird von KI erkannt',
  aiText: 'Wenn du auslöst, geht das Foto über unseren Server an {provider}, wo das Objekt benannt wird. Danach speichern wir es nicht. Bitte fotografiere keine Menschen oder Dokumente.',
  aiAgree: 'Einverstanden', aiNo: 'Nicht jetzt',

  // scanner
  permTitle: 'LinguaLens braucht die Kamera', permText: 'Richte sie auf Objekte und lerne, wie sie in einer anderen Sprache heißen.',
  permDenied: 'Der Kamerazugriff ist aus. Schalte ihn in den Einstellungen ein, um Objekte zu scannen.',
  hint: 'Auf ein Objekt zielen und Knopf drücken', scanning: 'Erkenne…', shutter: 'Foto aufnehmen',
  saveScan: 'Wort speichern', saved: 'Gespeichert', scanAgain: 'Nochmal scannen', listen: 'Anhören',
  scansLeftN: { one: 'Heute noch {n} Scan', many: 'Heute noch {n} Scans' },
  scanErrSlow: 'Das dauert zu lange. Versuch es nochmal.', scanErrOffline: 'Keine Verbindung. Prüfe dein Internet.',
  scanErrRate: 'Zu viele Scans. Versuch es später nochmal.', scanErrServer: 'Das hat nicht geklappt. Versuch es nochmal.',
  scanErrBusy: 'Gerade scannen zu viele Leute. Versuch es später.',
  scanErrEmpty: 'Ich erkenne das Objekt nicht. Geh näher ran.', scanErrCamera: 'Die Kamera ist noch nicht bereit. Versuch es nochmal.',
  sessionEnded: 'Deine Sitzung ist abgelaufen. Melde dich neu an, deine Wörter sind auf diesem Gerät sicher.',
  accountGone: 'Dieses Konto wurde gelöscht. Deine Wörter sind auf diesem Gerät sicher.',

  // dictionary
  dictTitle: 'Wörter', dictSub: { one: '{n} Wort · zum Öffnen tippen', many: '{n} Wörter · zum Öffnen tippen' },
  search: 'Suche', all: 'Alle', nothingFound: 'Nichts gefunden',
  dictEmptyTitle: 'Noch nichts hier', dictEmptyText: 'Scanne Dinge um dich herum, die Wörter landen hier.', scanFirstWord: 'Erstes Wort scannen',
  delWordTitle: 'Wort löschen?', delWordMsg: '„{w}“ wird entfernt.',

  // learning
  learnTitle: 'Lernen', flashcards: 'Karteikarten', quiz: 'Quiz', quizHint: 'Teste dich',
  quizNeed: 'Speichere mindestens {n} verschiedene Wörter für das Quiz',
  cardsEmptyTitle: 'Nichts zu wiederholen', cardsEmptyText: 'Speichere ein paar Wörter, dann erscheinen sie hier.',
  dueToday: { one: 'Jetzt fällig: {n} Wort', many: 'Jetzt fällig: {n} Wörter' }, nextRep: 'Nächste Wiederholung {t}. Tippe, um jetzt zu üben.',
  dueNow: 'jetzt', inLessHour: 'in weniger als einer Stunde', inHours: 'in {n} Std.', inDays: { one: 'in {n} Tag', many: 'in {n} Tagen' },
  tapFlip: 'tippen zum Umdrehen', showAnswer: 'Antwort zeigen', know: 'Weiß ich', stillLearning: 'Lerne ich noch',
  done: 'Fertig!', resultOf: 'Richtig: {c} von {n}',
  quizStreak: '{n} in Folge', quizDone: 'Quiz beendet!', quizAgain: 'Nochmal', finish: 'Beenden',

  // word of the day
  wordOfDay: 'Wort des Tages', saveWord: 'Speichern', wodLoading: 'Ich suche ein Wort für dich…', wodFailed: 'Das Wort des Tages konnte nicht geladen werden.',
  dailyPush: 'Wort des Tages', dailyPushHint: 'Jeden Tag ein neues Wort als Mitteilung', pushTime: 'Um wie viel Uhr',
  pushDenied: 'Mitteilungen für LinguaLens sind aus. Schalte sie in den Einstellungen ein.',
  backTitle: 'Deine Wörter vermissen dich', backText: 'Zwei Minuten Karteikarten und sie sitzen wieder.',

  // profile
  guest: 'Gast', guestHint: 'Melde dich an, um deine Wörter zu sichern', level: 'Level {n}',
  tabStats: 'Fortschritt', achievements: 'Erfolge', unlocked: 'Freigeschaltet',
  streakN: { one: '{n} Tag in Folge', many: '{n} Tage in Folge' }, streakGo: 'Weiter so! Bis morgen.', streakStart: 'Lerne heute etwas, um eine Serie zu starten.',
  wordsTotal: 'Wörter gesamt', wordsWeek: 'diese Woche', reviewsN: 'Wiederholungen', activity7: 'Letzte 7 Tage', byLangs: 'Nach Sprache', dowLetters: 'SMDMDFS',
  editProfile: 'Profil bearbeiten', yourName: 'Dein Name', namePlaceholder: 'Wie sollen wir dich nennen?', chooseAvatar: 'Wähle deinen Lingo', saveProfile: 'Speichern',

  // settings
  setTitle: 'Einstellungen', account: 'Konto', signInHint: 'Damit deine Wörter nicht verloren gehen',
  logout: 'Abmelden', logoutTitle: 'Abmelden?', logoutMsg: 'Deine Wörter bleiben auf diesem Gerät.',
  deleteAccount: 'Konto löschen', deleteTitle: 'Konto löschen?',
  deleteMsg: 'Dein Konto und die Kopie deiner Wörter auf dem Server werden endgültig gelöscht. Die Wörter auf diesem Gerät bleiben.',
  deleteSub: 'Dein Abo wird dadurch nicht gekündigt. Kündige es in den Apple-ID-Einstellungen.',
  deleteFailed: 'Das Konto konnte nicht gelöscht werden. Prüfe deine Verbindung und versuch es nochmal.', deleteDone: 'Dein Konto wurde gelöscht.',
  learnLang: 'Ich lerne', learnLangHint: 'Sprache für die Objektnamen', myLang: 'Meine Sprache', myLangHint: 'Übersetzungen und Oberfläche',
  themeLabel: 'Design', themeAuto: 'Auto', themeLight: 'Hell', themeDark: 'Dunkel',
  data: 'Daten', inDict: { one: '{n} Wort gespeichert', many: '{n} Wörter gespeichert' },
  synced: 'In deinem Konto gesichert', notSynced: 'Nur auf diesem Gerät. Melde dich an, um sie zu sichern.', syncFailed: 'Noch nicht gesichert: keine Verbindung.',
  analytics: 'Hilf, die App zu verbessern', analyticsHint: 'Nutzungszähler und Absturzberichte. Keine Wörter, Fotos oder E-Mail.',
  aiRevoke: 'Keine Fotos mehr an die KI senden',
  clearDict: 'Alle Wörter löschen', clearTitle: 'Alle Wörter löschen?', clearMsg: { one: '{n} Wort wird endgültig gelöscht.', many: 'Alle {n} Wörter werden endgültig gelöscht.' },
  clearEverywhere: 'Auch die Kopie in deinem Konto und auf deinen anderen Geräten wird gelöscht.',
  clearPhone: 'Die Wörter werden von diesem Handy gelöscht. Was schon in deinem Konto ist, bleibt dort und kommt zurück, wenn du dich anmeldest.', clear: 'Löschen',
  about: 'Über die App', replayOnb: 'Intro nochmal ansehen', privacy: 'Datenschutz', terms: 'Nutzungsbedingungen', support: 'Support', checkConn: 'Verbindung prüfen',

  // sign in
  authTagline: 'Richte die Kamera auf die Welt\nund nimm ihre Wörter mit.',
  signIn: 'Anmelden', signUp: 'Registrieren', createAccount: 'Konto erstellen', continueGuest: 'Ohne Konto fortfahren',
  email: 'E-Mail', password: 'Passwort', passwordHint: 'Mindestens 8 Zeichen', showPassword: 'Passwort anzeigen',
  forgot: 'Passwort vergessen?', forgotTitle: 'Passwort zurücksetzen', forgotText: 'Gib deine E-Mail ein, wir senden dir einen 6-stelligen Code.', sendCode: 'Code senden',
  codeText: 'Falls {e} registriert ist, ist ein Code unterwegs. Sieh auch im Spam nach.', code: 'Code aus der E-Mail', newPassword: 'Neues Passwort', setPassword: 'Speichern und anmelden',
  errFillAll: 'Bitte fülle alle Felder aus.', errInvalidEmail: 'Diese E-Mail sieht nicht richtig aus.', errWeakPassword: 'Das Passwort braucht mindestens 8 Zeichen.',
  errEmailTaken: 'Diese E-Mail ist schon registriert. Melde dich an.', errBadCredentials: 'E-Mail oder Passwort ist falsch.', errBadCode: 'Der Code ist falsch oder abgelaufen.',
  errMailOff: 'Das Zurücksetzen ist gerade nicht möglich. Schreib dem Support.', errTooMany: 'Zu viele Versuche. Versuch es in 15 Minuten.',
  errOffline: 'Keine Verbindung. Prüfe dein Internet.', errTimeout: 'Der Server braucht zu lange. Versuch es nochmal.', errGeneric: 'Etwas ist schiefgelaufen. Versuch es nochmal.',

  // Pro
  getPro: 'Pro holen', getProHint: 'Keine Limits für Scans und Wörter', proActive: 'Pro ist aktiv', proTrial: 'Pro-Testphase', proUntil: 'bis {d} · verwalten',
  pwTitle: 'Weg mit den Limits', pwText: 'Scanne so viel du willst und behalte jedes Wort.',
  pwScansTitle: 'Keine Scans mehr für heute', pwScansText: 'Kostenlos sind {n} Scans am Tag. Pro hebt das Tageslimit auf.',
  pwWordsTitle: 'Dein Wörterbuch ist voll', pwWordsText: 'Kostenlos passen {n} Wörter hinein. Pro hat kein Limit.',
  pwLangsTitle: 'Eine zweite Sprache gibt es mit Pro', pwLangsText: 'Kostenlos ist eine Sprache. Pro öffnet alle {n} gleichzeitig.',
  colFree: 'Gratis', cmp_scans: 'Scans pro Tag', cmp_words: 'Gespeicherte Wörter', cmp_langs: 'Sprachen gleichzeitig', cmp_wod: 'Wort des Tages', cmp_srs: 'Karteikarten und Quiz', cmp_speech: 'Aussprache',
  planWeek: 'Woche', planMonth: 'Monat', planQuarter: '3 Monate', planYear: 'Jahr', perMonth: '{p} pro Monat', save: '−{n}%',
  trialDays: { one: '{n} Tag gratis', many: '{n} Tage gratis' }, startTrial: 'Gratis testen', subscribe: 'Pro holen',
  trialLegal: 'Gratis bis {d}, danach {p} / {period}. Verlängert sich automatisch bis zur Kündigung.',
  renewLegal: '{p} / {period}. Verlängert sich automatisch bis zur Kündigung.',
  cancelLegal: 'Die Zahlung läuft über deine Apple-ID. Kündige dort mindestens 24 Stunden vor Ende des Zeitraums.',
  trialRemind: 'Wenn Mitteilungen an sind, erinnern wir dich 2 Tage vor der Abbuchung.',
  restore: 'Käufe wiederherstellen', restored: 'Pro ist wieder aktiv.', restoredNone: 'Für diese Apple-ID gibt es kein aktives Abo.',
  storeOff: 'Der App Store ist nicht erreichbar. Prüfe deine Verbindung und versuch es nochmal.', buyFailed: 'Der Kauf hat nicht geklappt. Es wurde nichts abgebucht.',
  buyPending: 'Warten auf Genehmigung. Pro wird aktiv, sobald der Kauf bestätigt ist.',
  buyUnconfirmed: 'Der Kauf ging durch, wir konnten ihn aber noch nicht bestätigen. Pro wird aktiv, sobald die Verbindung steht. Du zahlst nicht doppelt.',
  trialEndTitle: 'Deine Testphase endet', trialEndBody: 'Wenn du nicht kündigst, beginnt in 2 Tagen das bezahlte Abo. Kündigen kannst du in den Apple-ID-Einstellungen.',

  // crash screen
  crashTitle: 'Etwas ist schiefgelaufen', crashText: 'Die App ist gestolpert. Deine Wörter sind auf diesem Gerät sicher.',

  // achievements
  ach_first_word: 'Erstes Wort', ach_words_10: 'Zehn Wörter', ach_words_25: 'Fünfundzwanzig', ach_words_50: 'Fünfzig', ach_words_100: 'Hundert', ach_words_250: 'Zweihundertfünfzig', ach_words_500: 'Fünfhundert',
  ach_streak_3: 'Drei Tage', ach_streak_7: 'Eine Woche', ach_streak_14: 'Zwei Wochen', ach_streak_30: 'Ein Monat', ach_streak_100: 'Hundert Tage',
  ach_reviews_25: '25 Wiederholungen', ach_reviews_100: '100 Wiederholungen', ach_reviews_500: '500 Wiederholungen',
  ach_langs_2: 'Zwei Sprachen', ach_langs_3: 'Drei Sprachen', ach_langs_5: 'Fünf Sprachen',
  ach_quiz_first: 'Erstes Quiz', ach_quiz_perfect: 'Fehlerfrei', ach_quiz_10: 'Zehn Quiz', ach_quiz_perfect_5: 'Fünfmal fehlerfrei',
  ach_wod_7: 'Eine Woche Wörter', ach_wod_30: 'Ein Monat Wörter', ach_photo_10: 'Zehn Aufnahmen', ach_night_owl: 'Nachteule', ach_early_bird: 'Frühaufsteher',
};
