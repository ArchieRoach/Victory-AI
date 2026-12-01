// Where viewers watch a live stream (FrameWorks, which replaced Livepeer Studio in Dec 2026).
export const PLAY_BASE = "https://foghorn.frameworks.network/play";
export const hlsUrl = (playbackId) => (playbackId ? `${PLAY_BASE}/${playbackId}/hls/index.m3u8` : null);
