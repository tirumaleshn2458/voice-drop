import React, { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { Audio, AudioManager } from 'react-native-audio-api';
import { create } from 'zustand';

import { appLogger } from '../../utils/logger';

const EMPTY_STATE = {
  source: '',
  ownerId: null,
  status: 'idle',
  positionSeconds: 0,
  durationSeconds: 0,
  error: '',
};

let hostCommands = null;
let requestSequence = 0;

export const useAudioPlaybackStore = create(() => ({
  ...EMPTY_STATE,
}));

const patchState = (patch) => {
  useAudioPlaybackStore.setState(patch);
};

const configurePlaybackSession = async () => {
  // AVAudioSessionCategoryPlayback already supports speaker, wired, AirPlay,
  // and A2DP routes. Explicit routing options can be rejected with OSStatus
  // -50 for this category on some iOS versions and active routes.
  AudioManager.setAudioSessionOptions({
    iosCategory: 'playback',
    iosMode: 'default',
    iosOptions: [],
    iosNotifyOthersOnDeactivation: true,
  });
  await AudioManager.setAudioSessionActivity(true);
};

export const audioPlayback = {
  async play({ ownerId, source, startAtSeconds = 0, durationSeconds = 0 }) {
    const normalizedSource = `${source || ''}`.trim();
    const normalizedOwnerId = ownerId == null ? null : `${ownerId}`;
    if (!normalizedSource || !normalizedOwnerId) {
      throw new Error('A valid audio source and owner are required.');
    }
    if (!hostCommands) {
      throw new Error('The audio playback engine is not ready.');
    }

    const sequence = ++requestSequence;
    await hostCommands?.stop?.({ deactivate: false });
    await configurePlaybackSession();
    if (sequence !== requestSequence) {
      return false;
    }

    patchState({
      source: normalizedSource,
      ownerId: normalizedOwnerId,
      status: 'loading',
      positionSeconds: Math.max(0, Number(startAtSeconds) || 0),
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      error: '',
    });
    hostCommands?.setPendingStart?.(Math.max(0, Number(startAtSeconds) || 0));
    return true;
  },

  pause() {
    hostCommands?.pause?.();
  },

  resume() {
    hostCommands?.resume?.();
  },

  seek(positionSeconds) {
    hostCommands?.seek?.(Math.max(0, Number(positionSeconds) || 0));
  },

  async stop() {
    requestSequence += 1;
    await hostCommands?.stop?.({ deactivate: true });
  },

  getState() {
    return useAudioPlaybackStore.getState();
  },
};

export const AudioPlaybackHost = () => {
  const audioRef = useRef(null);
  const pendingStartSecondsRef = useRef(0);
  const source = useAudioPlaybackStore((state) => state.source);

  const clearPlayer = useCallback(async ({ deactivate = true } = {}) => {
    try {
      audioRef.current?.pause?.();
    } catch (_error) {
      // Native teardown must never break navigation.
    }
    pendingStartSecondsRef.current = 0;
    patchState(EMPTY_STATE);
    if (deactivate) {
      await AudioManager.setAudioSessionActivity(false).catch(() => {});
    }
  }, []);

  useEffect(() => {
    hostCommands = {
      setPendingStart: (seconds) => {
        pendingStartSecondsRef.current = Math.max(0, Number(seconds) || 0);
      },
      pause: () => {
        audioRef.current?.pause?.();
        patchState({ status: 'paused' });
      },
      resume: () => {
        audioRef.current?.play?.();
      },
      seek: (seconds) => {
        const next = Math.max(0, Number(seconds) || 0);
        audioRef.current?.seekToTime?.(next);
        patchState({ positionSeconds: next });
      },
      stop: clearPlayer,
    };
    return () => {
      hostCommands = null;
      clearPlayer();
    };
  }, [clearPlayer]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        clearPlayer();
      }
    });
    return () => subscription?.remove?.();
  }, [clearPlayer]);

  if (!source) {
    return null;
  }

  return (
    <Audio
      ref={audioRef}
      source={{ uri: source }}
      preload="auto"
      // Voice drops are short. Downloading the complete file avoids relying on
      // HTTP byte-range support, which is inconsistent across storage/CDN setups.
      forceDownload
      onLoad={() => {
        const currentSource = useAudioPlaybackStore.getState().source;
        if (currentSource !== source) {
          return;
        }

        const startAt = pendingStartSecondsRef.current;
        if (startAt > 0) {
          audioRef.current?.seekToTime?.(startAt);
        }
        // Start first. Duration probing is optional metadata and must never
        // block audible playback for local recordings or remote drops.
        audioRef.current?.play?.();

        const fileSourceNode = audioRef.current?.getFileSourceNode?.();
        const loadedDuration = Number(fileSourceNode?.duration || 0);
        if (loadedDuration > 0) {
          patchState({ durationSeconds: loadedDuration });
        }
      }}
      onPlay={() => patchState({ status: 'playing', error: '' })}
      onPause={() => {
        if (useAudioPlaybackStore.getState().source === source) {
          patchState({ status: 'paused' });
        }
      }}
      onPositionChange={(positionSeconds) => {
        const next = Math.max(0, Number(positionSeconds) || 0);
        const previous = useAudioPlaybackStore.getState().positionSeconds;
        // Five store updates per second are smooth for mobile progress UI and
        // keep the single expanded feed row inexpensive.
        if (Math.abs(next - previous) >= 0.2) {
          patchState({ positionSeconds: next });
        }
      }}
      onEnded={() => {
        const duration = useAudioPlaybackStore.getState().durationSeconds;
        patchState({
          status: 'ended',
          positionSeconds: duration,
        });
        clearPlayer();
      }}
      onError={(error) => {
        const message = error?.message || 'Unable to play audio.';
        appLogger.warn('audio_playback_failed', {
          message,
        });
        clearPlayer().then(() => {
          patchState({ status: 'error', error: message });
        });
      }}
    />
  );
};

export const selectPlaybackProgress = (state) => {
  const duration = Number(state?.durationSeconds || 0);
  const position = Number(state?.positionSeconds || 0);
  return duration > 0 ? Math.max(0, Math.min(1, position / duration)) : 0;
};
