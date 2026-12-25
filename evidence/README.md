# Booth polish pass

73 tests passed. See tests-polish.txt and build-polish.txt. Regression coverage includes skipping timed setup after manual reach calibration and retrying anonymous score storage after failure.

Headless Chrome ran the local production build with simulated camera and tracking data. All three sports opened, lowering the hands paused play, and a simulated open-to-closed hand scored 50. Checked button bounds and center hit targets on English and Thai menus at four viewport sizes. No layout failures or browser errors reported. See polish-*.png. These checks do not measure real camera latency, paddle recognition or large-screen accuracy.

# Darts and table tennis setup

70 automated tests passed. See tests-sport-timer.txt and build-sport-timer.txt. Timed setup covers automatic start, resume, losing tracking at the deadline and preserving the four-corner map. Physical camera performance remains unverified.

# Four-corner countdown

68 automated tests passed. See tests-corners.txt and build-corners.txt. The tests include five-second timing, moving and lowered hands, small reaches, reversed coordinates, identical readings and missing observations. Real large-display accuracy remains unverified.

# Play button update

66 tests passed including skipping guided calibration for all three sports, resuming, resetting and waiting for a physical paddle. See tests-play.txt and build-play.txt.

# Boxing response update

62 automated tests passed. See tests-boxing.txt and build-boxing.txt. Simulated time from confirmed punch to contact was 50–67 ms at 20, 30, 60 and 120 Hz. The test uses a fixed simulation timestep at each frequency. Camera capture, inference and actual display latency are excluded. A separate test supplies synchronized depth and elbow motion to the filter, and checks extension, return and guard. Physical play remains unverified.

# Local update for hand controls

The local update passed 58 automated checks. See tests-hand.txt and build-hand.txt. These include simulated palm noise, rapid motion, open-to-closed throws, opposite hand combinations, tracking dropouts and blocking with one arm. The previous browser replay below predates this update. The changes have not been validated with a person at the booth.

# CORNER Arena 3.2.0 verification

The included test log covers 50 Node tests. Run npm ci, npm test and npm run build to repeat with Node 24 or 26. This release used Node 26.13.1. The Vite chunk size warning concerns the bundled React and 3D engine code. All assets are served locally.

## Camera processing
Chrome on macOS received a looped, prerecorded TensorFlow pose_1.mp4 through a 640 × 480 canvas stream at a requested 30 fps. The application ran the bundled pose inference worker. In one 8.5 second startup run there were 231 responses with one pose and 231 right wrist visibility values above 0.5. Median frame timestamp to pose worker reply was 49.5 ms. No external request was observed. This measures a particular clip and device. It excludes real sensor latency, display latency and the effects of running the palm model at the same time. The setup screenshots mask the video for privacy.

## Controlled checks
- Tests inject landmarks or generated pixels. The two paddle integration tests wait 3.25 seconds with no paddle, then supply the face or tag, raise it and return to the neutral pose, reach play and remove it. Elbow and wrist visibility are zero. Another test delays acquisition until 26 seconds.
- The supplied SVG was also decoded in a synthetic Chrome canvas at four scales, rotated and foreshortened. Only 16h5 ID 0 is supported.
- Tests cover mirrored and off-center fingertip ranges, rejection of a bad center, seated reach, noisy and fast wrist motion, hand swaps, activation gates, score consent, resets, dart direction, collision sweeps, Easy alignment, point rules and skinned rig behavior. The camera-only menu flow test supplies target IDs directly to Session. It does not measure human accuracy.
- Run python3 evidence/verify.py before rebuilding to check packaged file hashes, entry points, offline assets and models. The manifest excludes evidence files.

## Before opening the booth
Use Test camera on the actual computer with the lens below the screen. Confirm each shoulder, elbow and hand moves correctly in the mirror. Try the four five-second targets while seated. Try both slow and fast lateral passes. Test the red face, then the printed tag under the booth lighting. Cover the face to confirm play freezes. Check a near miss, return, pause, resume and Next player before admitting visitors.

No live webcam, physical paddle, paper print, participant session or Windows execution was verified. The full new menu and match sequence was tested in code, not end-to-end in Chrome. The browser replay is a setup check. Game metrics are not clinical measurements.
