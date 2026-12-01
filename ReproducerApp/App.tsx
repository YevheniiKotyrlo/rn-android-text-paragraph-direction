import { useEffect } from 'react';
import { I18nManager, StatusBar, StyleSheet, Text, View } from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

// U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE, as Intl.MessageFormat and
// ICU wrap a placeholder's value, and U+200F RIGHT-TO-LEFT MARK.
const FSI = '\u2068';
const PDI = '\u2069';
const RLM = '\u200F';

// Takes effect from the app's next start.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

type Row = {
  readonly label: string;
  readonly before?: string;
  readonly first: string;
  readonly second: string;
  readonly writingDirectionRtl?: boolean;
};

// Each row is "<FSI>first<PDI> – <FSI>second<PDI>", the first value red and the second blue.
// In a right-to-left paragraph the first value is on the right.
const rows: readonly Row[] = [
  { label: 'isolated names', first: 'Anna', second: 'Bob' },
  {
    label: 'isolated names, writingDirection rtl',
    first: 'Anna',
    second: 'Bob',
    writingDirectionRtl: true,
  },
  {
    label: 'isolated Arabic dates',
    first: '١١ يناير',
    second: '١٧ يناير ٢٠٢٥',
  },
  {
    label: 'control: RLM, then isolated names',
    before: RLM,
    first: 'Anna',
    second: 'Bob',
  },
];

function App() {
  useEffect(() => {
    console.log(`isRTL: ${I18nManager.isRTL}`);
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      <Rows />
    </SafeAreaProvider>
  );
}

function Rows() {
  const safeAreaInsets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { paddingTop: safeAreaInsets.top + 16 }]}>
      <Text style={styles.caption}>
        I18nManager.isRTL: {String(I18nManager.isRTL)}
      </Text>
      {rows.map(row => (
        <View key={row.label} style={styles.row}>
          <Text style={styles.caption}>{row.label}</Text>
          <Text
            accessible
            accessibilityLabel={row.label}
            style={[
              styles.sample,
              row.writingDirectionRtl ? styles.writingDirectionRtl : null,
            ]}
          >
            {row.before ?? ''}
            <Text style={styles.first}>{FSI + row.first + PDI}</Text>
            {' – '}
            <Text style={styles.second}>{FSI + row.second + PDI}</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 16,
    backgroundColor: '#ffffff',
  },
  row: {
    marginTop: 24,
  },
  caption: {
    fontSize: 12,
    color: '#57606a',
  },
  sample: {
    fontSize: 32,
    color: '#000000',
  },
  writingDirectionRtl: {
    writingDirection: 'rtl',
  },
  first: {
    color: '#ff0000',
  },
  second: {
    color: '#0000ff',
  },
});

export default App;
