// Sign in / sign up / reset a forgotten password with a code from an email
import { useMemo, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiForgot } from './api';
import { authErrorText, login, register, resetPassword } from './auth';
import { openLegal } from './links';
import { IcEye } from './icons';
import { MascotBob } from './Mascot';
import { LogoRow } from './Logo';
import { FadeIn, GradBtn, Press } from './ui';
import { EASE, layoutNext, useReducedMotion } from './motion';
import { F, R, useTheme } from './theme';

export default function AuthScreen({ t, onDone }) {
  const { C, SHADOW } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);

  const [mode, setMode] = useState('login'); // login | register | forgot | reset
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);

  const shake = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const emailRef = useRef(null);
  const passRef = useRef(null);

  function switchMode(next) {
    Haptics.selectionAsync();
    layoutNext();
    setError('');
    setMode(next);
  }

  // Sign-in error: a short shake of the form. Each next step is weaker,
  // so the motion fades out like a real object instead of jerking in even pulses.
  // With "reduce motion" only the haptics remain: shaking causes nausea.
  function shakeForm() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    if (reduced) return;
    Animated.sequence(
      [1, -0.7, 0.4, -0.15, 0].map((v) =>
        Animated.timing(shake, { toValue: v, duration: 55, easing: EASE.inOut, useNativeDriver: true })
      )
    ).start();
  }

  async function submit() {
    if (busy) return;
    setError('');
    const em = email.trim();
    if (!em || (mode !== 'forgot' && !password) || (mode === 'reset' && !code.trim())) {
      setError(t('errFillAll'));
      shakeForm();
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await apiForgot(em, t.lang);
        setPassword('');
        switchMode('reset');
        return;
      }
      const user =
        mode === 'register' ? await register(em, password, name.trim())
        : mode === 'reset' ? await resetPassword(em, code.trim(), password)
        : await login(em, password);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone(user, mode === 'register');
    } catch (e) {
      setError(authErrorText(e, t));
      shakeForm();
    } finally {
      setBusy(false);
    }
  }

  const recovery = mode === 'forgot' || mode === 'reset';
  const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-9, 9] });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <FadeIn style={{ alignItems: 'center' }}>
          <MascotBob pose="wave" size={110} />
          <LogoRow size={30} style={{ marginTop: 4 }} />
          <Text style={s.tagline}>{t('authTagline')}</Text>
        </FadeIn>

        <Animated.View style={{ transform: [{ translateX }] }}>
          <FadeIn delay={45}>
            {recovery ? <Text style={s.recTitle} accessibilityRole="header">{t('forgotTitle')}</Text> : (
            <View style={s.segment}>
              {['login', 'register'].map((m) => {
                const active = mode === m;
                return (
                  <Pressable
                    key={m}
                    style={[s.segmentBtn, active && s.segmentBtnActive]}
                    onPress={() => switchMode(m)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[s.segmentText, active && s.segmentTextActive]}>
                      {t(m === 'login' ? 'signIn' : 'signUp')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            )}

            <View style={[s.card, SHADOW]}>
              {mode === 'register' ? (
                <>
                  <Text style={s.label}>{t('yourName')}</Text>
                  <TextInput
                    style={s.input}
                    value={name}
                    onChangeText={setName}
                    placeholder={t('namePlaceholder')}
                    placeholderTextColor={C.faint}
                    autoCapitalize="words"
                    maxLength={40}
                    textContentType="name"
                    accessibilityLabel={t('yourName')}
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </>
              ) : null}

              {recovery ? <Text style={s.recText}>{mode === 'forgot' ? t('forgotText') : t('codeText', { e: email.trim() })}</Text> : null}

              {mode === 'reset' ? (
                <>
                  <Text style={s.label}>{t('code')}</Text>
                  <TextInput
                    style={s.input}
                    value={code}
                    onChangeText={setCode}
                    placeholder="000000"
                    placeholderTextColor={C.faint}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    maxLength={6}
                    accessibilityLabel={t('code')}
                  />
                </>
              ) : (
              <>
              <Text style={s.label}>{t('email')}</Text>
              <TextInput
                ref={emailRef}
                style={s.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={C.faint}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType={mode === 'login' ? 'username' : 'emailAddress'}
                autoComplete="email"
                accessibilityLabel={t('email')}
                returnKeyType={mode === 'forgot' ? 'send' : 'next'}
                onSubmitEditing={() => (mode === 'forgot' ? submit() : passRef.current?.focus())}
              />
              </>
              )}

              {mode !== 'forgot' ? (
              <>
              <Text style={s.label}>{t(mode === 'reset' ? 'newPassword' : 'password')}</Text>
              <View style={s.passWrap}>
                <TextInput
                  ref={passRef}
                  accessibilityLabel={t(mode === 'reset' ? 'newPassword' : 'password')}
                  style={[s.input, { flex: 1, paddingRight: 46 }]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={C.faint}
                  secureTextEntry={!showPass}
                  autoCapitalize="none"
                  autoCorrect={false}
                  textContentType={mode === 'login' ? 'password' : 'newPassword'}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                />
                <Pressable
                  style={s.eyeBtn}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('showPassword')}
                  accessibilityState={{ checked: showPass }}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setShowPass((v) => !v);
                  }}
                >
                  <IcEye size={20} color={C.faint} off={showPass} />
                </Pressable>
              </View>
              {mode !== 'login' ? <Text style={s.hint}>{t('passwordHint')}</Text> : null}
              </>
              ) : null}

              {error ? <Text style={s.error} accessibilityRole="alert">{error}</Text> : null}

              <View style={{ marginTop: 16 }}>
                <GradBtn
                  title={t({ login: 'signIn', register: 'createAccount', forgot: 'sendCode', reset: 'setPassword' }[mode])}
                  onPress={submit}
                  busy={busy}
                />
              </View>

              {mode === 'login' || recovery ? (
                <Press style={s.forgot} onPress={() => switchMode(mode === 'login' ? 'forgot' : 'login')}>
                  <Text style={s.forgotText}>{t(mode === 'login' ? 'forgot' : 'back')}</Text>
                </Press>
              ) : null}
            </View>

            <Press style={s.skipBtn} onPress={() => onDone(null)}>
              <Text style={s.skipText}>{t('continueGuest')}</Text>
            </Press>
            <View style={s.legal}>
              {['privacy', 'terms'].map((p) => (
                <Press key={p} hitSlop={10} onPress={() => openLegal(p, t)} accessibilityRole="link">
                  <Text style={s.legalText}>{t(p)}</Text>
                </Press>
              ))}
            </View>
          </FadeIn>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    scroll: { paddingHorizontal: 24, justifyContent: 'center', flexGrow: 1 },
    tagline: {
      color: C.dim,
      fontSize: 15,
      fontFamily: F.reg,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: 22,
      lineHeight: 21,
    },
    segment: {
      flexDirection: 'row',
      backgroundColor: C.card2,
      borderRadius: R.md,
      padding: 3,
      marginBottom: 14,
    },
    segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: R.md - 3, alignItems: 'center' },
    segmentBtnActive: { backgroundColor: C.card },
    segmentText: { color: C.dim, fontSize: 15, fontFamily: F.semi },
    segmentTextActive: { color: C.text, fontFamily: F.extra },
    card: { backgroundColor: C.card, borderRadius: R.xl, padding: 18 },
    label: {
      color: C.faint,
      fontSize: 11,
      fontFamily: F.extra,
      letterSpacing: 1,
      textTransform: 'uppercase',
      marginBottom: 6,
      marginTop: 10,
    },
    input: {
      backgroundColor: C.input,
      borderRadius: R.md,
      paddingHorizontal: 14,
      paddingVertical: 13,
      color: C.text,
      fontSize: 16, letterSpacing: -0.1,
      fontFamily: F.semi,
    },
    passWrap: { flexDirection: 'row', alignItems: 'center' },
    eyeBtn: { position: 'absolute', right: 6, padding: 10 },
    hint: { color: C.faint, fontSize: 12, fontFamily: F.reg, marginTop: 8 },
    error: {
      color: C.red,
      fontSize: 13,
      fontFamily: F.semi,
      marginTop: 12,
      lineHeight: 18,
    },
    recTitle: { color: C.text, fontSize: 22, fontFamily: F.extra, textAlign: 'center', marginBottom: 14 },
    recText: { color: C.dim, fontSize: 14, lineHeight: 20, fontFamily: F.reg },
    forgot: { alignItems: 'center', paddingTop: 16, paddingBottom: 2 },
    forgotText: { color: C.accent, fontSize: 14, fontFamily: F.bold },
    legal: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 6 },
    legalText: { color: C.dim, fontSize: 12, fontFamily: F.semi },
    skipBtn: { marginTop: 12, paddingVertical: 12, alignItems: 'center' },
    skipText: { color: C.dim, fontSize: 15, fontFamily: F.semi },
  });
