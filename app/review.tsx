import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';

import { applyAudioSession } from '@/audio/audioSession';
import { AccessibleButton, EmptyState, Icon, Screen, ScreenHeader } from '@/components';
import { Meter } from '@/components/Sapphire';
import { cardStyle } from '@/components/cardStyle';
import { cues } from '@/cues';
import { hasMicrophonePermission, hasSpeechPermission } from '@/features/permissions/permissions';
import { deleteRecording, saveToPhotos } from '@/features/recording/files';
import { shareRecording } from '@/features/recording/share';
import { recordingResults, recordingSummary } from '@/features/recording/summary';
import { claimSpeech } from '@/features/voice/speechLease';
import type { VoiceCommand } from '@/features/voice/commands';
import { useVoiceCommands } from '@/features/voice/useVoiceCommands';
import { useAppActive } from '@/hooks/useAppActive';
import { strings } from '@/i18n';
import { useRecordingHistory } from '@/store/recordingHistory';
import { useSession } from '@/store/sessionStore';
import { useSettings } from '@/store/settingsStore';
import { captureFont, captureType, useSolidControls, useTheme } from '@/theme';
import type { RecordingInfo } from '@/store/sessionStore';

const t = strings.review;

export default function ReviewScreen() {
  const { colors, spacing } = useTheme();
  const solid = useSolidControls();
  const finish = solid ? 'solid' : 'matte';
  const recording = useSession((s) => s.lastRecording);
  const detailed = useSettings((s) => s.verbosity === 'detailed');
  const isFocused = useIsFocused();
  const appActive = useAppActive();
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const mounted = useRef(true);
  const live = useRef({ isFocused, appActive });
  const [speechAllowed, setSpeechAllowed] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    live.current = { isFocused, appActive };
  });
  useEffect(() => {
    if (isFocused && appActive) void hasSpeechPermission().then(setSpeechAllowed);
  }, [isFocused, appActive]);

  useFocusEffect(
    useCallback(() => {
      applyAudioSession();
      const current = useSession.getState().lastRecording;
      cues.say({
        id: `sys.review.${current?.uri ?? 'empty'}`,
        category: 'system',
        text: current
          ? `${t.title}. ${recordingSummary(current, useSettings.getState().verbosity === 'detailed')} ${current.savedToPhotos ? t.saved : current.autoSaveResult === 'denied' ? t.saveDenied : current.autoSaveResult === 'failed' ? t.saveFailed : t.nextSteps}`
          : `${t.title}. ${t.empty}`,
        force: true,
      });
      return () => {
        cues.clearCategory('system');
      };
    }, []),
  );

  /** Resolves true once the video is in Photos. */
  const save = useCallback(async (): Promise<boolean> => {
    const current = useSession.getState().lastRecording;
    if (!current || operation.current) return false;
    if (current.savedToPhotos) {
      cues.say({ id: 'sys.alreadySaved', category: 'system', text: t.alreadySaved, force: true });
      return true;
    }
    operation.current = true;
    setBusy(true);
    try {
      const result = await saveToPhotos(current.uri, true);
      if (result === 'saved' && useSession.getState().lastRecording?.uri === current.uri)
        useSession.getState().markSaved();
      if (!mounted.current || !live.current.isFocused || !live.current.appActive)
        return result === 'saved';
      cues.say({
        id: `sys.save.${current.uri}.${result}`,
        category: 'system',
        text: result === 'saved' ? t.saved : result === 'denied' ? t.saveDenied : t.saveFailed,
        earcon: result === 'saved' ? 'saved' : 'error',
        haptic: result === 'saved' ? 'single' : 'double',
        force: true,
      });
      return result === 'saved';
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }, []);

  const share = useCallback(async () => {
    const current = useSession.getState().lastRecording;
    if (!current || operation.current) return;
    let release: () => void;
    try {
      release = claimSpeech('review.share');
    } catch {
      cues.say({ id: 'sys.review.busy', category: 'system', text: t.busy, force: true });
      return;
    }
    operation.current = true;
    setBusy(true);
    cues.clear();
    try {
      // Capture has already moved this file into app storage before Review is shown.
      const result = await shareRecording(
        current.uri,
        () => mounted.current && live.current.isFocused && live.current.appActive,
      );
      if (
        result !== 'opened' &&
        result !== 'cancelled' &&
        mounted.current &&
        live.current.isFocused &&
        live.current.appActive
      )
        cues.say({
          id: `sys.share.${result}`,
          category: 'system',
          force: true,
          earcon: 'error',
          text:
            result === 'missing'
              ? t.shareMissing
              : result === 'unavailable'
                ? t.shareUnavailable
                : t.shareFailed,
        });
    } finally {
      operation.current = false;
      setBusy(false);
      if (mounted.current && live.current.isFocused && live.current.appActive) applyAudioSession();
      release();
    }
  }, []);

  const play = useCallback((analyse = false) => {
    if (operation.current || !useSession.getState().lastRecording) return;
    router.push({ pathname: '/playback', params: { analyse: analyse ? '1' : '0' } });
  }, []);

  const navigation = useNavigation();
  const asking = useRef(false);
  const leaving = useRef(false);
  const removeRecording = useCallback(() => {
    const current = useSession.getState().lastRecording;
    if (current) {
      deleteRecording(current.uri);
      useRecordingHistory.getState().forget(current.uri);
    }
    useSession.getState().setLastRecording(null);
  }, []);
  /** Never lose a video without asking: run `leave` now, or after Save or Delete. */
  const confirmLeave = useCallback(
    (leave: () => void) => {
      if (operation.current || asking.current) return;
      const go = () => {
        leaving.current = true;
        leave();
      };
      const current = useSession.getState().lastRecording;
      if (!current || current.savedToPhotos) {
        go();
        return;
      }
      asking.current = true;
      cues.clear();
      const answer = (action?: () => void) => () => {
        if (!asking.current) return;
        asking.current = false;
        action?.();
      };
      const ask = t.unsaved;
      Alert.alert(
        ask.title,
        ask.message,
        [
          { text: ask.stay, style: 'cancel', onPress: answer() },
          {
            text: ask.delete,
            style: 'destructive',
            onPress: answer(() => {
              removeRecording();
              go();
            }),
          },
          {
            text: ask.save,
            onPress: answer(() => {
              void save().then((saved) => {
                if (saved && mounted.current) go();
              });
            }),
          },
        ],
        { cancelable: true, onDismiss: answer() },
      );
    },
    [removeRecording, save],
  );
  // Covers the phone's back button and swipe.
  usePreventRemove(recording !== null && !recording.savedToPhotos, ({ data }) => {
    const leave = () => navigation.dispatch(data.action);
    if (leaving.current) leave();
    else confirmLeave(leave);
  });
  const retake = useCallback(
    () =>
      confirmLeave(() => {
        removeRecording();
        if (router.canGoBack()) router.back();
        else router.replace('/camera');
      }),
    [confirmLeave, removeRecording],
  );

  const onCommand = useCallback(
    (command: VoiceCommand) => {
      switch (command.type) {
        case 'playVideo':
          play();
          return;
        case 'analyseVoice':
          play(true);
          return;
        case 'saveVideo':
          void save();
          return;
        case 'postVideo':
          void share();
          return;
        case 'retakeVideo':
          retake();
          return;
        case 'help':
          cues.say({
            id: 'sys.help',
            category: 'system',
            text: strings.voice.help.review,
            force: true,
          });
          return;
        default:
          cues.say({
            id: 'sys.reviewOnly',
            category: 'system',
            text: strings.voice.cameraOnly,
            force: true,
          });
      }
    },
    [play, retake, save, share],
  );

  useVoiceCommands(
    isFocused &&
      appActive &&
      !busy &&
      speechAllowed &&
      hasMicrophonePermission() &&
      recording !== null,
    onCommand,
  );

  return (
    <Screen lighting={solid ? 'off' : 'default'}>
      <ScreenHeader titleStyle={captureFont} announce={false} title={t.title} hideBack />
      {recording ? (
        <>
          <ResultsList solid={solid} recording={recording} detailed={detailed} />
          {!recording.savedToPhotos && recording.autoSaveResult === 'denied' ? (
            <Text
              style={[
                captureType.body,
                captureFont,
                { color: colors.textPrimary, marginBottom: spacing.md },
              ]}
            >
              {t.saveDenied}
            </Text>
          ) : null}
          <AccessibleButton
            finish={finish}
            variant="primary"
            icon="play"
            label={t.play.label}
            hint={t.play.hint}
            onPress={() => play()}
            disabled={busy}
            testID="review-play"
          />
          <AccessibleButton
            finish={finish}
            icon="refresh-outline"
            label={t.retake.label}
            hint={t.retake.hint}
            onPress={retake}
            disabled={busy}
            testID="review-retake"
          />
          {recording.savedToPhotos ? (
            <Text
              testID="review-saved"
              style={[
                captureType.secondary,
                captureFont,
                { color: colors.textPrimary, textAlign: 'center', marginVertical: spacing.md },
              ]}
            >
              {t.savedLabel}
            </Text>
          ) : (
            <AccessibleButton
              finish={finish}
              icon="download-outline"
              label={t.save.label}
              hint={t.save.hint}
              onPress={() => void save()}
              disabled={busy}
              testID="review-save"
            />
          )}
          <AccessibleButton
            finish={finish}
            icon="share-outline"
            label={t.share.label}
            hint={t.share.hint}
            onPress={() => void share()}
            disabled={busy}
            testID="review-share"
          />
        </>
      ) : (
        <>
          <EmptyState icon="film-outline" title={t.empty} />
          <AccessibleButton
            finish={finish}
            icon="refresh-outline"
            label={t.retake.label}
            hint={t.retake.hint}
            onPress={retake}
            testID="review-retake"
          />
        </>
      )}
    </Screen>
  );
}

/** Results as a grouped list: one short row each, unmeasured items in one closing line. */
function ResultsList({
  recording,
  detailed,
  solid,
}: {
  recording: RecordingInfo;
  detailed: boolean;
  solid: boolean;
}) {
  const theme = useTheme();
  const { colors, spacing } = theme;
  const { width, height, fontScale } = useWindowDimensions();
  const { rows, missing } = recordingResults(recording, detailed);
  const metric = rows.find((row) => row.label === t.results.inFrame);
  const percent = recording.recordingSummary?.inFramePercent;
  const size = Math.min(272, width - 64, height * 0.31);
  const showMeter = metric && percent != null && size >= 192 * fontScale;
  const remaining = showMeter ? rows.filter((row) => row !== metric) : rows;
  return (
    <>
      {showMeter ? (
        <View style={{ alignItems: 'center', marginBottom: spacing.md }}>
          <View
            testID="review-meter"
            accessible
            accessibilityLabel={[metric.label, metric.value].join(', ')}
            style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
          >
            <Meter value={percent} light={theme.scheme === 'light'} solid={solid} />
            <Text
              accessible={false}
              style={[captureType.score, captureFont, { color: colors.textPrimary }]}
            >
              {metric.value}
            </Text>
            <Text
              accessible={false}
              style={[captureType.action, captureFont, { color: colors.textPrimary }]}
            >
              {t.results.inFrameShort}
            </Text>
          </View>
          {metric.tip ? (
            <Text
              style={[
                captureType.secondary,
                captureFont,
                { textAlign: 'center', color: colors.textSecondary },
              ]}
            >
              {metric.tip}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View
        style={[
          cardStyle(theme),
          theme.scheme === 'dark' && {
            ...(solid ? { boxShadow: undefined, backgroundColor: theme.colors.surface } : null),
            borderRadius: 26,
          },
          { marginBottom: spacing.lg, borderColor: solid ? colors.textPrimary : colors.divider },
        ]}
        testID="review-results"
      >
        {remaining.map((row, index) => (
          <View key={row.label}>
            <View
              accessible
              accessibilityLabel={`${row.label}, ${row.value}${row.tip && row !== metric ? `. ${row.tip}` : ''}`}
              style={[
                styles.row,
                {
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.sm + 4,
                  borderTopWidth: index ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: colors.divider,
                },
              ]}
            >
              {row.label === t.results.length || row.label === t.results.smiling ? (
                <View style={{ marginRight: spacing.sm }}>
                  <Icon
                    name={row.label === t.results.length ? 'film-outline' : 'happy-outline'}
                    size={23}
                    color={colors.textPrimary}
                  />
                </View>
              ) : null}
              <Text
                style={[captureType.body, captureFont, styles.label, { color: colors.textPrimary }]}
              >
                {row.label}
              </Text>
              <View style={styles.value}>
                <Text
                  style={[
                    captureType.action,
                    captureFont,
                    { color: colors.textPrimary, textAlign: 'right' },
                  ]}
                >
                  {row.value}
                </Text>
                {row.tip && row !== metric ? (
                  <Text
                    style={[
                      captureType.body,
                      captureFont,
                      { color: colors.accent, textAlign: 'right' },
                    ]}
                  >
                    {row.tip}
                  </Text>
                ) : null}
              </View>
            </View>
            {row === metric && row.tip ? (
              <Text
                style={[
                  captureType.secondary,
                  captureFont,
                  {
                    color: colors.textSecondary,
                    paddingHorizontal: spacing.md,
                    paddingBottom: spacing.sm,
                  },
                ]}
              >
                {row.tip}
              </Text>
            ) : null}
          </View>
        ))}
        {missing.length ? (
          <View
            accessible
            accessibilityLabel={strings.review.results.spokenMissing(
              missing.map((name) => name.toLowerCase()),
            )}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 4,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.divider,
            }}
          >
            <Text style={[captureType.body, captureFont, { color: colors.textSecondary }]}>
              {strings.review.results.spokenMissing(missing.map((name) => name.toLowerCase()))}
            </Text>
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  label: { flexGrow: 1, flexShrink: 1, marginRight: 12 },
  value: { flexShrink: 1, alignItems: 'flex-end' },
});
