import { deleteApi, getApi, postApi } from '../../requests/api';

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

export const likeDrop = async (dropId, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/like`, viewerGeo), {});
};

export const unlikeDrop = async (dropId, viewerGeo) => {
  return deleteApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/like`, viewerGeo));
};

export const incrementDropListen = async (dropId, viewerGeo) => {
  return postApi(withViewerGeo(`/api/feed/drops/${encodeURIComponent(dropId)}/listen`, viewerGeo), {});
};

export const reactToDrop = async (dropId, emoji, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/reaction`, viewerGeo), { emoji });
};

export const removeDropReaction = async (dropId, viewerGeo) => {
  return deleteApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/reaction`, viewerGeo));
};

export const fetchTopDropReactions = async (dropId) => {
  return getApi(`/api/profile/drops/${encodeURIComponent(dropId)}/reactions/top`);
};

export const reportDrop = async (dropId, payload = {}, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/report`, viewerGeo), payload);
};

export const hideDrop = async (dropId, viewerGeo) => {
  return postApi(withViewerGeo(`/api/profile/drops/${encodeURIComponent(dropId)}/hide`, viewerGeo), {});
};

export const unhideDrop = async (dropId) => {
  return deleteApi(`/api/profile/drops/${encodeURIComponent(dropId)}/hide`);
};

export const deleteDrop = async (dropId) => {
  return deleteApi(`/api/profile/drops/${encodeURIComponent(dropId)}`);
};
