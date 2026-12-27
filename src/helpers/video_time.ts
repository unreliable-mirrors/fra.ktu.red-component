/**
 * Where a video is when a scene has played for so many seconds, in seconds from the video's beginning. It plays from
 * `timeFrom`, for `timeLength` if that is more than 0.1, and at its end it starts over, as it does while it plays by itself.
 */
export const placeInVideo = (
  elapsed: number,
  video: {
    /** Of the whole file. Not a number, or infinite, while it isn't known. */
    duration: number;
    timeFrom: number;
    timeLength: number;
    speed: number;
  },
): number => {
  const duration = video.duration > 0 ? video.duration : Infinity;
  const from = video.timeFrom < duration ? video.timeFrom : 0;
  const length = video.timeLength > 0.1 ? video.timeLength : Infinity;
  return ((elapsed * video.speed) % Math.min(length, duration - from)) + from;
};
