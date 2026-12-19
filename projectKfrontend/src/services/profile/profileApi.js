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

const withViewerGeo = (basePath, viewerGeo = {}) => {
  const search = new URLSearchParams();
  const latitude = Number(viewerGeo?.viewerLatitude);
  const longitude = Number(viewerGeo?.viewerLongitude);
  const radiusMeters = Number(viewerGeo?.viewerRadiusMeters);
  if (Number.isFinite(latitude)) {
    search.append('viewer_latitude', `${latitude}`);
  }
  if (Number.isFinite(longitude)) {
    search.append('viewer_longitude', `${longitude}`);
  }
  if (Number.isFinite(radiusMeters)) {
    search.append('viewer_radius_meters', `${Math.round(radiusMeters)}`);
  }
  const query = search.toString();
  return query ? `${basePath}?${query}` : basePath;
};

export const fetchMyProfile = async () => {
  return getApi('/api/profile/me');
};

export const updateMyProfile = async (payload) => {
  return patchApi('/api/profile/me', payload);
};

export const fetchProfileByUsername = async (username) => {
  return getApi(`/api/profile/${encodeURIComponent(username)}`);
};

export const fetchDropById = async (dropId) => {
  return getApi(`/api/profile/drops/${encodeURIComponent(dropId)}`);
};

export const followUser = async (username) => {
  return postApi(`/api/profile/${encodeURIComponent(username)}/follow`, {});
};

export const unfollowUser = async (username) => {
  return deleteApi(`/api/profile/${encodeURIComponent(username)}/follow`);
};

export const muteUser = async (username) => {
  return postApi(`/api/profile/${encodeURIComponent(username)}/mute`, {});
};

export const unmuteUser = async (username) => {
  return deleteApi(`/api/profile/${encodeURIComponent(username)}/mute`);
};

export const blockUser = async (username) => {
  return postApi(`/api/profile/${encodeURIComponent(username)}/block`, {});
};

export const unblockUser = async (username) => {
  return deleteApi(`/api/profile/${encodeURIComponent(username)}/block`);
};

export const reportUser = async (username, payload) => {
  return postApi(`/api/profile/${encodeURIComponent(username)}/report`, payload || {});
};

export const fetchProfileDrops = async (username, { cursor, limit = 20 } = {}) => {
  return getApi(withPaging(`/api/profile/${encodeURIComponent(username)}/drops`, cursor, limit));
};

export const fetchProfileHighlights = async (username, { cursor, limit = 20 } = {}) => {
  return getApi(withPaging(`/api/profile/${encodeURIComponent(username)}/highlights`, cursor, limit));
};

export const fetchSavedDrops = async ({ cursor, limit = 20 } = {}) => {
  return getApi(withPaging('/api/profile/me/saved', cursor, limit));
};

export const saveDrop = async (dropId, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/save`, viewerGeo), {});
};

export const unsaveDrop = async (dropId, viewerGeo) => {
  return deleteApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/save`, viewerGeo));
};

export const reportDrop = async (dropId, payload = {}, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/report`, viewerGeo), payload);
};

export const hideDrop = async (dropId, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/hide`, viewerGeo), {});
};

export const unhideDrop = async (dropId, viewerGeo) => {
  return deleteApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/hide`, viewerGeo));
};

export const pinDrop = async (dropId) => {
  return postApi(`/api/profile/drops/${encodeURIComponent(dropId)}/pin`, {});
};

export const unpinDrop = async (dropId) => {
  return deleteApi(`/api/profile/drops/${encodeURIComponent(dropId)}/pin`);
};

export const fetchProfileActivityMap = async (username) => {
  return getApi(`/api/profile/${encodeURIComponent(username)}/activity-map`);
};
