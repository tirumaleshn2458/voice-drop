import { postApi } from '../../../requests/api';

export const retrieveDropHotspots = async (payload) => {
  return postApi('/retrieve-drop-hotspots', payload);
};

export const retrieveNearbyDrops = async (payload) => {
  return postApi('/retrieve-nearby-drops', payload);
};
