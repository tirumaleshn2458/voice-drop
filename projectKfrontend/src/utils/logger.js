import { APP_CONFIG } from '../config';

const shouldLogInProduction = Boolean(APP_CONFIG?.behavior?.enableProductionLogs);

const emit = (level, event, payload) => {
  const isDevelopment = __DEV__ || APP_CONFIG?.environment?.isDevelopment;
  if (!isDevelopment && !shouldLogInProduction) {
    return;
  }

  const logPayload = {
    ts: new Date().toISOString(),
    event,
    ...(payload || {}),
  };

  if (level === 'error') {
    console.error(JSON.stringify(logPayload));
    return;
  }

  if (level === 'warn') {
    console.warn(JSON.stringify(logPayload));
    return;
  }

  if (__DEV__) {
    console.log(JSON.stringify(logPayload));
  }
};

export const appLogger = {
  info: (event, payload) => emit('info', event, payload),
  warn: (event, payload) => emit('warn', event, payload),
  error: (event, payload) => emit('error', event, payload),
};
