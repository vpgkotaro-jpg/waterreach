import { suggestPoints } from './model/greedy.js';
self.onmessage = async ({ data }) => {
  try {
    const value = await suggestPoints(data.grid, data.state, data.count, { onProgress: progress => self.postMessage({ progress }) });
    self.postMessage({ value });
  } catch (error) { self.postMessage({ error: error.message }); }
};
