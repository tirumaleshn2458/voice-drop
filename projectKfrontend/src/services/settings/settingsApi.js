import { deleteApi, getApi, patchApi, postApi } from '../../requests/api';

const withPaging = (basePath, cursor, limit) => {
  const search = new URLSearchParams();
  if (cursor) {
    search.append('cursor', cursor);
  }
  if (typeof limit === 'number') {
    search.append('limit', `${limit}`);
  }

  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
};

export const fetchSettings = async () => {
  return getApi('/api/settings');
};

export const updateSettings = async (payload) => {
  return patchApi('/api/settings', payload || {});
};

export const fetchBlockedUsers = async ({ cursor, limit = 25 } = {}) => {
  return getApi(withPaging('/api/settings/blocked-users', cursor, limit));
};

export const fetchMutedUsers = async ({ cursor, limit = 25 } = {}) => {
  return getApi(withPaging('/api/settings/muted-users', cursor, limit));
};

export const changePassword = async ({ currentPassword, newPassword }) => {
  return postApi('/api/settings/account/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  });
};

export const updateEmailAddress = async ({ email, emailVerificationToken }) => {
  return patchApi('/api/settings/account/email', {
    email,
    email_verification_token: emailVerificationToken,
  });
};

export const requestEmailUpdateCode = async ({ email }) => {
  return postApi('/api/settings/account/email/request-code', { email });
};

export const verifyEmailUpdateCode = async ({ email, otp }) => {
  return postApi('/api/settings/account/email/verify-code', { email, otp });
};

export const deactivateAccount = async () => {
  return postApi('/api/settings/account/deactivate', {});
};

export const deleteAccount = async () => {
  return deleteApi('/api/settings/account/delete');
};

export const logoutAllDevices = async () => {
  return postApi('/api/auth/logout-all', {});
};
