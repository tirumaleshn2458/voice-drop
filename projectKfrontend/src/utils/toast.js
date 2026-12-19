import Toast from 'react-native-toast-message';

const normalizeMessage = (message, fallback) => {
  const text = `${message || ''}`.trim();
  return text || fallback;
};

export const showErrorToast = (message, title = 'Error') => {
  Toast.show({
    type: 'error',
    text1: normalizeMessage(title, 'Error'),
    text2: normalizeMessage(message, 'Something went wrong'),
    visibilityTime: 2400,
    autoHide: true,
    position: 'top',
    topOffset: 48,
  });
};
