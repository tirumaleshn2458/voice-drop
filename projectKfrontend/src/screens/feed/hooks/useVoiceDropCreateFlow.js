import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Audio as AudioCompressor, getFileSize } from 'react-native-compressor';

import { appLogger } from '../../../utils/logger';
import {
  IOS_PREFERRED_UPLOAD_CONTENT_TYPE,
  IOS_PREFERRED_UPLOAD_EXTENSION,
  buildAudioUploadFilename,
  inferAudioContentType,
  inferAudioExtension,
} from '../../../utils/audioFormat';
import {
  cancelAudioRecording,
  startAudioRecording,
  stopAudioRecording,
} from '../../../services/audio/audioRecorder';
import {
  audioPlayback,
  useAudioPlaybackStore,
} from '../../../services/audio/audioPlayback';
import {
  createVoiceDrop,
  normalizeFileUri,
  requestVoiceDropUploadUrl,
  uploadVoiceDropAudio,
} from '../services/voiceDropCreateApi';
import { APP_CONFIG } from '../../../config';

export const CREATE_FLOW_STATE = Object.freeze({
  IDLE: 'idle',
  RECORDING: 'recording',
  PREVIEW: 'preview',
  UPLOADING: 'uploading',
});

const MIN_PREVIEW_DURATION_MS = 500;
const MAX_RECORDING_DURATION_MS = Math.max(5000, Number(APP_CONFIG?.media?.audio?.maxDurationMs || 60000));
const DEFAULT_UPLOAD_FOLDER = `${APP_CONFIG?.media?.audio?.uploadFolder || 'voice-drops'}`.trim() || 'voice-drops';
const MAX_UPLOAD_FILE_BYTES = Math.max(1024 * 1024, Number(APP_CONFIG?.media?.audio?.maxUploadBytes || (25 * 1024 * 1024)));
const LIVE_CENTER_BAR_LIMIT = 220;
const LIVE_PEAK_WINDOW_SIZE = 24;
const LIVE_WAVEFORM_UI_INTERVAL_MS = Math.max(
  80,
  Number(APP_CONFIG?.behavior?.recordingUiUpdateIntervalMs || 120),
);
const RECORDING_DURATION_UPDATE_STEP_MS = Math.max(
  80,
  Number(APP_CONFIG?.behavior?.recordingDurationUpdateStepMs || 120),
);
const STORED_WAVEFORM_BAR_COUNT = 64;
const MAX_WAVEFORM_PEAKS = 256;
const UPLOAD_PROGRESS_UI_INTERVAL_MS = Math.max(
  80,
  Number(APP_CONFIG?.behavior?.uploadProgressUiIntervalMs || 120),
);
const UPLOAD_PROGRESS_MIN_DELTA = 0.03;

const devLog = (...args) => {
  if (__DEV__) {
    console.log(...args);
  }
};

const clampDurationMs = (value) => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.max(0, Math.floor(parsed));
};

const clampPeak = (value) => {
  const parsed = Number(value || 0);
  if (!Number.isFinite(parsed)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(parsed)));
};

const downsamplePeaks = (samples, targetCount) => {
  if (!Array.isArray(samples) || samples.length === 0 || targetCount <= 0) {
    return [];
  }

  const sanitized = samples
    .map((entry) => clampPeak(entry))
    .slice(0, MAX_WAVEFORM_PEAKS * 8);

  if (sanitized.length === 0) {
    return [];
  }

  const output = [];
  const chunkSize = sanitized.length / targetCount;
  for (let i = 0; i < targetCount; i += 1) {
    const start = Math.floor(i * chunkSize);
    const end = Math.floor((i + 1) * chunkSize);
    const bucket = sanitized.slice(start, Math.max(end, start + 1));
    const peak = bucket.reduce((max, current) => (current > max ? current : max), 0);
    output.push(clampPeak(peak));
  }

  return output.slice(0, MAX_WAVEFORM_PEAKS);
};

const spectrumFrameToPeak = (frame) => {
  const bins = Array.isArray(frame?.bins) ? frame.bins : [];
  const rms = Number(frame?.rms || 0);

  if (bins.length === 0 && !Number.isFinite(rms)) {
    return 0;
  }

  let weightedEnergy = 0;
  let totalWeight = 0;
  for (let index = 0; index < bins.length; index += 1) {
    const rawBin = Number(bins[index] || 0);
    const magnitude = Number.isFinite(rawBin) ? Math.max(0, rawBin) : 0;
    const weight = index < 6 ? 1.15 : index < 20 ? 1.0 : index < 42 ? 0.86 : 0.72;
    weightedEnergy += magnitude * weight;
    totalWeight += weight;
  }

  // The lightweight recording path intentionally omits per-frame frequency bins to avoid
  // expensive native FFT-style work. When bins are absent, fall back to a stable RMS-only meter.
  const avgEnergy = totalWeight > 0 ? weightedEnergy / totalWeight : 0;
  const energyNormalized = totalWeight > 0
    ? Math.log10(1 + avgEnergy * 2500) / Math.log10(1 + 2500)
    : 0;
  const rmsNormalized = Number.isFinite(rms) ? Math.max(0, Math.min(1, rms * 9.5)) : 0;

  if (totalWeight <= 0) {
    return clampPeak(rmsNormalized * 100);
  }

  return clampPeak((energyNormalized * 0.72 + rmsNormalized * 0.28) * 100);
};

const spectrumFrameToCharacterBoost = (frame) => {
  const bins = Array.isArray(frame?.bins) ? frame.bins : [];
  if (bins.length < 6) {
    return 1;
  }

  let low = 0;
  let lowCount = 0;
  let high = 0;
  let highCount = 0;

  for (let index = 0; index < bins.length; index += 1) {
    const value = Number(bins[index] || 0);
    const normalized = Number.isFinite(value) ? Math.max(0, value) : 0;

    if (index <= 8) {
      low += normalized;
      lowCount += 1;
    } else if (index >= 24 && index <= 56) {
      high += normalized;
      highCount += 1;
    }
  }

  const lowAvg = lowCount > 0 ? low / lowCount : 0;
  const highAvg = highCount > 0 ? high / highCount : 0;
  const brightnessRatio = highAvg / Math.max(0.0001, lowAvg + highAvg * 0.2);
  const boost = 0.82 + brightnessRatio * 0.34;

  return Math.max(0.72, Math.min(1.28, boost));
};

const amplifyPeakFromRecentRange = (rawPeak, recentPeaks) => {
  const base = clampPeak(rawPeak);
  if (!Array.isArray(recentPeaks) || recentPeaks.length < 6) {
    return base;
  }

  let min = 100;
  let max = 0;
  for (const peak of recentPeaks) {
    const normalizedPeak = clampPeak(peak);
    if (normalizedPeak < min) {
      min = normalizedPeak;
    }
    if (normalizedPeak > max) {
      max = normalizedPeak;
    }
  }

  const dynamicRange = max - min;
  if (dynamicRange < 4) {
    return base;
  }

  const stretched = ((base - min) / dynamicRange) * 100;
  return clampPeak(base * 0.35 + stretched * 0.65);
};

const toFriendlyError = (error, fallbackMessage) => {
  if (error?.isNetworkError) {
    return 'Network issue while uploading. Check your connection and try again.';
  }

  if (error?.reason === 'aws-not-configured') {
    return 'Upload service is not configured yet. Please try again later.';
  }

  if (error?.reason === 'cloudfront-not-configured') {
    return 'Streaming URL is not configured yet. Please try again later.';
  }

  if (error?.reason === 'feed-storage-unavailable') {
    return 'Voice drop storage is unavailable right now. Please try again shortly.';
  }

  return error?.message || fallbackMessage;
};

const prepareAudioForUpload = async (fileUri) => {
  const normalized = normalizeFileUri(fileUri);
  if (!normalized) {
    return '';
  }

  if (Platform.OS !== 'ios') {
    return normalized;
  }

  const extension = inferAudioExtension(normalized);
  if (extension !== 'caf') {
    return normalized;
  }

  try {
    const compressed = await AudioCompressor.compress(normalized, {
      quality: 'high',
      bitrate: 128000,
      samplerate: 44100,
      channels: 1,
    });
    const normalizedCompressed = normalizeFileUri(compressed);
    const outputExtension = inferAudioExtension(normalizedCompressed);
    appLogger.info('voice_drop_audio_prepared_for_upload', {
      source_extension: extension,
      output_extension: outputExtension,
    });

    return normalizedCompressed || normalized;
  } catch (error) {
    appLogger.warn('voice_drop_audio_prepare_failed', {
      message: error?.message,
      source_extension: extension,
    });
    return normalized;
  }
};

export const useVoiceDropCreateFlow = ({
  session,
  location,
  isAppActive = true,
  isScreenFocused = true,
  resolveUploadLocation,
  prependOptimisticDrop,
  replaceDropById,
  removeDropById,
  syncAfterUpload,
}) => {
  const isMountedRef = useRef(true);
  const createStateRef = useRef(CREATE_FLOW_STATE.IDLE);
  const previewStartedRef = useRef(false);
  const isSeekingPreviewRef = useRef(false);
  const recordingPeakSamplesRef = useRef([]);
  const livePeakWindowRef = useRef([]);
  const smoothedLivePeakRef = useRef(0);
  const lastSpectrumTimestampRef = useRef(0);
  const spectrumSubscriptionRef = useRef(null);
  const isStoppingRecordingRef = useRef(false);
  const isAutoStoppingRef = useRef(false);
  const adaptiveCeilingRef = useRef(26);
  const adaptiveFloorRef = useRef(0);
  const lastWaveformUiUpdateMsRef = useRef(0);
  const lastRecordingDurationBucketRef = useRef(-1);
  const lastUploadProgressUpdateMsRef = useRef(0);
  const lastUploadProgressValueRef = useRef(0);

  const [createState, setCreateState] = useState(CREATE_FLOW_STATE.IDLE);
  const [title, setTitle] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [recordedFileUri, setRecordedFileUri] = useState('');
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [previewDurationMs, setPreviewDurationMs] = useState(0);
  const [previewPositionMs, setPreviewPositionMs] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadProcessing, setUploadProcessing] = useState(false);
  const [centerOriginBars, setCenterOriginBars] = useState([]);
  const [liveFrameIntervalMs, setLiveFrameIntervalMs] = useState(34);
  const [waveformPeaks, setWaveformPeaks] = useState([]);

  const clearSpectrumListener = useCallback(() => {
    spectrumSubscriptionRef.current?.remove?.();
    spectrumSubscriptionRef.current = null;
  }, []);

  useEffect(() => {
    createStateRef.current = createState;
  }, [createState]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const resetDraft = useCallback(() => {
    previewStartedRef.current = false;
    isSeekingPreviewRef.current = false;
    isStoppingRecordingRef.current = false;
    isAutoStoppingRef.current = false;
    lastSpectrumTimestampRef.current = 0;

    if (isMountedRef.current) {
      setTitle('');
      setRecordedFileUri('');
      setRecordingDurationMs(0);
      setPreviewDurationMs(0);
      setPreviewPositionMs(0);
      setIsPreviewPlaying(false);
    }

    recordingPeakSamplesRef.current = [];
    livePeakWindowRef.current = [];
    smoothedLivePeakRef.current = 0;
    adaptiveCeilingRef.current = 26;
    adaptiveFloorRef.current = 0;
    lastWaveformUiUpdateMsRef.current = 0;
    lastRecordingDurationBucketRef.current = -1;

    if (isMountedRef.current) {
      setCenterOriginBars([]);
      setLiveFrameIntervalMs(34);
      setWaveformPeaks([]);
    }
  }, []);

  const stopPreviewPlayer = useCallback(async () => {
    if (useAudioPlaybackStore.getState().ownerId === 'recording-preview') {
      await audioPlayback.stop().catch(() => {});
    }
    previewStartedRef.current = false;
    if (isMountedRef.current) {
      setIsPreviewPlaying(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSpectrumListener();
      cancelAudioRecording().catch(() => {});
      stopPreviewPlayer();
    };
  }, [clearSpectrumListener, stopPreviewPlayer]);

  const startRecordingSession = useCallback(async () => {
    if (createState === CREATE_FLOW_STATE.UPLOADING) {
      return;
    }
    if (!isAppActive || !isScreenFocused) {
      return;
    }

    setStatusMessage('');
    await stopPreviewPlayer();

    try {
      clearSpectrumListener();
      await cancelAudioRecording().catch(() => {});
      resetDraft();
      createStateRef.current = CREATE_FLOW_STATE.RECORDING;
      if (isMountedRef.current) {
        setCreateState(CREATE_FLOW_STATE.RECORDING);
      }
      await startAudioRecording({
        onPeak: ({ peak, durationMs }) => {
        const frame = {
          timestampMs: durationMs,
          rms: Math.max(0, Number(peak || 0)) / 950,
          bins: [],
        };
        if (!isMountedRef.current || createStateRef.current !== CREATE_FLOW_STATE.RECORDING) {
          return;
        }
        const timestampMs = Math.min(
          MAX_RECORDING_DURATION_MS,
          clampDurationMs(frame?.timestampMs)
        );

        if (timestampMs > 0) {
          const nextDurationBucket = Math.floor(
            timestampMs / RECORDING_DURATION_UPDATE_STEP_MS
          );
          if (nextDurationBucket !== lastRecordingDurationBucketRef.current) {
            lastRecordingDurationBucketRef.current = nextDurationBucket;
            setRecordingDurationMs(timestampMs);
          }
        }

        const previousTimestamp = lastSpectrumTimestampRef.current;
        const deltaMs = previousTimestamp > 0 && timestampMs > previousTimestamp
          ? Math.max(16, Math.min(160, timestampMs - previousTimestamp))
          : null;
        lastSpectrumTimestampRef.current = timestampMs;

        const rawPeak = spectrumFrameToPeak(frame);
        livePeakWindowRef.current.push(rawPeak);
        if (livePeakWindowRef.current.length > LIVE_PEAK_WINDOW_SIZE) {
          livePeakWindowRef.current = livePeakWindowRef.current.slice(-LIVE_PEAK_WINDOW_SIZE);
        }

        const boostedPeak = amplifyPeakFromRecentRange(rawPeak, livePeakWindowRef.current);
        const characterBoost = spectrumFrameToCharacterBoost(frame);
        const previousSmoothed = smoothedLivePeakRef.current || 0;
        const attack = boostedPeak > previousSmoothed ? 0.9 : 0.34;
        const smoothedPeak = clampPeak(
          previousSmoothed + (boostedPeak - previousSmoothed) * attack
        );
        smoothedLivePeakRef.current = smoothedPeak;

        const previousFloor = adaptiveFloorRef.current;
        const nextFloor = Math.max(0, previousFloor * 0.96 + smoothedPeak * 0.04);
        adaptiveFloorRef.current = nextFloor;

        const previousCeiling = adaptiveCeilingRef.current;
        const desiredCeiling = Math.max(20, smoothedPeak * 1.2);
        const nextCeiling = desiredCeiling > previousCeiling
          ? previousCeiling + (desiredCeiling - previousCeiling) * 0.42
          : Math.max(18, previousCeiling * 0.994);
        adaptiveCeilingRef.current = nextCeiling;

        const normalizedPeak = clampPeak(
          ((smoothedPeak - nextFloor) / Math.max(8, nextCeiling - nextFloor)) * 100
        );
        const expressivePeak = clampPeak(
          Math.max(4, Math.pow(normalizedPeak / 100, 0.72) * 100) * characterBoost
        );

        recordingPeakSamplesRef.current.push(expressivePeak);
        if (recordingPeakSamplesRef.current.length > MAX_WAVEFORM_PEAKS * 8) {
          recordingPeakSamplesRef.current = recordingPeakSamplesRef.current.slice(-MAX_WAVEFORM_PEAKS * 8);
        }

        const shouldRefreshWaveformUi =
          lastWaveformUiUpdateMsRef.current <= 0 ||
          timestampMs - lastWaveformUiUpdateMsRef.current >= LIVE_WAVEFORM_UI_INTERVAL_MS;

        if (shouldRefreshWaveformUi) {
          lastWaveformUiUpdateMsRef.current = timestampMs || Date.now();
          if (Number.isFinite(deltaMs)) {
            setLiveFrameIntervalMs((previous) =>
              Math.abs(previous - deltaMs) >= 6 ? deltaMs : previous
            );
          }
          setCenterOriginBars((previousBars) => {
            const previous = Array.isArray(previousBars) ? previousBars : [];
            const next = [expressivePeak, ...previous];
            if (next.length > LIVE_CENTER_BAR_LIMIT) {
              return next.slice(0, LIVE_CENTER_BAR_LIMIT);
            }
            return next;
          });
        }
        },
      });

      appLogger.info('voice_drop_recording_started', {
        mode: 'audio_api_rms',
      });
    } catch (error) {
      appLogger.error('voice_drop_recording_start_failed', {
        message: error?.message,
      });
      if (isMountedRef.current) {
        setStatusMessage('Unable to start recording. Please try again.');
        setCreateState(CREATE_FLOW_STATE.IDLE);
      }
      createStateRef.current = CREATE_FLOW_STATE.IDLE;
      clearSpectrumListener();
      await cancelAudioRecording().catch(() => {});
    }
  }, [clearSpectrumListener, createState, isAppActive, isScreenFocused, resetDraft, stopPreviewPlayer]);

  const cancelCreateFlow = useCallback(async () => {
    if (createState === CREATE_FLOW_STATE.UPLOADING) {
      return;
    }

    clearSpectrumListener();
    if (createState === CREATE_FLOW_STATE.RECORDING) {
      await cancelAudioRecording().catch(() => {});
    }

    await stopPreviewPlayer();
    resetDraft();
    if (isMountedRef.current) {
      setCreateState(CREATE_FLOW_STATE.IDLE);
      setStatusMessage('');
    }
  }, [clearSpectrumListener, createState, resetDraft, stopPreviewPlayer]);

  const stopRecordingSession = useCallback(async () => {
    if (createState !== CREATE_FLOW_STATE.RECORDING || isStoppingRecordingRef.current) {
      return;
    }
    isStoppingRecordingRef.current = true;

    try {
      const captureResult = await stopAudioRecording();
      clearSpectrumListener();

      const normalizedUri = normalizeFileUri(captureResult?.fileUri || recordedFileUri);
      if (!normalizedUri) {
        throw new Error('No recording output path');
      }

      const finalDurationMs = Math.min(
        MAX_RECORDING_DURATION_MS,
        Math.max(
          MIN_PREVIEW_DURATION_MS,
          clampDurationMs(captureResult?.durationMs || recordingDurationMs)
        )
      );

      const finalizedPeaks = downsamplePeaks(
        recordingPeakSamplesRef.current,
        STORED_WAVEFORM_BAR_COUNT
      );

      if (isMountedRef.current) {
        setRecordedFileUri(normalizedUri);
        setPreviewDurationMs(finalDurationMs);
        setPreviewPositionMs(0);
        setIsPreviewPlaying(false);
        setWaveformPeaks(finalizedPeaks);
      }
      previewStartedRef.current = false;
      if (isMountedRef.current) {
        setCreateState(CREATE_FLOW_STATE.PREVIEW);
      }

      appLogger.info('voice_drop_recording_stopped', {
        duration_ms: finalDurationMs,
        waveform_points: finalizedPeaks.length,
        mode: 'frequency_fft',
      });
    } catch (error) {
      appLogger.error('voice_drop_recording_stop_failed', {
        message: error?.message,
      });
      if (isMountedRef.current) {
        setStatusMessage('Unable to finish recording. Please record again.');
        setCreateState(CREATE_FLOW_STATE.IDLE);
      }
      resetDraft();
    } finally {
      isStoppingRecordingRef.current = false;
      isAutoStoppingRef.current = false;
    }
  }, [clearSpectrumListener, createState, recordedFileUri, recordingDurationMs, resetDraft]);

  useEffect(() => {
    if (createState !== CREATE_FLOW_STATE.RECORDING) {
      isAutoStoppingRef.current = false;
      return;
    }

    if (recordingDurationMs < MAX_RECORDING_DURATION_MS) {
      return;
    }

    if (isAutoStoppingRef.current || isStoppingRecordingRef.current) {
      return;
    }

    isAutoStoppingRef.current = true;
    stopRecordingSession();
  }, [createState, recordingDurationMs, stopRecordingSession]);

  useEffect(() => {
    if (createState === CREATE_FLOW_STATE.UPLOADING) {
      return;
    }
    if (isAppActive && isScreenFocused) {
      return;
    }

    if (createState === CREATE_FLOW_STATE.RECORDING) {
      stopRecordingSession().catch(() => {});
      return;
    }

    if (createState === CREATE_FLOW_STATE.PREVIEW && (isPreviewPlaying || previewStartedRef.current)) {
      stopPreviewPlayer();
    }
  }, [
    createState,
    isAppActive,
    isPreviewPlaying,
    isScreenFocused,
    stopPreviewPlayer,
    stopRecordingSession,
  ]);

  const retakeRecording = useCallback(async () => {
    await startRecordingSession();
  }, [startRecordingSession]);

  const togglePreviewPlayback = useCallback(async () => {
    if (createState !== CREATE_FLOW_STATE.PREVIEW || !recordedFileUri) {
      return;
    }
    if (!isAppActive || !isScreenFocused) {
      return;
    }

    try {
      if (isPreviewPlaying) {
        audioPlayback.pause();
        if (isMountedRef.current) {
          setIsPreviewPlaying(false);
        }
        return;
      }

      const shouldRestart =
        previewDurationMs > 0 && previewPositionMs >= Math.max(previewDurationMs - 300, 0);

      if (shouldRestart) {
        await stopPreviewPlayer();
        setPreviewPositionMs(0);
      }

      if (!previewStartedRef.current) {
        await audioPlayback.play({
          ownerId: 'recording-preview',
          source: recordedFileUri,
          startAtSeconds: previewPositionMs / 1000,
          durationSeconds: previewDurationMs / 1000,
        });
        previewStartedRef.current = true;
      } else {
        const playbackState = useAudioPlaybackStore.getState();
        if (playbackState.ownerId === 'recording-preview' && playbackState.status === 'paused') {
          audioPlayback.resume();
        } else {
          await audioPlayback.play({
            ownerId: 'recording-preview',
            source: recordedFileUri,
            startAtSeconds: previewPositionMs / 1000,
            durationSeconds: previewDurationMs / 1000,
          });
          previewStartedRef.current = true;
        }
      }

      if (isMountedRef.current) {
        setIsPreviewPlaying(true);
      }
    } catch (error) {
      appLogger.error('voice_drop_preview_playback_failed', {
        message: error?.message,
      });
      if (isMountedRef.current) {
        setStatusMessage('Unable to preview recording right now.');
        setIsPreviewPlaying(false);
      }
    }
  }, [
    createState,
    isAppActive,
    isPreviewPlaying,
    isScreenFocused,
    previewDurationMs,
    previewPositionMs,
    recordedFileUri,
    stopPreviewPlayer,
  ]);

  const beginPreviewSeek = useCallback(() => {
    isSeekingPreviewRef.current = true;
  }, []);

  const updatePreviewSeek = useCallback(
    (nextValueMs) => {
      const maxDuration = previewDurationMs > 0 ? previewDurationMs : Number(nextValueMs || 0);
      const clampedValue = Math.max(0, Math.min(clampDurationMs(nextValueMs), maxDuration));
      if (isMountedRef.current) {
        setPreviewPositionMs(clampedValue);
      }
    },
    [previewDurationMs]
  );

  const commitPreviewSeek = useCallback(async (nextValueMs) => {
    const nextPosition = clampDurationMs(nextValueMs);
    if (isMountedRef.current) {
      setPreviewPositionMs(nextPosition);
    }

    try {
      if (previewStartedRef.current) {
        audioPlayback.seek(nextPosition / 1000);
      }
    } catch (error) {
      appLogger.warn('voice_drop_preview_seek_failed', {
        message: error?.message,
      });
    } finally {
      isSeekingPreviewRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (createState !== CREATE_FLOW_STATE.PREVIEW) {
      return undefined;
    }
    const unsubscribe = useAudioPlaybackStore.subscribe((state) => {
      if (state.ownerId !== 'recording-preview') {
        if (isMountedRef.current && previewStartedRef.current) {
          setIsPreviewPlaying(false);
        }
        return;
      }
      if (!isSeekingPreviewRef.current && isMountedRef.current) {
        setPreviewPositionMs(Math.round(Number(state.positionSeconds || 0) * 1000));
      }
      if (Number(state.durationSeconds || 0) > 0 && isMountedRef.current) {
        setPreviewDurationMs(Math.round(state.durationSeconds * 1000));
      }
      if (isMountedRef.current) {
        setIsPreviewPlaying(state.status === 'playing');
      }
    });
    return unsubscribe;
  }, [createState]);

  const clearStatusMessage = useCallback(() => {
    if (isMountedRef.current) {
      setStatusMessage('');
    }
  }, []);

  const updateUploadProgress = useCallback((nextProgress, { force = false } = {}) => {
    if (!isMountedRef.current) {
      return;
    }

    const normalizedProgress = Math.max(0, Math.min(1, Number(nextProgress || 0)));
    const nowMs = Date.now();
    const lastMs = Number(lastUploadProgressUpdateMsRef.current || 0);
    const previousProgress = Number(lastUploadProgressValueRef.current || 0);
    const hasMeaningfulDelta = Math.abs(normalizedProgress - previousProgress) >= UPLOAD_PROGRESS_MIN_DELTA;
    const shouldUpdate =
      force ||
      normalizedProgress >= 1 ||
      (nowMs - lastMs) >= UPLOAD_PROGRESS_UI_INTERVAL_MS ||
      hasMeaningfulDelta;

    if (!shouldUpdate) {
      return;
    }

    const bounded = Math.max(previousProgress, normalizedProgress);
    lastUploadProgressUpdateMsRef.current = nowMs;
    lastUploadProgressValueRef.current = bounded;
    setUploadProgress(bounded);
  }, []);

  const toLocationErrorMessage = useCallback((error) => {
    if (error?.reason === 'location-disabled') {
      return 'Location access is disabled in Settings.';
    }
    if (error?.reason === 'location-permission-denied') {
      return 'Location permission is required to upload this voice drop.';
    }
    if (error?.reason === 'location-timeout') {
      return 'Unable to get your location in time. Please try uploading again.';
    }
    if (error?.reason === 'location-unavailable') {
      return 'Current location is unavailable. Please try again.';
    }
    return error?.message || 'Unable to get current location.';
  }, []);

  const uploadRecordedDrop = useCallback(async () => {
    if (createState !== CREATE_FLOW_STATE.PREVIEW) {
      return;
    }
    if (!isScreenFocused || !isAppActive) {
      return;
    }

    const normalizedTitle = title.trim();

    if (!recordedFileUri) {
      if (isMountedRef.current) {
        setStatusMessage('No recording found. Please record again.');
      }
      return;
    }

    let uploadLocation = null;
    try {
      uploadLocation = typeof resolveUploadLocation === 'function'
        ? await resolveUploadLocation()
        : location;
    } catch (locationError) {
      if (isMountedRef.current) {
        setStatusMessage(toLocationErrorMessage(locationError));
      }
      return;
    }

    const hasValidLocation =
      Number.isFinite(uploadLocation?.latitude) && Number.isFinite(uploadLocation?.longitude);
    if (!hasValidLocation) {
      if (isMountedRef.current) {
        setStatusMessage('Current location is required to upload this voice drop.');
      }
      return;
    }

    if (isMountedRef.current) {
      setStatusMessage('Preparing voice drop...');
    }
    const uploadFileUri = await prepareAudioForUpload(recordedFileUri);
    const uploadExtension = inferAudioExtension(uploadFileUri);
    if (Platform.OS === 'ios' && uploadExtension === 'caf') {
      if (isMountedRef.current) {
        setStatusMessage('iPhone recording is still .caf. Rebuild iOS app and try again.');
      }
      return;
    }
    if (Platform.OS === 'ios' && !['m4a', 'mp4'].includes(uploadExtension)) {
      if (isMountedRef.current) {
        setStatusMessage(`Unsupported iOS upload format (.${uploadExtension}). Please record again.`);
      }
      return;
    }

    let uploadFileSizeBytes = 0;
    try {
      const rawFileSize = await getFileSize(uploadFileUri);
      uploadFileSizeBytes = Number(rawFileSize || 0);
    } catch (_error) {
      uploadFileSizeBytes = 0;
    }
    if (!Number.isFinite(uploadFileSizeBytes) || uploadFileSizeBytes <= 0) {
      if (isMountedRef.current) {
        setStatusMessage('Recorded audio file is empty. Please record again.');
      }
      return;
    }
    if (uploadFileSizeBytes > MAX_UPLOAD_FILE_BYTES) {
      const maxMegabytes = (MAX_UPLOAD_FILE_BYTES / (1024 * 1024)).toFixed(1);
      if (isMountedRef.current) {
        setStatusMessage(`Audio file is too large. Max size is ${maxMegabytes} MB.`);
      }
      return;
    }

    const durationMs = Math.max(previewDurationMs, recordingDurationMs, MIN_PREVIEW_DURATION_MS);
    const durationSeconds = Number((durationMs / 1000).toFixed(2));
    const fileName = buildAudioUploadFilename({
      fileUri: uploadFileUri,
      forceExtension: Platform.OS === 'ios' ? IOS_PREFERRED_UPLOAD_EXTENSION : '',
    });
    const contentType = Platform.OS === 'ios'
      ? IOS_PREFERRED_UPLOAD_CONTENT_TYPE
      : inferAudioContentType(uploadFileUri);
    devLog('[VoiceDrop][UploadPrep] prepared', {
      localUri: uploadFileUri,
      extension: uploadExtension,
      contentType,
      fileSizeBytes: uploadFileSizeBytes,
      fileName,
    });
    const normalizedWaveformPeaks = downsamplePeaks(
      waveformPeaks.length > 0 ? waveformPeaks : recordingPeakSamplesRef.current,
      STORED_WAVEFORM_BAR_COUNT
    );

    const optimisticId = `temp-drop-${Date.now()}`;
    const optimisticDrop = {
      _id: optimisticId,
      title: normalizedTitle,
      note_title: normalizedTitle,
      text: { caption: normalizedTitle },
      username: session?.username || 'you',
      avatar_emoji: session?.emoji || '🎙️',
      user: {
        username: session?.username || 'you',
        avatar_emoji: session?.emoji || '🎙️',
      },
      engagement: { listens: 0, likes: 0 },
      likes: 0,
      listens_n: 0,
      audio_url: uploadFileUri || recordedFileUri,
      duration_seconds: durationSeconds,
      waveform_peaks: normalizedWaveformPeaks,
      location: {
        type: 'Point',
        coordinates: [Number(uploadLocation.longitude), Number(uploadLocation.latitude)],
      },
      created_at: new Date().toISOString(),
      source: 'optimistic-upload',
    };

    await stopPreviewPlayer();
    if (isMountedRef.current) {
      setCreateState(CREATE_FLOW_STATE.UPLOADING);
      setUploadProcessing(false);
      lastUploadProgressUpdateMsRef.current = 0;
      lastUploadProgressValueRef.current = 0;
      updateUploadProgress(0.03, { force: true });
      setStatusMessage('');
    }
    prependOptimisticDrop?.(optimisticDrop);

    try {
      const uploadDescriptor = await requestVoiceDropUploadUrl({
        filename: fileName,
        contentType,
        folder: DEFAULT_UPLOAD_FOLDER,
      });
      updateUploadProgress(0.14, { force: true });

      const uploadResult = await uploadVoiceDropAudio({
        uploadDescriptor,
        fileUri: uploadFileUri || recordedFileUri,
        contentType,
        onProgress: (progress) => {
          if (!isMountedRef.current) {
            return;
          }
          const normalized = Math.max(0, Math.min(1, Number(progress || 0)));
          const stepped = 0.14 + normalized * 0.68;
          updateUploadProgress(stepped);
        },
      });
      updateUploadProgress(0.86, { force: true });

      const createdDrop = await createVoiceDrop({
        title: normalizedTitle,
        audioUrl: uploadResult.audioUrl,
        audioObjectKey: uploadResult.objectKey,
        durationSeconds,
        latitude: Number(uploadLocation.latitude),
        longitude: Number(uploadLocation.longitude),
        waveformPeaks: normalizedWaveformPeaks,
      });

      replaceDropById?.(optimisticId, createdDrop);
      updateUploadProgress(1, { force: true });
      appLogger.info('voice_drop_upload_success', {
        drop_id: createdDrop?._id,
        provider: uploadResult.provider,
        upload_extension: uploadExtension,
      });

      if (typeof syncAfterUpload === 'function') {
        if (isMountedRef.current) {
          setUploadProcessing(true);
          setStatusMessage('');
        }
        try {
          await syncAfterUpload({
            createdDrop,
            uploadLocation,
            optimisticId,
          });
        } catch (syncError) {
          appLogger.warn('voice_drop_post_upload_sync_failed', {
            message: syncError?.message,
            reason: syncError?.reason,
            drop_id: createdDrop?._id,
          });
        } finally {
          if (isMountedRef.current) {
            setUploadProcessing(false);
          }
        }
      }

      if (isMountedRef.current) {
        setCreateState(CREATE_FLOW_STATE.IDLE);
        setUploadProgress(0);
        setStatusMessage('');
      }
      resetDraft();
    } catch (error) {
      removeDropById?.(optimisticId);
      appLogger.error('voice_drop_upload_failed', {
        message: error?.message,
        reason: error?.reason,
        status: error?.status,
      });

      if (isMountedRef.current) {
        // Keep the captured draft available so the global composer can show
        // the error and let the user retry without losing their recording.
        setCreateState(CREATE_FLOW_STATE.PREVIEW);
        setUploadProgress(0);
        setUploadProcessing(false);
        setStatusMessage(toFriendlyError(error, 'Voice drop upload failed. Please try again.'));
      }
    }
  }, [
    isAppActive,
    isScreenFocused,
    createState,
    location,
    prependOptimisticDrop,
    previewDurationMs,
    recordedFileUri,
    recordingDurationMs,
    removeDropById,
    resolveUploadLocation,
    replaceDropById,
    resetDraft,
    session?.emoji,
    session?.username,
    syncAfterUpload,
    stopPreviewPlayer,
    title,
    toLocationErrorMessage,
    updateUploadProgress,
    waveformPeaks,
  ]);

  return {
    createState,
    title,
    setTitle,
    statusMessage,
    clearStatusMessage,
    recordingDurationMs,
    previewDurationMs,
    previewPositionMs,
    isPreviewPlaying,
    uploadProgress,
    uploadProcessing,
    liveWaveform: centerOriginBars,
    centerOriginBars,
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
  };
};
