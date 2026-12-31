import type { FeedbackObservation } from '@/features/feedback/model';
import type { Expression, Named } from '@/features/feedback/movements';
import type { TeachStep } from '@/features/feedback/teach';
import type { LightingState } from '@/features/lighting/model';
import type { VoiceSummary } from '@/features/feedback/recordedVoice';

const movements = {
  wide: 'Eyes wide open. You may look surprised.',
  squint: 'Eyes narrowed.',
  browsDown: 'Brows drawn down. You may look angry or serious.',
  browsUp: 'Eyebrows raised.',
  frown: 'Mouth corners turned down. You may look sad.',
  jaw: 'Mouth open.',
  smile: 'Smiling. You look happy.',
  half: 'Half smile.',
  laugh: 'Big open smile. You look happy.',
  angry: 'You may look angry.',
  surprised: 'You may look surprised.',
  sad: 'You may look sad.',
  scared: 'You may look scared.',
  disgusted: 'You may look disgusted.',
};
function movementText(name: Named) {
  if (name in movements) return movements[name as Expression];
  return `You may look ${name.replace('|', ' or ')}.`;
}
type Facing = 'front' | 'back';
// The back camera may be pointed at someone else, so it never says “you”.
function expressionText(value: FeedbackObservation, facing: Facing = 'front') {
  if (value.eyesClosed) return 'Eyes appear closed.';
  if (value.oneEyeClosed) return 'One eye appears closed.';
  const text = value.movement
    ? movementText(value.movement)
    : value.smiling === null
      ? null
      : value.smiling
        ? movements.smile
        : value.faceRead
          ? 'Neutral expression.'
          : 'No smile detected.';
  if (!text || facing === 'front') return text;
  return text.replace('You may look', 'This face may look').replace('You look', 'This face looks');
}

// On the back camera the person holding the phone moves, not the person in the picture.
const backLighting = {
  dark: 'Lighting too dark. Move closer to a light.',
  tooBright: 'The light on the person is too bright. Move them away from it.',
  backlit: 'Bright light behind the person. Move so the light is behind you.',
  shadowLeft: 'Shadow on the left side of the face. Move so light falls on both sides.',
  shadowRight: 'Shadow on the right side of the face. Move so light falls on both sides.',
  shadowTop: 'Shadow on the upper face. Move so light reaches it from the front.',
  shadowBottom: 'Shadow on the lower face. Move so light reaches it from the front.',
};

// All user facing text lives here so more languages can be added later.
// Functions are used where a string needs numbers or names inserted.

export const en = {
  appName: 'llumi',
  background: {
    objectLabels: [
      'person',
      'bicycle',
      'car',
      'motorcycle',
      'airplane',
      'bus',
      'train',
      'truck',
      'boat',
      'traffic light',
      'fire hydrant',
      '???',
      'stop sign',
      'parking meter',
      'bench',
      'bird',
      'cat',
      'dog',
      'horse',
      'sheep',
      'cow',
      'elephant',
      'bear',
      'zebra',
      'giraffe',
      '???',
      'backpack',
      'umbrella',
      '???',
      '???',
      'handbag',
      'tie',
      'suitcase',
      'frisbee',
      'skis',
      'snowboard',
      'sports ball',
      'kite',
      'baseball bat',
      'baseball glove',
      'skateboard',
      'surfboard',
      'tennis racket',
      'bottle',
      '???',
      'wine glass',
      'cup',
      'fork',
      'knife',
      'spoon',
      'bowl',
      'banana',
      'apple',
      'sandwich',
      'orange',
      'broccoli',
      'carrot',
      'hot dog',
      'pizza',
      'donut',
      'cake',
      'chair',
      'couch',
      'potted plant',
      'bed',
      '???',
      'dining table',
      '???',
      '???',
      'toilet',
      '???',
      'tv',
      'laptop',
      'mouse',
      'remote',
      'keyboard',
      'cell phone',
      'microwave',
      'oven',
      'toaster',
      'sink',
      'refrigerator',
      '???',
      'book',
      'clock',
      'vase',
      'scissors',
      'teddy bear',
      'hair drier',
      'toothbrush',
    ],
    roomLabels: {
      lamp: 'lamp',
      cabinet: 'cabinet or shelf',
      picture: 'picture',
      pillow: 'pillow',
      carpet: 'carpet',
      mirror: 'mirror',
      flowers: 'flowers',
      basket: 'basket',
      nightstand: 'bedside table',
      stove: 'stove',
      washer: 'washing machine',
      fan: 'fan',
      stool: 'stool',
      sign: 'sign',
      flag: 'flag',
    },
    title: 'Background recognition',
    waiting: 'Checking the background. Hold still.',
    debug: ({ kind, took }: { kind: string | null; took: number }) =>
      kind ? `Object model ${kind}. Last check ${Math.round(took)} ms.` : 'No object model loaded.',
    noObjects: 'Background is not clear. It may be plain or too far away. Tap Describe for more.',
    faceTooClose: 'Your face covers most of the picture. Move back to show the background.',
    handheld: 'possible phone or remote',
    item: (label: string, position: 'left' | 'centre' | 'right') =>
      `${label} ${position === 'centre' ? 'in the centre' : `on the ${position}`}`,
    list: (items: string) => `In view: ${items}.`,
    warnings: {
      bright: 'Bright area behind you, possibly a window. Try turning away from it.',
      person: 'Another person may be in frame.',
      brightBack: 'Bright area behind the person, possibly a window. Try moving to the side.',
      clutter: 'Several objects are close to the face in the picture. Check for distractions.',
    },
    unavailable: 'Live object check paused. Trying again. You can still record.',
    describe: {
      label: 'Describe scene',
      text: 'Describe',
      hint: 'Describes the background in sentences',
    },
    cancel: { label: 'Cancel', hint: 'Stops the download or description' },
    thinking: 'Thinking',
    unpacking: 'Setting up scene descriptions. This happens once and can take a minute.',
    included: 'Included with llumi. No download needed.',
    description: (text: string) => `Estimated scene. ${text}`,
    fallback: (list: string) => `Using the object list. ${list}`,
    idleOnly: 'Finish your recording before describing the background or changing models.',
    information: { label: 'App information', hint: 'Privacy and About' },
    models: {
      label: 'Scene description models',
      hint: 'Included model, and an optional stronger one',
    },
    modelNames: {
      standard: 'Standard: LFM2.5-VL 450M',
      detailed: 'Detailed, stronger: Gemma 3n E2B',
    },
    modelHints: {
      standard: 'Works without a download',
      detailed: 'Optional 3.9 gigabyte download for phones with a lot of memory',
    },
    checking: 'Checking download size.',
    size: (bytes: number) =>
      bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} gigabyte` : `${Math.ceil(bytes / 1e6)} megabyte`,
    consent: (name: string, size: string) =>
      `${name} is a ${size} download. Photos stay on this phone.`,
    optional: 'It is optional and describes scenes in more detail. Standard works without it.',
    standardLicense: 'LFM Open License v1.0, by Liquid AI.',
    gemmaLicense:
      'Gemma 3n, converted by shreyashmakadia, under the Gemma Terms of Use. Google does not endorse llumi.',
    licence: { label: 'Licence', hint: 'Opens in your browser' },
    download: {
      label: 'Download model',
      hint: 'Accepts the size and licence above',
    },
    downloading: (progress: number) => `Downloading ${progress}%`,
    verifying: 'Checking the download. This can take a few minutes.',
    installed: 'Model installed and in use.',
    notInUse: 'Installed, not in use.',
    notInstalled: 'Model not installed',
    selected: 'In use.',
    select: {
      label: 'Use this model',
      hint: 'Uses this model for scene descriptions',
    },
    delete: {
      label: 'Delete model',
      hint: 'Removes it from this phone',
    },
    deleted: 'Model deleted',
    wifi: 'Connect to Wi-Fi, or allow mobile data in Download settings.',
    detailedCapacity:
      'This phone does not have enough memory or storage for the stronger model. Standard still works.',
    capacity: 'Not enough memory or storage for this model.',
    detailedUnsupported: 'Detailed mode is not available yet. Use Standard.',
    catalogFailed: 'Model information is unavailable. Try again later.',
    downloadFailed: 'Download failed. The object list still works.',
    cancelled: 'Cancelled',
    downloads: {
      label: 'Download settings',
      hint: 'Wi-Fi or mobile data',
    },
    mobileData: 'Allow model downloads over mobile data',
    downloadPolicy: 'Wi-Fi only by default. Downloads stop when you leave the app.',
    localOnly: 'Runs on this phone. Models can make mistakes.',
    benchmark: {
      label: 'Scene model benchmark',
      hint: 'Compare installed models on a photo from this phone',
      choose: 'Choose photo and compare models',
      chooseHint:
        'Opens the system photo picker and tests installed models sequentially. Does not download models.',
      intro:
        'Choose a photo containing a background. Both installed models run on the same local image, one at a time. Photos and results stay on this phone. No phone benchmark results have been recorded yet.',
      running: 'Running benchmark',
      missing: 'Not installed; skipped',
      failed: 'Failed or cancelled',
      result: (name: string, total: number, load: number, generation: number, text: string) =>
        `${name}. Total ${total} milliseconds. Verification and loading ${load} milliseconds. Generation ${generation} milliseconds. ${text}`,
      clear: 'Clear results',
      clearHint: 'Deletes the stored benchmark text and timings',
      noPhoto: 'No photo selected',
    },
  },

  common: {
    back: { label: 'Back', hint: 'Returns to the previous screen' },
    /** Spoken duration, e.g. 72 -> "1 minute 12 seconds". */
    duration: (totalSeconds: number) => {
      const total = Math.max(0, Math.round(totalSeconds));
      const m = Math.floor(total / 60);
      const s = total % 60;
      const minutes = m === 0 ? '' : `${m} ${m === 1 ? 'minute' : 'minutes'}`;
      const seconds = s === 0 && m > 0 ? '' : `${s} ${s === 1 ? 'second' : 'seconds'}`;
      return [minutes, seconds].filter(Boolean).join(' ');
    },
    on: 'On',
    off: 'Off',
    doubleTapToChange: 'Swipe up or down to change',
    toggleHint: (isOn: boolean) => `Turns ${isOn ? 'off' : 'on'}`,
    linkFailed: 'The link could not be opened. Try again later.',
  },

  onboarding: {
    title: 'Welcome to llumi',
    appearance: {
      label: 'Appearance',
      hint: 'Switch between Midnight, light and device colours',
      dark: 'Midnight',
      light: 'Light',
      system: 'Device colours',
    },
    tutorialTitle: 'Tutorial',
    nextStep: 'Next',
    screenAnnouncement: 'Welcome to llumi',
    intro: 'Choose Camera to start filming or Tutorial to practise. Approvals are in Settings.',
    home: { label: 'Home', hint: 'Returns to Tutorial and Camera' },
    start: { label: 'Tutorial', hint: 'Short lessons, one per mode' },
    skip: { label: 'Camera', hint: 'Opens the camera or helps you allow camera access' },
    again: { label: 'Listen again', hint: 'Reads this page aloud' },
    next: { label: 'Continue', hint: 'Next step' },
    lesson: (step: number, total: number) => `Lesson ${step} of ${total}`,
    lessons: [
      {
        title: 'Camera controls',
        text: 'Swipe the bar to choose a mode. Tap Record to start and again to stop. A volume key works too, unless your screen reader uses it. Tap the preview to hear what to do.',
        example: ['Recording.', 'Stopped.'],
      },
      {
        title: 'Framing mode',
        text: 'Beeps tell you where to move the phone. 1 beep is left, 2 is right, high is up, low is down. 3 quick beeps mean closer or further. When your microphone records, llumi vibrates instead.',
        example: ['Move left.', 'Move right.', 'Move up.', 'Move down.', 'Face in frame.'],
      },
      {
        title: 'Lighting mode',
        text: 'llumi checks the light on your face and in the room. To find brighter light, choose Light scan in Tools.',
        example: ['Light behind you. Turn to face the light.', 'Lighting good.'],
      },
      {
        title: 'Feedback mode',
        text: 'llumi describes how your face and posture look. Face the camera on your own. Teach my face learns your own expressions.',
        example: ['Smiling.', 'Sit up straight.'],
      },
      {
        title: 'Background mode',
        text: 'llumi reads out objects around you. Tap the preview to hear them again. For more detail, choose Describe scene in Tools.',
        example: ['In view: chair on the left, laptop in the centre.'],
      },
    ],
    hearExample: { label: 'Hear example', hint: 'Plays what this mode sounds like' },
    accessIntro:
      'Camera access is needed to film. The rest is optional. Choose each permission separately.',
    firstIntro: 'Tap Continue once. Your phone then asks about each of these.',
    firstFinish: { label: 'Continue', hint: 'Asks for everything, then opens Home' },
    needCamera: 'Allow the camera above to start filming.',
    accessTitle: 'Approvals',
    accessStep: (step: number, total: number) => `Access ${step} of ${total}`,
    finish: { label: 'Open camera', hint: 'Opens the camera or helps you allow camera access' },
  },

  camera: {
    screenAnnouncement: 'Camera. Choose a mode. Record at the bottom. Flip camera on the right.',
    retryHint: 'Restarts the camera',
    debugFramingOnly: 'Debug details are shown in Framing mode.',
    preview: {
      label: 'Camera view',
      hint: 'Speaks the current status',
    },
    starting: 'Starting camera',
    retry: 'Camera did not start. Tap here to retry.',
    settings: { label: 'Settings', hint: 'Opens settings' },
    tools: {
      label: 'Tools',
      hint: 'Shot planning, settings and extra mode controls',
      close: 'Close tools',
      back: 'Returns to the camera controls',
    },
    shotSettings: 'Shot and settings',
    flip: { label: 'Flip camera', hint: 'Front or back camera' },
    facing: { front: 'Front camera', back: 'Back camera' },
    recordingStarted: 'Recording',
    recordingCancelled: 'Recording cancelled',
    recordingStopped: 'Stopped',
    elapsed: (duration: string) => duration,
    timerLabel: (duration: string) => `Recording, ${duration}`,
    status: {
      idle: (mode: string, facing: string) => `${mode} mode. ${facing}.`,
      recording: (duration: string) => `Recording, ${duration}.`,
      notReady: 'Camera is not ready yet.',
    },
    record: {
      idleLabel: 'Record',
      stopLabel: 'Stop',
      idleHint: 'Starts filming',
      stopHint: 'Stops filming',
      volumeHint: 'Volume keys also work',
    },
    micOff: 'Video only. No sound will be saved.',
    audioChoice: {
      title: 'Record sound?',
      message:
        'Video only plays beeps and speech, and saves no sound. With microphone, wait about 3 seconds for the vibration, then speak. Only Stop stays on screen for TalkBack or VoiceOver. Double tap anywhere to stop. Without earphones, your last second is cut to remove the screen reader.',
      silent: 'Video only',
      microphone: 'Use microphone',
      cancel: 'Cancel',
    },
    flipFailed: 'Camera switch failed. Recording stopped to keep your clip.',
    notWhileRecording: 'Not while recording.',
    recordFailed: 'Recording failed. Please try again.',
    interrupted: 'Recording stopped. Another app needed the camera.',
    mode: {
      label: (mode: string) => `Mode: ${mode}`,
      hint: 'Starts automatic guidance for this mode',
    },
    modeChanged: (mode: string) => `${mode} mode`,
    subject: {
      label: (subject: string) => `Subject: ${subject}`,
      hint: 'Plan your shot or change settings',
    },
    modes: {
      framing: 'Framing',
      lighting: 'Lighting',
      feedback: 'Feedback',
      background: 'Background',
    },
  },

  subject: {
    title: 'Shot and settings',
    screenAnnouncement: 'Shot and settings.',
    prompt: 'What should I keep in frame?',
    options: {
      face: 'My face',
      person: 'My whole body',
    },
    pick: { hint: 'Keeps this in frame' },
    selected: (name: string) => `${name} selected`,
    faceOnly: 'Only face tracking is available for now.',
    guidanceHelp:
      'In Tone and voice, beeps help after four seconds of the same correction. In Tone only, they start immediately. Keep your head still and move the phone. 1 beep means left. 2 beeps mean right. A high beep means up. A low beep means down. 3 quick beeps mean closer or further. Faster signals mean you’re nearly there. A chime and vibration confirm your shot.',
  },

  shot: {
    title: 'Plan my shot',
    hint: 'Describe a shot or choose face position and distance',
    help: 'Tap Describe my shot. After the vibration, say “close-up in the centre” or “wide shot with room on the right”. Or choose position and distance below.',
    current: 'Current shot',
    position: 'Face position',
    distance: 'Distance',
    positions: {
      free: 'Anywhere safe',
      left: 'Left third',
      centre: 'Centre',
      right: 'Right third',
    },
    sizes: { flexible: 'Any distance', close: 'Close-up', wide: 'Wide shot' },
    apply: 'Use this shot',
    applyHint: 'Return to Framing mode',
    speak: 'Describe my shot',
    speakHint: 'Suggests a shot using on-device English speech',
    cancel: 'Cancel listening',
    cancelHint: 'Stops speech recognition',
    preparing: 'Preparing microphone…',
    listening: 'Listening…',
    denied: 'Microphone and speech access are needed. You can still use the controls below.',
    unavailable: 'On-device English speech unavailable. Choose position and distance below.',
    retry: 'Try saying “close-up on the left”, or use the controls below.',
    suggestion: (description: string) =>
      `Suggested shot. ${description}. Choose Use this shot to confirm.`,
  },

  framing: {
    states: {
      searching: 'Face not found. Hold the phone at eye level and slowly sweep sideways.',
      unavailable: 'Face guidance is unavailable. You can still record.',
      good: 'Face in frame.',
      left: 'Move phone left.',
      right: 'Move phone right.',
      up: 'Raise phone.',
      down: 'Lower phone.',
      back: 'Too close. Move phone back.',
      closer: 'Move phone closer.',
    },
    looking: 'Looking for your face.',
    searchingBack: 'No face in view. To film a person, slowly sweep the phone sideways.',
    lastSeen: {
      left: 'Face last seen on the left. Move phone left.',
      right: 'Face last seen on the right. Move phone right.',
      up: 'Face last seen at the top. Raise phone.',
      down: 'Face last seen at the bottom. Lower phone.',
    },
    widening: 'Widening the shot.',
    zooming: 'Zooming in slightly.',
    debug: (fps: number, box: { x: number; y: number; width: number; height: number } | null) =>
      `Guidance ${Number(fps).toFixed(1)} updates/s. ${box && typeof box === 'object' ? `Box ${[box.x, box.y, box.width, box.height].map((v) => Number(v).toFixed(2)).join(', ')}` : 'No target'}`,
  },

  feedback: {
    on: 'Live feedback started.',
    off: 'Live feedback is off. Turn it on in Settings, Live feedback.',
    poseUnavailable: 'Posture check is limited on this phone. Head tilt still works.',
    teach: { label: 'Teach my face', hint: 'Learns your expressions in 5 short steps' },
    teachOffer:
      'Tip. Teach my face, on this screen, helps llumi tell your angry, scared, sad and surprised faces apart.',
    stopTeaching: { label: 'Stop teaching', hint: 'Keeps what llumi knew before' },
    teachSteps: {
      relax: 'Look at the camera, relax your face and hold still.',
      sad: 'Now look sad and hold.',
      scared: 'Now look scared and hold.',
      angry: 'Now look angry and hold.',
      surprised: 'Now look surprised and hold.',
    } satisfies Record<TeachStep, string>,
    teachAgain: (step: string) => `That was close to your relaxed face. Make it stronger. ${step}`,
    taught: (learned: string, unclear: string) =>
      learned
        ? `Learned your ${learned} face. Saved on this phone.` +
          (unclear ? ` Not clear enough: ${unclear}.` : '')
        : 'Your expressions looked too alike to learn. Try stronger ones in good light.',
    teachStopped: 'Teaching stopped.',
    teachFailed: 'Teaching stopped. Face the camera in good light and try again.',
    forget: { label: 'Forget my face', hint: 'Deletes the expressions you taught' },
    forgotten: 'Your expressions were deleted.',
    darkGlasses: 'Dark glasses seen. Reading mouth and head only.',
    turnFace: 'Turn your face to camera.',
    basic: 'Detailed facial movements unavailable. Basic cues still work.',
    expression: (value: FeedbackObservation, facing?: Facing) =>
      value.eyesClosed ? null : expressionText(value, facing),
    status: (value: FeedbackObservation, facing?: Facing) => {
      const looking =
        facing === 'back'
          ? 'No face in view. Feedback needs a person in the picture.'
          : 'Looking for your face.';
      if (!value || typeof value !== 'object') return looking;
      const parts = [
        value.eyeContact === null
          ? ''
          : value.eyeContact
            ? 'Facing camera.'
            : facing === 'back'
              ? 'Looking away from camera.'
              : value.darkGlasses
                ? 'Turn your face to camera.'
                : 'Look at camera.',
        expressionText(value, facing),
        value.posture === 'good'
          ? 'Upright.'
          : value.posture === 'tilted'
            ? facing === 'back'
              ? 'Head tilted.'
              : 'Level your head.'
            : value.posture === 'slouching'
              ? facing === 'back'
                ? 'Slouching.'
                : 'Sit up straight.'
              : '',
      ].filter(Boolean);
      return parts.length ? parts.join(' ') : looking;
    },
    cues: {
      eyesClosed: 'Eyes appear closed.',
      lookAtCamera: 'Look at camera.',
      trySmiling: 'Try smiling.',
      sitUp: 'Sit up straight.',
      levelHead: 'Level your head slightly.',
    },
    // The back camera films someone else, so these tell the person filming what they would see.
    backCues: {
      eyesClosed: 'Eyes appear closed.',
      lookAtCamera: 'This person is looking away from the camera.',
      trySmiling: 'No smile detected.',
      sitUp: 'This person may be slouching.',
      levelHead: 'Head tilted.',
    },
    analyseVoice: {
      label: 'Voice analysis',
      hint: 'Checks volume, pace and tone of this video',
    },
    cancelVoice: {
      label: 'Cancel analysis',
      hint: 'Stops the voice check',
    },
    voiceWorking: 'Checking your voice.',
    voiceUnavailable: 'Voice check failed. Your video is kept.',
    progress: (fraction: number) => `Voice measurements ${Math.round(Number(fraction) * 100)}%.`,
    voiceSummary: (value: VoiceSummary, detailed = false) => {
      if (!value || typeof value !== 'object') return 'Voice was not measured.';
      const level =
        value.quietPercent === null
          ? 'No measurable voice level.'
          : `Quiet in ${value.quietPercent}% of measured audible samples.${value.quietPercent >= 30 ? ' Speak louder.' : ''}`;
      const pace =
        value.wordsPerMinute === null
          ? 'Speaking pace unavailable.'
          : `Speaking pace ${Math.round(value.wordsPerMinute)} words per minute. ${value.wordsPerMinute < 130 ? 'Speed up slightly.' : value.wordsPerMinute > 160 ? 'Slow down slightly.' : 'Pace in the target range.'}`;
      const pitch =
        value.monotone === null
          ? 'Not enough voiced audio for a tone variation estimate.'
          : detailed && value.monotone
            ? 'Limited pitch variation. Try varying your tone.'
            : `Pitch variation ${Number(value.pitchVariationSemitones).toFixed(1)} semitones.`;
      return `${level} ${pace} ${pitch}`;
    },
    voiceFallback:
      'Feedback mode checks head position, facial movements and posture. For more detailed cues, face the camera on your own. Voice is checked after filming, from Review. Audio stays on this phone.',
  },

  lighting: {
    states: {
      waiting: 'Measuring lighting. Hold still for a moment.',
      unavailable: 'Lighting guidance is unavailable. You can still record.',
      needsFace: 'Face not found. Checking overall brightness.',
      dark: 'Lighting too dark. Move towards a light.',
      tooBright: 'Too bright. Turn or move away from the light.',
      backlit: 'Light behind you. Turn to face the light.',
      shadowLeft: 'Shadow on the left side of your preview. Turn slightly right.',
      shadowRight: 'Shadow on the right side of your preview. Turn slightly left.',
      shadowTop: 'Shadow above your face. Adjust the light or lower your chin slightly.',
      shadowBottom: 'Shadow under your face. Tilt your head up slightly.',
      good: 'Lighting good.',
    },
    describe: (state: LightingState, facing: 'front' | 'back'): string =>
      state === 'needsFace' && facing === 'back'
        ? 'No face in view. Overall light is bright enough.'
        : facing === 'back' && state in backLighting
          ? backLighting[state as keyof typeof backLighting]
          : en.lighting.states[state],
    scan: { label: 'Light scan', hint: 'Finds a brighter direction as you turn' },
    cancelScan: { label: 'Cancel scan', hint: 'Stops the light scan' },
    scanIdleOnly: 'Light scan works when you are not recording.',
    motionExplain: 'Light scan uses motion sensors. Your phone may ask for access.',
    motionUnavailable: 'Motion access is off. Lighting checks still work.',
    scanInstructions: 'Hold the phone upright and slowly turn in a full circle.',
    scanning: (progress: number) =>
      `Scanning for light. ${Math.round(Number(progress) * 100)}% covered.`,
    scanTurn: (direction: string, degrees: number) =>
      Number(degrees) <= 10
        ? 'Hold this direction for a moment.'
        : `Brighter area ${direction}. Turn about ${degrees} degrees.`,
    scanDone: 'Brighter direction found. Hold still.',
    scanFailed: 'No brighter direction found. Move near a light and try again.',
    debug: (overall: number, face: number | null) =>
      `Brightness ${Number(overall).toFixed(0)}. Face ${face === null ? 'not found' : Number(face).toFixed(0)}.`,
  },

  review: {
    title: 'Review',
    screenAnnouncement: 'Review',
    empty: 'No recording yet',
    nextSteps: 'Not saved yet. Play, Retake, Save or Share.',
    unsaved: {
      title: 'Video not saved',
      message: 'Save it to Photos to keep it.',
      save: 'Save to Photos',
      delete: 'Delete video',
      stay: 'Cancel',
    },
    noAudio: 'This video has no recorded sound.',
    play: { label: 'Play', hint: 'Plays the video' },
    share: {
      label: 'Share',
      hint: 'Choose an app, then finish posting there',
    },
    shareTitle: 'Share your llumi recording',
    shareMissing: 'This video is no longer in llumi. Check Photos, or Retake.',
    shareUnavailable: 'Sharing is unavailable. You can still save to Photos.',
    shareFailed: 'Sharing did not open. Try again.',
    busy: 'Please wait.',
    /** One short row per result, like a settings list. Unmeasured items share one row. */
    results: {
      length: 'Length',
      sound: 'Sound',
      noSound: 'None recorded',
      inFrame: 'Time fully in frame',
      inFrameShort: 'In frame',
      lighting: 'Time well lit',
      darkEnd: 'Dark at end',
      facing: 'Facing camera',
      smiling: 'Smiling',
      upright: 'Upright',
      volume: 'Quiet',
      pace: 'Pace',
      tone: 'Tone',
      tracking: 'Face tracking',
      noFace: 'No face detected',
      area: 'Average face area visible',
      estimated: 'Estimated while detected',
      matched: 'Time matching shot',
      lost: 'Time without a face detection',
      face: 'Face framing',
      light: 'Lighting',
      checked: (time: string, total: string) => `Checked ${time} of ${total} seconds`,
      underTenth: 'under 0.1',
      share: (percent: number) => `${percent}%`,
      wordsPerMinute: (wpm: number) => `${Math.round(wpm)} words a minute`,
      semitones: (value: number) => `${Number(value).toFixed(1)} semitones`,
      flat: 'Flat, vary your tone',
      speakLouder: 'Speak louder',
      speedUp: 'Speed up',
      slowDown: 'Slow down',
      /** Spoken: "Facing camera 79%." */
      spoken: (label: string, value: string) => `${label} ${value}.`,
      spokenMissing: (names: string[]) =>
        names.length === 1 && names[0] === 'lighting'
          ? 'Lighting wasn’t measured. Try Lighting mode with your face in view.'
          : `No reading for ${[names].flat().join(', ')}.`,
    },
    save: { label: 'Save', hint: 'Saves to your photos' },
    savedLabel: 'Saved to Photos',
    retake: {
      label: 'Retake',
      hint: 'Deletes this take and films again',
    },
    saving: 'Saving',
    saved: 'Saved to Photos',
    alreadySaved: 'Already saved to Photos',
    saveDenied: 'Photos access is off. Allow it in phone settings. Sharing still works.',
    saveFailed: 'Saving failed. The video is still in llumi. Try again.',
    deleted: 'Video deleted',
  },

  playback: {
    title: 'Playback',
    screenAnnouncement: 'Playback',
    play: { label: 'Play', hint: 'Plays the video' },
    pause: { label: 'Pause', hint: 'Pauses the video' },
    restart: { label: 'From beginning', hint: 'Plays from the start' },
    position: (position: string, duration: string) => `${position} of ${duration}`,
    ended: 'Playback finished',
    failed: 'This video could not be played. You can still save or share it.',
    analysisOff: 'Voice analysis needs a video with sound and Voice turned on in Settings.',
    reviewOnly: 'Go back to Review to save, share or retake.',
  },

  permissions: {
    title: 'Approvals',
    names: {
      camera: 'Camera',
      microphone: 'Microphone',
      speech: 'Spoken commands',
      photos: 'Add videos to Photos',
    },
    reasons: {
      camera: 'Films and guides you.',
      microphone: 'Adds sound to your videos.',
      speech: 'Lets you control llumi by voice.',
      photos: 'Saves finished videos.',
    },
    status: {
      allowed: 'Allowed',
      off: 'Off',
      unknown: 'Checking access',
      unavailable: 'Access could not be checked',
    },
    item: (name: string, status: string) => `${name}: ${status}`,
    detailHint: 'Explains this access',
    allowAccess: (name: string) =>
      name === 'Add videos to Photos' ? 'Allow saving to Photos' : 'Allow ' + name.toLowerCase(),
    manageAccess: (name: string) => name + ' in phone settings',
    allow: { label: 'Allow access', hint: 'Asks your phone for permission' },
    skip: { label: 'Skip', hint: 'Continues without this access' },
    granted: 'Access allowed',
    failed: 'Access could not be requested. Try again in Settings, Approvals.',
    speechRequiresMic: 'Spoken commands need the microphone first.',
    optional: 'Optional.',
    manageIntro: 'Choose an access type. Your phone settings have the final say.',
    deniedInfo: 'Off. Allow it here or in phone settings.',
    settingsFailed: 'Could not open phone settings. Open them and find llumi.',
    photos: {
      explain: 'llumi saves each video to your photos. Your phone will ask for permission.',
    },
    camera: {
      explain: 'llumi needs the camera to film you. Your phone will ask for access.',
      denied: 'Camera access is off. Allow it in phone settings.',
      screenText: 'Camera access is off',
    },
    microphone: {
      explain: 'llumi records sound and listens for commands. Your phone will ask for access.',
      denied: 'Microphone is off, so videos have no sound. Allow it in phone settings.',
    },
    speech: {
      explain: 'llumi can follow spoken commands. Your phone will ask for access.',
      denied: 'Speech recognition is off. Buttons still work.',
    },
    openSettings: { label: 'Open settings', hint: 'Opens phone settings for llumi' },
  },

  voice: {
    // Spoken only while the recognizer is paused, so these may contain command phrases.
    help: {
      camera:
        'On Camera you can say: start recording, stop recording when listening during filming is enabled, switch camera, focus on my face, check lighting, find light, cancel light scan, feedback on, feedback off, what is behind me, describe my background, cancel scene description, install detailed mode, use standard mode, use detailed mode, delete standard mode, delete detailed mode, or llumi help.',
      review:
        'On Review you can say: play video, save video, retake video, post video to open the share sheet, analyse my voice, or llumi help. Complete posting in the app you choose.',
      playback:
        'While paused you can say: play video, restart video, analyse my voice, or llumi help. Use the Pause button while playing, and Cancel analysis while analysing. Return to Review to save, share, or retake.',
    },
    reviewOnly: 'Finish a recording, then use Review for playback, saving and sharing.',
    cameraOnly: 'That command works on another screen.',
    unavailable: 'Spoken commands are not available on this phone.',
    whileRecordingOff: 'Commands pause while recording. Press a volume key to stop.',
  },

  settings: {
    title: 'Settings',
    screenAnnouncement: 'Settings',
    groups: {
      sound: { label: 'Sound and speech', hint: 'Voice speed, volume, cue type' },
      feedback: { label: 'Live feedback', hint: 'Which tips you hear' },
      camera: {
        label: 'Camera and recording',
        hint: 'Cues and time while filming',
      },
      more: { label: 'More', hint: 'Tutorial, models, privacy' },
    },
    verbosity: {
      label: 'Spoken guidance',
      help: {
        minimal: 'At least 5 seconds between spoken prompts.',
        standard: 'At least 3 seconds between spoken prompts.',
        detailed: 'At least 2 seconds between spoken prompts, with extra feedback tips.',
      },
      speedHelp: 'Voice speed changes how fast llumi speaks.',
      values: { minimal: 'Less often', standard: 'Standard', detailed: 'Frequent with tips' },
    },
    cueType: {
      label: 'Cue type',
      values: { tone: 'Tone only', voice: 'Voice only', both: 'Tone and voice' },
    },
    voiceRate: { label: 'Voice speed', value: (pct: number) => `${pct}%` },
    cueVolume: { label: 'Cue volume', value: (pct: number) => `${pct}%` },
    liveFeedback: { label: 'Live feedback' },
    feedbackTypes: {
      label: 'Choose feedback types',
      hint: 'Eye contact, facial movements, posture, voice',
    },
    eyeContact: { label: 'Eye contact' },
    expression: { label: 'Facial expression' },
    posture: { label: 'Posture' },
    voice: { label: 'Voice' },
    recordingAudioHelp:
      'With your microphone on, llumi vibrates, so beeps stay out of your video. Earphones add sound but are optional. Video only plays beeps aloud and saves no sound. Without earphones, your video can pick up TalkBack or VoiceOver.',
    autoSave: { label: 'Save videos to Photos automatically' },
    recordingCues: {
      label: 'Recording sound',
      values: {
        earphonesOnly: 'Vibration, or sound in earphones',
        videoOnly: 'Video only with cues',
        pause: 'Pause cues',
        vibration: 'Vibration only',
      },
    },
    autoLens: { label: 'Auto lens switching' },
    elapsedTime: {
      label: 'Announce time while filming',
      values: { off: 'Off', s30: 'Every 30 seconds', s60: 'Every minute' },
    },
    voiceCommandsWhileRecording: { label: 'Voice commands while recording' },
    sceneModel: {
      label: 'Scene description model',
      hint: 'Standard, or Detailed if downloaded',
    },
    replayTutorial: { label: 'Replay tutorial', hint: 'Plays the lessons again' },
    reverseSelfie: 'Reverse selfie left and right cues',
    reverseSelfieHelp:
      'Keep your head still and move the phone as directed. If this consistently moves your face farther from the target, reverse the front camera’s spoken directions and beeps.',
    framing: {
      label: 'Framing preferences',
      hint: 'Lens switching and safe zone',
    },
    safeZone: {
      label: 'Safe zone',
      value: (percent: number) => `${percent}% of the frame`,
      help: 'Smaller leaves more room around your face.',
    },
    privacy: { label: 'Privacy policy', hint: 'Opens in your browser' },
    about: { label: 'About llumi', hint: 'Version and licences' },
    version: (v: string) => `Version ${v}`,
    versionHint: 'App version',
    contact: (email: string) => `Contact: ${email}`,
    aboutBody:
      'llumi analyses video on your phone. Face detection by Google ML Kit may send usage data to Google. Spoken commands may use Apple or Google speech services. Optional model downloads come from Hugging Face. See the Privacy policy for details.',
    licences:
      'Licences: MoveNet Lightning, D-FINE and EfficientDet-Lite2 under Apache 2.0. LFM2.5-VL by Liquid AI under the LFM Open License v1.0. EmotiEffLib code by Sber AI Lab under Apache 2.0, its expression model trained on AffectNet for non-commercial use. FER by Justin Shenk under MIT. Gemma 3n, converted by shreyashmakadia, under the Gemma Terms of Use at ai.google.dev/gemma/terms. Google does not endorse llumi.',
    debugEnabled: 'Debug overlay on',
    debugDisabled: 'Debug overlay off',
  },

  status: {
    good: 'Good',
    adjust: 'Needs adjustment',
    problem: 'Subject cut off',
  },
} as const;

type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : { [K in keyof T]: Widen<T[K]> };

/** Shape every language file must match. */
export type Strings = Widen<typeof en>;
