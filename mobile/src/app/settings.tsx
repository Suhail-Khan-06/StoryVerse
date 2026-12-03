import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, focusRing, IconButton, type InteractionState } from '@/components/Button';
import { Page } from '@/components/Page';
import { getEndpoints } from '@/services/config';
import { useConnectivityStore } from '@/stores/connectivityStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { usePreferencesStore, type MotionPreference } from '@/stores/preferencesStore';
import { useProgressStore } from '@/stores/progressStore';
import { colors, radii, space } from '@/theme/tokens';

export default function SettingsScreen() {
  const router = useRouter();
  const muted = usePreferencesStore((s) => s.muted);
  const setMuted = usePreferencesStore((s) => s.setMuted);
  const motion = usePreferencesStore((s) => s.motion);
  const setMotion = usePreferencesStore((s) => s.setMotion);
  const clearHistory = useProgressStore((s) => s.clearHistory);
  const resetProgress = useProgressStore((s) => s.resetAll);
  const clearWatchlist = useLibraryStore((s) => s.clear);
  const connectivity = useConnectivityStore((s) => s.status);
  const endpoints = getEndpoints();

  return (
    <Page
      title="Settings"
      testID="settings-screen"
      headerRight={<IconButton icon="x" accessibilityLabel="Close settings" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} testID="settings-close" />}
      contentStyle={styles.content}
    >
      <Group title="Playback">
        <Row label="Mute sound" hint="Remembered between sessions. Starting muted also lets videos autoplay in browsers that block sound.">
          <Switch
            value={muted}
            onValueChange={setMuted}
            accessibilityLabel="Mute sound"
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.text}
            testID="pref-muted"
          />
        </Row>
      </Group>

      <Group title="Accessibility">
        <Row label="Motion" hint="Reduce animation for overlays, controls and loading placeholders.">
          <Segmented<MotionPreference>
            value={motion}
            onChange={setMotion}
            options={[
              { value: 'system', label: 'Follow system' },
              { value: 'reduce', label: 'Reduce' },
            ]}
          />
        </Row>
      </Group>

      <Group title="Your data" caption="Progress, history and watchlist are stored only on this device.">
        <ConfirmRow label="Clear watch history" onConfirm={clearHistory} testID="clear-history" />
        <ConfirmRow
          label="Reset all progress and endings"
          onConfirm={() => {
            resetProgress();
            clearWatchlist();
          }}
          testID="reset-all"
        />
      </Group>

      <Group title="About">
        <AppText variant="small" tone="muted">
          StoryVerse {Constants.expoConfig?.version ?? ''} · Catalogue:{' '}
          {connectivity === 'live' ? 'live API' : connectivity === 'unknown' ? 'not loaded yet' : 'bundled copy'}
        </AppText>
        <AppText variant="small" tone="faint" selectable>
          API: {endpoints.apiBaseUrl ?? `not configured (${endpoints.reason ?? 'unknown'})`}
        </AppText>
      </Group>
    </Page>
  );
}

function Group({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <AppText variant="label" tone="muted" accessibilityRole="header">
        {title}
      </AppText>
      {caption ? (
        <AppText variant="small" tone="muted">
          {caption}
        </AppText>
      ) : null}
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <AppText variant="bodyStrong">{label}</AppText>
        {hint ? (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function ConfirmRow({ label, onConfirm, testID }: { label: string; onConfirm: () => void; testID: string }) {
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(false);
  return (
    <View style={styles.row}>
      <AppText variant="bodyStrong" style={styles.rowText}>
        {done ? `${label} — done` : label}
      </AppText>
      {armed ? (
        <View style={styles.confirm}>
          <Button label="Cancel" variant="ghost" onPress={() => setArmed(false)} />
          <Button
            label="Confirm"
            variant="secondary"
            onPress={() => {
              onConfirm();
              setArmed(false);
              setDone(true);
            }}
            testID={`${testID}-confirm`}
          />
        </View>
      ) : (
        <Button label="Clear" variant="secondary" onPress={() => { setArmed(true); setDone(false); }} accessibilityLabel={label} testID={testID} />
      )}
    </View>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.value === value }}
          onPress={() => onChange(o.value)}
          style={(s) => [styles.segment, o.value === value && styles.segmentOn, focusRing(s as InteractionState)]}
        >
          <AppText variant="small" style={{ color: o.value === value ? colors.onAccent : colors.text }}>
            {o.label}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { maxWidth: 720, gap: space.x3 },
  group: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radii.md, paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md, minHeight: 64, flexWrap: 'wrap' },
  rowText: { flex: 1, minWidth: 180, gap: 2 },
  confirm: { flexDirection: 'row', gap: space.xs },
  segmented: { flexDirection: 'row', backgroundColor: colors.bg, borderRadius: radii.md, padding: 3 },
  segment: { paddingHorizontal: space.md, minHeight: 40, justifyContent: 'center', borderRadius: radii.sm },
  segmentOn: { backgroundColor: colors.accent },
});
