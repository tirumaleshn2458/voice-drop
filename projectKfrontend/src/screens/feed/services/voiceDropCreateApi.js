import { backgroundUpload, UploadType } from 'react-native-compressor';

import { API_BASE_URL, postApi } from './apiClient';
import {
  DEFAULT_AUDIO_CONTENT_TYPE,
  sanitizeDebugUrl,
} from '../../../utils/audioFormat';
import { getDeviceId } from '../../../utils/device';
import { ensureApiAccessToken } from '../../../requests/api';

export const normalizeFileUri = (value) => {
  if (!value) {
    return '';
  }

  if (value.startsWith('file://') || value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }

  return `file://${value}`;
};

const toRelativeApiPath = (uploadUrl) => {
  if (!uploadUrl) {
    return '';
  }

  if (uploadUrl.startsWith('http://') || uploadUrl.startsWith('https://')) {
    try {
      const parsed = new URL(uploadUrl);
      return `${parsed.pathname}${parsed.search || ''}`;
    } catch (_error) {
      return uploadUrl;
    }
  }

  return uploadUrl.startsWith('/') ? uploadUrl : `/${uploadUrl}`;
};

const reportProgress = (written, total, onProgress) => {
  if (typeof onProgress !== 'function') {
    return;
  }

  const normalizedWritten = Number(written || 0);
  const normalizedTotal = Number(total || 0);
  if (normalizedTotal > 0) {
    onProgress(Math.max(0, Math.min(1, normalizedWritten / normalizedTotal)));
    return;
  }

  if (normalizedWritten > 0) {
    onProgress(0.15);
  }
};

const resolveUploadTargetUrl = (provider, uploadUrl) => {
  if (!uploadUrl) {
    return '';
  }

  if (provider === 'local') {
    const relativePath = toRelativeApiPath(uploadUrl);
    return relativePath.startsWith('/api/') ? `${API_BASE_URL}${relativePath}` : `${API_BASE_URL}${relativePath}`;
  }

  return uploadUrl;
};

const devLog = (...args) => {
  if (__DEV__) {
    console.log(...args);
  }
};

export const requestVoiceDropUploadUrl = async ({ filename, contentType, folder = 'voice-drops' }) => {
  return postApi('/api/aws/upload-url', {
    filename,
    content_type: contentType,
    folder,
  });
};

export const uploadVoiceDropAudio = async ({ uploadDescriptor, fileUri, contentType, onProgress }) => {
  const provider = uploadDescriptor?.provider || 's3';
  const uploadUrl = uploadDescriptor?.upload_url;
  if (!uploadUrl) {
    throw new Error('Upload URL is missing');
  }

  const normalizedFileUri = normalizeFileUri(fileUri);
  if (!normalizedFileUri) {
    throw new Error('Recorded file is missing');
  }

  const resolvedContentType = contentType || uploadDescriptor?.content_type || DEFAULT_AUDIO_CONTENT_TYPE;
  const targetUploadUrl = resolveUploadTargetUrl(provider, uploadUrl);
  if (!targetUploadUrl) {
    throw new Error('Upload target URL is missing');
  }
  const accessToken = provider === 'local'
    ? await ensureApiAccessToken({ allowRefresh: true })
    : null;
  if (provider === 'local' && !accessToken) {
    throw new Error('Your session expired. Please login again before uploading.');
  }
  const requestHeaders = {
    'Content-Type': resolvedContentType,
  };
  if (provider === 'local' && accessToken) {
    requestHeaders.Authorization = `Bearer ${accessToken}`;
    requestHeaders['X-Device-ID'] = getDeviceId();
  }

  devLog('[VoiceDrop][Upload] upload requested', {
    provider,
    objectKey: uploadDescriptor?.s3_key || uploadDescriptor?.object_key || null,
    contentType: resolvedContentType,
    fileUri: normalizedFileUri,
    uploadUrl: sanitizeDebugUrl(targetUploadUrl),
  });

  const uploadResponse = await backgroundUpload(
    targetUploadUrl,
    normalizedFileUri,
    {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      headers: requestHeaders,
    },
    (written, total) => reportProgress(written, total, onProgress)
  );

  const uploadStatus = Number(uploadResponse?.status || 0);
  if (uploadStatus === 401 || uploadStatus === 403) {
    const authError = new Error('Your session expired. Please login again before uploading.');
    authError.status = uploadStatus;
    authError.code = 'UPLOAD_AUTH_FAILED';
    throw authError;
  }
  if (!uploadStatus || uploadStatus < 200 || uploadStatus >= 300) {
    throw new Error(`Upload failed with status ${uploadStatus || 'unknown'}`);
  }

  if (typeof onProgress === 'function') {
    onProgress(1);
  }

  devLog('[VoiceDrop][Upload] upload completed', {
    provider,
    objectKey: uploadDescriptor?.s3_key || uploadDescriptor?.object_key || null,
    contentType: resolvedContentType,
    status: uploadStatus,
  });

  const publicUrlRaw =
    uploadDescriptor?.cloudfront_url ||
    uploadDescriptor?.public_url ||
    uploadDescriptor?.upload_url;
  const publicUrl = publicUrlRaw?.startsWith('/api/') ? `${API_BASE_URL}${publicUrlRaw}` : publicUrlRaw;

  return {
    provider,
    objectKey: uploadDescriptor?.s3_key || uploadDescriptor?.object_key,
    audioUrl: publicUrl,
  };
};

export const createVoiceDrop = async ({
  title,
  audioUrl,
  audioObjectKey,
  durationSeconds,
  latitude,
  longitude,
  waveformPeaks = [],
}) => {
  return postApi('/api/feed/create-voice-drop', {
    title,
    audio_url: audioUrl,
    audio_object_key: audioObjectKey,
    duration_seconds: durationSeconds,
    latitude,
    longitude,
    waveform_peaks: Array.isArray(waveformPeaks) ? waveformPeaks : [],
  });
};
