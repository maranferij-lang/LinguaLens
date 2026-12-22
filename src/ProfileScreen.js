// Profile: Lingo avatar, level, streak, statistics, chart, achievements.
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DAY, localDayKey } from './dates.js';
import { flagFor, nameFor } from './langs.js';
import { computeMetrics, levelFromWords, unlockedCount } from './achievements';
import { IcCheck, IcFlame } from './icons';
import { Mascot, MascotBob } from './Mascot';
import { AchIcon } from './AchIcons';
import { Bar, FadeIn, Glass, GradBtn, Press } from './ui';
import { useTabInset } from './Chrome';
import { layoutNext } from './motion';
import { F, R, useTheme } from './theme';

const WEEK = 7 * DAY;
const AVATARS = ['wave', 'celebrate', 'think', 'encourage'];

export default function ProfileScreen({ words, activity, stats, streak, achievements, now, user, onUpdateUser, onSignIn, t }) {
  const { C, SHADOW } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);

  const [tab, setTab] = useState('stats'); // stats | achievements
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftAvatar, setDraftAvatar] = useState('wave');
  const tabInset = useTabInset();
  const insets = useSafeAreaInsets();

  const weekWords = words.filter((w) => now - (w.addedAt || 0) < WEEK).length;
  const reviews = computeMetrics({ words, stats }).reviews;
  const unlocked = unlockedCount(achievements);
  const lvl = levelFromWords(words.length);

  // 7-day chart
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = localDayKey(d);
    days.push({ key, dow: d.getDay(), value: activity[key] || 0 });
  }
  const maxVal = Math.max(1, ...days.map((d) => d.value));
  const DAY_LETTERS = [...t('dowLetters')]; // Sunday → Saturday

  const byLang = {};
  for (const w of words) {
    const l = w.lang || 'en';
    byLang[l] = (byLang[l] || 0) + 1;
  }
  const langRows = Object.entries(byLang).sort((a, b) => b[1] - a[1]);

  function switchTab(next) {
    if (next === tab) return;
    Haptics.selectionAsync();
    layoutNext();
    setTab(next);
  }

  // A guest has no profile to edit: the same tap offers an account
  function edit() {
    if (!user) return onSignIn();
    setDraftName(user.name || '');
    setDraftAvatar(user.avatar || 'wave');
    setEditing(true);
  }

  function saveProfile() {
    setEditing(false);
    const patch = {};
    const name = draftName.trim();
    if (name && name !== user?.name) patch.name = name;
    if (draftAvatar !== (user?.avatar || 'wave')) patch.avatar = draftAvatar;
    if (Object.keys(patch).length) onUpdateUser(patch);
  }

  return (
    <ScrollView
      style={s.root}
      keyboardShouldPersistTaps="handled" // the name editor is inside: its first tap must not only close the keyboard
      contentContainerStyle={{ paddingBottom: tabInset + 24 }}
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never"
    >
      {/* Profile header */}
      <FadeIn>
        <View style={[s.hero, SHADOW]}>
          <Press
            onPress={edit}
            style={{ alignItems: 'center' }}
            accessibilityLabel={user ? `${user.name || user.email}. ${t('editProfile')}` : t('guestHint')}
          >
            <MascotBob pose={user?.avatar || 'wave'} size={92} />
            <Text style={s.name}>{user?.name || t('guest')}</Text>
            <Text style={[s.email, !user && { color: C.accent, fontFamily: F.bold }]}>{user?.email || t('guestHint')}</Text>
          </Press>

          <View style={s.levelRow}>
            <Text style={s.levelText}>{t('level', { n: lvl.level })}</Text>
            <Text style={s.levelNext}>
              {lvl.current}/{lvl.nextNeed}
            </Text>
          </View>
          <Bar progress={lvl.progress} color={C.accent} bg={C.card2} />
        </View>
      </FadeIn>

      {/* Statistics / Achievements toggle */}
      <FadeIn delay={40}>
        <View style={s.segment}>
          {[
            { k: 'stats', label: t('tabStats') },
            { k: 'achievements', label: `${t('achievements')} ${unlocked}/${achievements.length}` },
          ].map((x) => {
            const active = tab === x.k;
            return (
              <Pressable
                key={x.k}
                style={[s.segmentBtn, active && s.segmentBtnActive]}
                onPress={() => switchTab(x.k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[s.segmentText, active && s.segmentTextActive]}>{x.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </FadeIn>

      {tab === 'stats' ? (
        <>
          <FadeIn delay={80}>
            <Glass style={s.streakCard}>
              <View style={[s.flameWrap, streak ? { backgroundColor: C.accentSoft } : null]}>
                <IcFlame size={28} color={streak ? C.accent : C.faint} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.streakNum}>{t('streakN', { n: streak })}</Text>
                <Text style={s.streakHint}>{streak ? t('streakGo') : t('streakStart')}</Text>
              </View>
            </Glass>
          </FadeIn>

          <FadeIn delay={120} style={s.rowCards}>
            <Glass style={s.miniCard}>
              <Text style={s.miniNum}>{words.length}</Text>
              <Text style={s.miniLabel}>{t('wordsTotal')}</Text>
            </Glass>
            <Glass style={s.miniCard}>
              <Text style={s.miniNum}>{weekWords}</Text>
              <Text style={s.miniLabel}>{t('wordsWeek')}</Text>
            </Glass>
            <Glass style={s.miniCard}>
              <Text style={s.miniNum}>{reviews}</Text>
              <Text style={s.miniLabel}>{t('reviewsN')}</Text>
            </Glass>
          </FadeIn>

          <Text style={s.sectionLabel}>{t('activity7')}</Text>
          <FadeIn delay={160}>
            <Glass>
              <View style={s.chart}>
                {days.map((d) => (
                  <View key={d.key} style={s.barCol}>
                    <Text style={s.barVal}>{d.value || ''}</Text>
                    <View
                      style={[
                        s.bar,
                        d.value
                          ? { height: 10 + (d.value / maxVal) * 78, backgroundColor: C.accent }
                          : { height: 10, backgroundColor: C.card2 },
                      ]}
                    />
                    <Text style={s.barLabel}>{DAY_LETTERS[d.dow]}</Text>
                  </View>
                ))}
              </View>
            </Glass>
          </FadeIn>

          {langRows.length ? (
            <>
              <Text style={s.sectionLabel}>{t('byLangs')}</Text>
              <FadeIn delay={200}>
                <Glass style={{ paddingVertical: 4, paddingHorizontal: 0 }}>
                  {langRows.map(([code, count], i) => (
                    <View key={code}>
                      {i > 0 ? <View style={s.sepLine} /> : null}
                      <View style={s.langRow}>
                        <Text style={{ fontSize: 17 }}>{flagFor(code)}</Text>
                        <Text style={s.langName}>{nameFor(code)}</Text>
                        <Text style={s.langCount}>{count}</Text>
                      </View>
                    </View>
                  ))}
                </Glass>
              </FadeIn>
            </>
          ) : null}
        </>
      ) : (
        <FadeIn delay={80}>
          <View style={s.achGrid}>
            {achievements.map((a, i) => (
              <View key={a.id} style={[s.achCard, a.unlocked ? s.achUnlocked : s.achLocked]}>
                <View style={!a.unlocked && { opacity: 0.32 }}>
                  <AchIcon id={a.id} size={34} color={a.unlocked ? C.accent : C.faint} />
                </View>
                <Text style={[s.achTitle, !a.unlocked && { color: C.dim }]} numberOfLines={2}>
                  {t('ach_' + a.id)}
                </Text>
                {a.unlocked ? (
                  <View style={s.achDone}>
                    <IcCheck size={13} color={C.green} />
                    <Text style={s.achDoneText}>{t('unlocked')}</Text>
                  </View>
                ) : (
                  <>
                    <Bar progress={a.progress} color={C.accent} bg={C.card2} height={5} />
                    <Text style={s.achProgress}>
                      {Math.min(a.value, a.goal)}/{a.goal}
                    </Text>
                  </>
                )}
              </View>
            ))}
          </View>
        </FadeIn>
      )}

      {/* Profile editing */}
      <Modal visible={editing} transparent animationType="fade" onRequestClose={() => setEditing(false)}>
        <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={[StyleSheet.absoluteFill, s.backdrop]} onPress={() => setEditing(false)} accessibilityLabel={t('close')} />
          <View style={[s.sheet, SHADOW, { paddingBottom: Math.max(insets.bottom, 14) + 8 }]}>
            <Text style={s.sheetTitle}>{t('editProfile')}</Text>

            <Text style={s.label}>{t('yourName')}</Text>
            <TextInput
              style={s.input}
              value={draftName}
              onChangeText={setDraftName}
              placeholder={t('namePlaceholder')}
              placeholderTextColor={C.faint}
              maxLength={40}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={saveProfile}
              accessibilityLabel={t('yourName')}
            />

            <Text style={s.label}>{t('chooseAvatar')}</Text>
            <View style={s.avatarRow}>
              {AVATARS.map((p) => {
                const active = draftAvatar === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setDraftAvatar(p);
                    }}
                    style={[s.avatarOption, active && s.avatarActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Lingo ${p}`}
                    accessibilityState={{ selected: active }}
                  >
                    <Mascot pose={p} size={54} />
                  </Pressable>
                );
              })}
            </View>

            <GradBtn title={t('saveProfile')} onPress={saveProfile} style={{ marginTop: 16 }} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg, padding: 20 },
    hero: {
      backgroundColor: C.card,
      borderRadius: R.xl,
      padding: 20,
      alignItems: 'center',
      marginBottom: 14,
    },
    name: { color: C.text, fontSize: 22, letterSpacing: -0.31, fontFamily: F.extra, textAlign: 'center' },
    email: { color: C.dim, fontSize: 13, fontFamily: F.reg, marginTop: 2, marginBottom: 16 },
    levelRow: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', marginBottom: 6 },
    levelText: { color: C.text, fontSize: 14, fontFamily: F.bold },
    levelNext: { color: C.dim, fontSize: 13, fontFamily: F.semi },

    segment: { flexDirection: 'row', backgroundColor: C.card2, borderRadius: R.md, padding: 3, marginBottom: 14 },
    segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: R.md - 3, alignItems: 'center' },
    segmentBtnActive: { backgroundColor: C.card },
    segmentText: { color: C.dim, fontSize: 14, fontFamily: F.semi },
    segmentTextActive: { color: C.text, fontFamily: F.extra },

    streakCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
    flameWrap: {
      width: 50,
      height: 50,
      borderRadius: 14,
      backgroundColor: C.card2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    streakNum: { color: C.text, fontSize: 19, letterSpacing: -0.11, fontFamily: F.bold },
    streakHint: { color: C.dim, fontSize: 13, marginTop: 2, fontFamily: F.reg },
    rowCards: { flexDirection: 'row', gap: 10 },
    miniCard: { flex: 1, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', borderRadius: R.lg },
    miniNum: { color: C.text, fontSize: 24, fontFamily: F.extra },
    miniLabel: { color: C.dim, fontSize: 11, marginTop: 3, fontFamily: F.reg, textAlign: 'center' },
    sectionLabel: {
      color: C.faint,
      fontSize: 12,
      fontFamily: F.extra,
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: 8,
      marginTop: 18,
      marginLeft: 4,
    },
    chart: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    barCol: { alignItems: 'center', flex: 1, gap: 4 },
    bar: { width: 16, borderRadius: 5 },
    barVal: { color: C.dim, fontSize: 10, letterSpacing: 0.2, height: 14, fontFamily: F.semi },
    barLabel: { color: C.faint, fontSize: 11, fontFamily: F.semi },
    sepLine: { height: StyleSheet.hairlineWidth, backgroundColor: C.sep, marginLeft: 48 },
    langRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
    langName: { color: C.text, fontSize: 16, flex: 1, fontFamily: F.semi },
    langCount: { color: C.dim, fontSize: 16, fontFamily: F.bold },

    achGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between' },
    achCard: {
      width: '48%',
      backgroundColor: C.card,
      borderRadius: R.lg,
      padding: 14,
      minHeight: 132,
      justifyContent: 'space-between',
    },
    achUnlocked: {},
    achLocked: { opacity: 0.9 },
    achTitle: { color: C.text, fontSize: 13, fontFamily: F.bold, marginTop: 8, marginBottom: 8, lineHeight: 17 },
    achDone: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    achDoneText: { color: C.green, fontSize: 12, fontFamily: F.bold },
    achProgress: { color: C.faint, fontSize: 11, fontFamily: F.semi, marginTop: 5 },

    backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
    sheet: {
      backgroundColor: C.sheet,
      borderTopLeftRadius: R.xl,
      borderTopRightRadius: R.xl,
      padding: 22,
    },
    sheetTitle: { color: C.text, fontSize: 20, fontFamily: F.extra, marginBottom: 10 },
    label: {
      color: C.faint,
      fontSize: 11,
      fontFamily: F.extra,
      letterSpacing: 1,
      textTransform: 'uppercase',
      marginTop: 12,
      marginBottom: 6,
    },
    input: {
      backgroundColor: C.input,
      borderRadius: R.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: C.text,
      fontSize: 16, letterSpacing: -0.1,
      fontFamily: F.semi,
    },
    avatarRow: { flexDirection: 'row', gap: 10 },
    avatarOption: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      borderRadius: R.md,
      backgroundColor: C.card2,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    avatarActive: { borderColor: C.accent, backgroundColor: C.accentSoft },
  });
