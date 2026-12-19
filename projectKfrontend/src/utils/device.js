import DeviceInfo from 'react-native-device-info';

export const getDeviceId = () => {
  try {
    const id = DeviceInfo.getUniqueIdSync();
    if (id && typeof id === 'string') {
      return id;
    }
  } catch {
    // noop
  }

  return 'projectk-device';
};
