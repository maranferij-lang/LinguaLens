// Language choice: a row that opens into a scrollable list
import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IcCheck, IcChevron } from './icons';
import { LANGS, flagFor, nameFor } from './langs.js';
import { layoutNext } from './motion';
import { CAPS, F, useTheme } from './theme';
import { Glass } from './ui';

export default function LangPicker({ label, hint, value, onChange }) {
  const { C } = useTheme();
  const s = useMemo(() => makeStyles(C), [C]);
  const [open, setOpen] = useState(false);

  function toggle() {
    layoutNext();
    setOpen(!open);
  }
  function select(code) {
    Haptics.selectionAsync();
    toggle();
    if (code !== value) onChange(code);
  }

  return (
    <>
      <Text style={s.label}>{label}</Text>
      <Glass style={{ padding: 0, overflow: 'hidden' }}>
        <Pressable
          style={s.head}
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${nameFor(value)}`}
          accessibilityState={{ expanded: open }}
        >
          <Text style={{ fontSize: 22 }}>{flagFor(value)}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.value}>{nameFor(value)}</Text>
            {hint ? <Text style={s.hint}>{hint}</Text> : null}
          </View>
          <View style={open ? { transform: [{ rotate: '180deg' }] } : null}>
            <IcChevron color={C.dim} />
          </View>
        </Pressable>

        {open ? (
          <ScrollView style={s.list} nestedScrollEnabled>
            {LANGS.map((l) => {
              const active = value === l.code;
              return (
                <Pressable
                  key={l.code}
                  style={[s.row, active && { backgroundColor: C.accentSoft }]}
                  onPress={() => select(l.code)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={{ fontSize: 18 }}>{l.flag}</Text>
                  <Text style={[s.name, active && { opacity: 1, fontFamily: F.bold }]}>{l.name}</Text>
                  {active ? <IcCheck color={C.accent} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </Glass>
    </>
  );
}

const makeStyles = (C) =>
  StyleSheet.create({
    label: { color: C.faint, ...CAPS, fontSize: 12, marginBottom: 8, marginTop: 20, marginLeft: 4 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
    value: { color: C.text, fontSize: 16, letterSpacing: -0.1, fontFamily: F.bold },
    hint: { color: C.dim, fontSize: 12, marginTop: 2, fontFamily: F.reg },
    list: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.sep, maxHeight: 210 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
    name: { color: C.text, fontSize: 15, flex: 1, opacity: 0.85, fontFamily: F.semi },
  });
