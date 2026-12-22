// Error boundary: a crash while drawing gives a clear message and a way out
// instead of a white screen, and reaches our metrics.
import { getLocales } from 'expo-localization';
import { Component } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MascotBob } from './Mascot';
import { makeT } from './i18n';
import { F, R, THEMES, type } from './theme';
import { trackCrash } from './track';
import { GradBtn } from './ui';

export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('LinguaLens crash:', error, info?.componentStack);
    trackCrash(error, 'render' + String(info?.componentStack || '').slice(0, 300));
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    // The theme and the language are not taken from the app: it may be what has crashed
    const C = THEMES.light.C;
    const t = makeT(getLocales()[0]?.languageCode);
    return (
      <View style={[s.root, { backgroundColor: C.bg }]}>
        <MascotBob pose="encourage" size={150} />
        <Text style={[s.title, { color: C.text }]}>{t('crashTitle')}</Text>
        <Text style={[s.text, { color: C.dim }]}>{t('crashText')}</Text>
        {__DEV__ ? (
          <ScrollView style={[s.dev, { backgroundColor: C.card2 }]} contentContainerStyle={{ padding: 12 }}>
            <Text style={{ color: C.text, fontSize: 11, fontFamily: 'Menlo' }}>{String(error?.stack || error)}</Text>
          </ScrollView>
        ) : null}
        <GradBtn title={t('retry')} onPress={() => this.setState({ error: null })} style={s.btn} />
      </View>
    );
  }
}

const s = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  title: { ...type(26, F.extra), marginTop: 10, textAlign: 'center' },
  text: { ...type(15, F.reg), textAlign: 'center', marginTop: 8 },
  dev: { alignSelf: 'stretch', maxHeight: 220, marginTop: 20, borderRadius: R.md },
  btn: { alignSelf: 'stretch', marginTop: 24 },
});
