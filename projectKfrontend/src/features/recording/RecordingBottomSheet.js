import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RBottomSheet } from '../../RivalarcUI/components/RBottomSheet';
import { RText } from '../../RivalarcUI/components/RText';
import { RTouch } from '../../RivalarcUI/components/RTouch';
import { RView } from '../../RivalarcUI/components/RView';
import { CreateFlowPanel } from '../../screens/create/core';
import {
  CREATE_FLOW_STATE,
  useVoiceDropCreateFlow,
} from '../../screens/feed/hooks/useVoiceDropCreateFlow';
import { useLiveLocation } from '../../screens/feed/hooks/useLiveLocation';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useRecordingSheetStore } from './recordingSheetStore';

const SNAP_POINTS = ['64%', '90%'];

export const RecordingBottomSheet = () => {
  const insets = useSafeAreaInsets();
  const session = useAuthStore((state) => state.session);
  const settings = useSettingsStore((state) => state.settings);
  const openRequestId = useRecordingSheetStore((state) => state.openRequestId);
  const notifyPublished = useRecordingSheetStore((state) => state.notifyPublished);
  const sheetRef = useRef(null);
  const workflowStartedRef = useRef(false);
  const pendingStartRef = useRef(false);
  const hasEnteredWorkflowRef = useRef(false);
  const uploadCompletedRef = useRef(false);
  const uploadRequestPendingRef = useRef(false);
  const lastHandledOpenRequestRef = useRef(0);
  const [visible, setVisible] = useState(false);
  const [appState, setAppState] = useState(AppState.currentState);
  const [isStarting, setIsStarting] = useState(false);
  const [uploadRequestPending, setUploadRequestPending] = useState(false);

  const locationEnabled = settings?.location?.location_access !== false;
  const locationPrecision = settings?.location?.precision === 'approximate'
    ? 'approximate'
    : 'precise';
  const { location, resolveUploadLocation } = useLiveLocation({
    enabled: locationEnabled,
    precision: locationPrecision,
  });

  const noOp = useCallback(() => {}, []);
  const syncAfterUpload = useCallback(async ({ createdDrop }) => {
    uploadCompletedRef.current = true;
    notifyPublished(createdDrop);
  }, [notifyPublished]);
  const flow = useVoiceDropCreateFlow({
    session,
    location,
    isAppActive: appState === 'active',
    isScreenFocused: visible,
    resolveUploadLocation,
    prependOptimisticDrop: noOp,
    replaceDropById: noOp,
    removeDropById: noOp,
    syncAfterUpload,
  });

  const {
    createState,
    title,
    setTitle,
    statusMessage,
    recordingDurationMs,
    previewDurationMs,
    previewPositionMs,
    isPreviewPlaying,
    uploadProgress,
    uploadProcessing,
    liveWaveform,
    liveFrameIntervalMs,
    waveformPeaks,
    startRecordingSession,
    stopRecordingSession,
    cancelCreateFlow,
    retakeRecording,
    togglePreviewPlayback,
    beginPreviewSeek,
    updatePreviewSeek,
    commitPreviewSeek,
    uploadRecordedDrop,
  } = flow;

  const hasDraft = (
    createState === CREATE_FLOW_STATE.RECORDING ||
    createState === CREATE_FLOW_STATE.PREVIEW
  );
  const isUploading = (
    createState === CREATE_FLOW_STATE.UPLOADING ||
    Boolean(uploadProcessing)
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);

  // Opening and recording are deliberately separate phases. The recording hook
  // rejects starts while its owner is not visible, so wait for the visibility
  // render before invoking the native microphone.
  useEffect(() => {
    if (!openRequestId || lastHandledOpenRequestRef.current === openRequestId) {
      return;
    }
    lastHandledOpenRequestRef.current = openRequestId;
    pendingStartRef.current = createState === CREATE_FLOW_STATE.IDLE;
    hasEnteredWorkflowRef.current = createState !== CREATE_FLOW_STATE.IDLE;
    uploadCompletedRef.current = false;
    setVisible(true);
    sheetRef.current?.present?.();
    AccessibilityInfo.announceForAccessibility('Recording voice drop opened');
  }, [createState, openRequestId]);

  useEffect(() => {
    if (!visible || !pendingStartRef.current || createState !== CREATE_FLOW_STATE.IDLE) {
      return;
    }
    pendingStartRef.current = false;
    workflowStartedRef.current = true;
    setIsStarting(true);
    Promise.resolve(startRecordingSession()).finally(() => setIsStarting(false));
  }, [createState, startRecordingSession, visible]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    if (
      createState === CREATE_FLOW_STATE.RECORDING ||
      createState === CREATE_FLOW_STATE.PREVIEW ||
      createState === CREATE_FLOW_STATE.UPLOADING
    ) {
      hasEnteredWorkflowRef.current = true;
    }
    if (createState === CREATE_FLOW_STATE.PREVIEW) {
      sheetRef.current?.snapToIndex?.(1);
      AccessibilityInfo.announceForAccessibility('Previewing Echo is ready');
    }
    // IDLE also represents microphone startup errors. Close only after the
    // server has confirmed a successful upload and published the created drop.
    if (
      uploadCompletedRef.current &&
      hasEnteredWorkflowRef.current &&
      createState === CREATE_FLOW_STATE.IDLE
    ) {
      uploadCompletedRef.current = false;
      hasEnteredWorkflowRef.current = false;
      workflowStartedRef.current = false;
      setVisible(false);
      sheetRef.current?.dismiss?.();
      AccessibilityInfo.announceForAccessibility('Voice drop posted');
    }
  }, [createState, visible]);

  const discardAndClose = useCallback(async () => {
    await cancelCreateFlow();
    pendingStartRef.current = false;
    hasEnteredWorkflowRef.current = false;
    uploadCompletedRef.current = false;
    workflowStartedRef.current = false;
    setIsStarting(false);
    setVisible(false);
    sheetRef.current?.dismiss?.();
  }, [cancelCreateFlow]);

  const requestDismiss = useCallback(() => {
    if (isUploading || uploadRequestPending) {
      Alert.alert('Upload in progress', 'Please wait for your voice drop to finish posting.');
      return;
    }
    if (!hasDraft) {
      discardAndClose();
      return;
    }
    Alert.alert(
      'Discard this voice drop?',
      'Your current recording will be removed.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: discardAndClose },
      ],
    );
  }, [discardAndClose, hasDraft, isUploading, uploadRequestPending]);

  useEffect(() => {
    if (!visible) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestDismiss();
      return true;
    });
    return () => subscription.remove();
  }, [requestDismiss, visible]);

  const handleDismiss = useCallback(() => {
    if (!hasDraft && !isUploading && !uploadRequestPending && !isStarting) {
      workflowStartedRef.current = false;
      setVisible(false);
    }
  }, [hasDraft, isStarting, isUploading, uploadRequestPending]);

  const retryRecording = useCallback(() => {
    if (createState !== CREATE_FLOW_STATE.IDLE) {
      return;
    }
    workflowStartedRef.current = true;
    setIsStarting(true);
    Promise.resolve(startRecordingSession()).finally(() => setIsStarting(false));
  }, [createState, startRecordingSession]);

  const handleUpload = useCallback(async () => {
    if (uploadRequestPendingRef.current) {
      return;
    }
    uploadRequestPendingRef.current = true;
    setUploadRequestPending(true);
    try {
      await uploadRecordedDrop();
    } finally {
      uploadRequestPendingRef.current = false;
      setUploadRequestPending(false);
    }
  }, [uploadRecordedDrop]);

  const contentStyle = useMemo(() => ({
    paddingHorizontal: 16,
    paddingBottom: Math.max(insets.bottom, 16) + 12,
  }), [insets.bottom]);
  const progressPercent = Math.round(
    Math.max(0, Math.min(1, Number(uploadProgress || 0))) * 100,
  );

  return (
    <RBottomSheet
      ref={sheetRef}
      visible={visible}
      snapPoints={SNAP_POINTS}
      enableDynamicSizing={false}
      enablePanDownToClose={!hasDraft && !isStarting && !isUploading && !uploadRequestPending}
      backdropOpacity={0.62}
      onDismiss={handleDismiss}
      contentContainerStyle={contentStyle}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
    >
      <RView style={styles.header}>
        <RText type="T2" color="textPrimary" weight="semibold">
          {isUploading
            ? 'Posting Echo'
            : createState === CREATE_FLOW_STATE.PREVIEW
              ? 'Previewing Echo'
              : 'Recording voice drop'}
        </RText>
        <RText type="T6" color="textLow" style={styles.subtitle}>
          {isUploading
            ? 'Keep VoiceDrop open while your recording is uploaded.'
            : createState === CREATE_FLOW_STATE.RECORDING
              ? 'Up to 1 minute · tap stop when you are ready'
              : createState === CREATE_FLOW_STATE.PREVIEW
                ? 'Listen, add a caption, and post when it feels right.'
                : 'Preparing microphone…'}
        </RText>
      </RView>

      {createState === CREATE_FLOW_STATE.IDLE ? (
        <RView center style={styles.statePanel}>
          {statusMessage ? (
            <>
              <RText type="T4" color="textPrimary" weight="semibold" center>
                Recording did not start
              </RText>
              <RText type="T6" color="textLow" center style={styles.stateMessage}>
                {statusMessage}
              </RText>
              <RTouch
                onPress={retryRecording}
                accessibilityRole="button"
                accessibilityLabel="Try recording again"
                style={styles.retryButton}
              >
                <RText type="T4" color="textInverse" weight="semibold">
                  Try again
                </RText>
              </RTouch>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" />
              <RText type="T5" color="textLow" center style={styles.stateMessage}>
                Starting your microphone…
              </RText>
            </>
          )}
        </RView>
      ) : isUploading ? (
        <RView center style={styles.statePanel}>
          <ActivityIndicator size="large" />
          <RText type="T3" color="textPrimary" weight="semibold" style={styles.uploadPercent}>
            {`${progressPercent}%`}
          </RText>
          <RText type="T6" color="textLow" center style={styles.stateMessage}>
            {uploadProcessing ? 'Refreshing your nearby feed…' : 'Uploading your voice drop…'}
          </RText>
        </RView>
      ) : (
        <CreateFlowPanel
          createState={createState}
          title={title}
          onChangeTitle={setTitle}
          statusMessage={statusMessage}
          recordingDurationMs={recordingDurationMs}
          liveWaveform={liveWaveform}
          liveFrameIntervalMs={liveFrameIntervalMs}
          waveformPeaks={waveformPeaks}
          previewDurationMs={previewDurationMs}
          previewPositionMs={previewPositionMs}
          isPreviewPlaying={isPreviewPlaying}
          onStopRecording={stopRecordingSession}
          onRetake={retakeRecording}
          onTogglePreviewPlay={togglePreviewPlayback}
          onUpload={handleUpload}
          onPreviewSeekStart={beginPreviewSeek}
          onPreviewSeekChange={updatePreviewSeek}
          onPreviewSeekCommit={commitPreviewSeek}
          onCloseCreate={requestDismiss}
        />
      )}
      {uploadRequestPending && createState === CREATE_FLOW_STATE.PREVIEW ? (
        <RView pointerEvents="auto" style={styles.uploadGuard} />
      ) : null}
    </RBottomSheet>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 6,
    paddingBottom: 16,
  },
  subtitle: {
    marginTop: 5,
  },
  statePanel: {
    minHeight: 190,
    paddingHorizontal: 24,
    paddingVertical: 28,
  },
  stateMessage: {
    marginTop: 12,
    maxWidth: 300,
  },
  retryButton: {
    minWidth: 132,
    minHeight: 48,
    marginTop: 22,
    paddingHorizontal: 20,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#78D6BE',
  },
  uploadPercent: {
    marginTop: 14,
  },
  uploadGuard: {
    ...StyleSheet.absoluteFillObject,
  },
});
