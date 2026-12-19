export const DEFAULT_AUDIO_EXTENSION = 'm4a';
export const DEFAULT_AUDIO_CONTENT_TYPE = 'audio/mp4';
export const IOS_PREFERRED_UPLOAD_EXTENSION = 'm4a';
export const IOS_PREFERRED_UPLOAD_CONTENT_TYPE = 'audio/mp4';

const EXTENSION_TO_MIME_TYPE = Object.freeze({
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  caf: 'audio/x-caf',
  aac: 'audio/aac',
});

export const inferAudioExtension = (fileUri, fallback = DEFAULT_AUDIO_EXTENSION) => {
  const normalized = `${fileUri || ''}`.trim();
  const match = normalized.match(/\.([A-Za-z0-9]+)(\?.*)?$/);
  const extension = (match?.[1] || '').toLowerCase();
  return extension || fallback;
};

export const inferAudioContentType = (fileUri, fallback = DEFAULT_AUDIO_CONTENT_TYPE) => {
  const extension = inferAudioExtension(fileUri);
  return EXTENSION_TO_MIME_TYPE[extension] || fallback;
};

export const buildAudioUploadFilename = ({
  fileUri,
  prefix = 'voice-drop',
  forceExtension = '',
} = {}) => {
  const extension = (forceExtension || inferAudioExtension(fileUri)).toLowerCase();
  const safePrefix = `${prefix || 'voice-drop'}`.trim() || 'voice-drop';
  return `${safePrefix}-${Date.now()}.${extension || DEFAULT_AUDIO_EXTENSION}`;
};

export const sanitizeDebugUrl = (value) => {
  const raw = `${value || ''}`.trim();
  if (!raw) {
    return '';
  }

  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch (_error) {
    return raw.split('?')[0];
  }
};
