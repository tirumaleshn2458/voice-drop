import {
  AudioManager,
  AudioRecorder,
  BitDepth,
  FileDirectory,
  FileFormat,
  FlacCompressionLevel,
  IOSAudioQuality,
} from 'react-native-audio-api';

let recorder = null;
let peakCallback = null;

const ensureRecorder = () => {
  if (!recorder) {
    recorder = new AudioRecorder();
  }
  return recorder;
};

const calculatePeak = (buffer) => {
  const channels = Math.max(1, Number(buffer?.numberOfChannels || 1));
  const length = Math.max(0, Number(buffer?.length || 0));
  if (!length) {
    return 0;
  }

  let sumSquares = 0;
  let sampleCount = 0;
  for (let channel = 0; channel < channels; channel += 1) {
    const samples = buffer.getChannelData(channel);
    // Sampling every fourth frame materially lowers UI-meter cost without changing its shape.
    for (let index = 0; index < samples.length; index += 4) {
      const sample = Number(samples[index] || 0);
      sumSquares += sample * sample;
      sampleCount += 1;
    }
  }
  if (!sampleCount) {
    return 0;
  }
  const rms = Math.sqrt(sumSquares / sampleCount);
  return Math.max(0, Math.min(100, Math.round(rms * 360)));
};

export const startAudioRecording = async ({ onPeak } = {}) => {
  const permission = await AudioManager.requestRecordingPermissions();
  if (permission !== 'Granted') {
    const error = new Error('Microphone permission is required to record a voice drop.');
    error.reason = 'microphone-permission-denied';
    throw error;
  }

  await stopAudioRecording().catch(() => {});
  AudioManager.setAudioSessionOptions({
    iosCategory: 'playAndRecord',
    iosMode: 'measurement',
    iosOptions: ['defaultToSpeaker', 'allowBluetoothHFP'],
    iosNotifyOthersOnDeactivation: true,
  });
  await AudioManager.setAudioSessionActivity(true);

  const activeRecorder = ensureRecorder();
  activeRecorder.enableFileOutput({
    channelCount: 1,
    format: FileFormat.M4A,
    directory: FileDirectory.Cache,
    fileNamePrefix: 'voice-drop',
    androidFlushIntervalMs: 250,
    preset: {
      bitRate: 128000,
      sampleRate: 44100,
      bitDepth: BitDepth.Bit16,
      iosQuality: IOSAudioQuality.High,
      flacCompressionLevel: FlacCompressionLevel.L5,
    },
  });

  peakCallback = typeof onPeak === 'function' ? onPeak : null;
  activeRecorder.onAudioReady(
    {
      sampleRate: 16000,
      bufferLength: 3200,
      channelCount: 1,
    },
    ({ buffer }) => {
      if (peakCallback) {
        peakCallback({
          peak: calculatePeak(buffer),
          durationMs: Math.round(activeRecorder.getCurrentDuration() * 1000),
        });
      }
    },
  );

  const result = await activeRecorder.start();
  if (result?.status === 'error') {
    throw new Error(result?.message || 'Unable to start recording.');
  }
  return true;
};

export const stopAudioRecording = async () => {
  if (!recorder?.isRecording?.()) {
    return { fileUri: '', durationMs: 0 };
  }
  const activeRecorder = recorder;
  const result = await activeRecorder.stop();
  activeRecorder.clearOnAudioReady();
  activeRecorder.clearOnError();
  peakCallback = null;
  await AudioManager.setAudioSessionActivity(false).catch(() => {});

  if (result?.status === 'error') {
    throw new Error(result?.message || 'Unable to stop recording.');
  }
  const fileInfo = result;
  return {
    fileUri: `${fileInfo?.paths?.[0] || ''}`,
    durationMs: Math.max(0, Math.round(Number(fileInfo?.duration || 0) * 1000)),
  };
};

export const cancelAudioRecording = async () => {
  try {
    return await stopAudioRecording();
  } finally {
    recorder?.clearOnAudioReady?.();
    recorder?.clearOnError?.();
    peakCallback = null;
    await AudioManager.setAudioSessionActivity(false).catch(() => {});
  }
};
