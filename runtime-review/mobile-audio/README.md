# iPhone audio recovery

Runtime commit: 245966c7795dfd8c4535bade343a91fe157409d3

Audio initialization now immediately resumes the newly created context, before asynchronous sample decoding. Existing suspended or interrupted contexts can be resumed from touchend, pointerup and keyboard events, including toy drags. Foreground and pageshow events retry existing contexts without creating audio on page load. Optional AudioSession playback configuration is guarded by feature detection. Saved mute and volume choices remain respected.

Validation: typecheck, standalone build, whitespace checks, touch-emulated Chromium with 31 real MP3 decodes and nonzero output signal. Injected suspended/interrupted states test initial gesture unlock, subsequent touch, foreground and pageshow recovery; a single context is retained; saved zero volumes do not create one. The session API is simulated where absent. Windows Playwright WebKit exposes no Web Audio and is explicitly skipped. A physical iPhone, silent switch and hardware audio route were not tested.

References: https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/state and https://developer.mozilla.org/en-US/docs/Web/API/AudioSession/type
