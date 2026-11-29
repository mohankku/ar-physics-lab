/* Body tracking with Google MediaPipe Pose (tasks-vision, the "lite"
 * model), loaded only when an experiment first asks for it: the engine is
 * shared with the hand tracker, plus a ~6 MB model, cached by the browser
 * afterwards. Video frames are analysed on this device; only the library
 * and model files are downloaded. */

var VERSION = "0.10.14";
var CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + VERSION;
var MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

var loading = null;

/* Resolves with a PoseLandmarker (GPU where available, else CPU). */
function loadPoseTracker() {
  if (loading) return loading;
  loading = import(CDN + "/vision_bundle.mjs").then(function(vision) {
    return vision.FilesetResolver.forVisionTasks(CDN + "/wasm").then(function(files) {
      var make = function(delegate) {
        return vision.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: delegate },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
      };
      return make("GPU").catch(function() { return make("CPU"); });
    });
  });
  loading.catch(function() { loading = null; });
  return loading;
}

/* One detection per call, with strictly increasing timestamps. Returns the
 * 33 landmarks ({x, y, z, visibility}, x and y as fractions of the frame) or null. */
function PoseTracker(landmarker) {
  this.landmarker = landmarker;
  this._last = 0;
}
PoseTracker.prototype.detect = function(video, nowMs) {
  if (!video || video.readyState < 2 || !video.videoWidth) return null;
  var ts = Math.max(nowMs, this._last + 1);
  this._last = ts;
  var res = this.landmarker.detectForVideo(video, ts);
  return res && res.landmarks && res.landmarks.length ? res.landmarks[0] : null;
};

export { loadPoseTracker, PoseTracker };
