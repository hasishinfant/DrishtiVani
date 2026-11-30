import type { SupportedLanguage, TimeSlot } from '../../shared/types.ts';

export interface LanguageStrings {
  nativeName: string;
  /** Spoken when the strip is on the prescription but for a different time. {found} {foundSlot} {asked} */
  wrongSlotTemplate: string;
  /** {asked} {expected} */
  wrongSlotExpected: string;
  slotNames: Record<TimeSlot, string>;
  notNowLabel: string;
  englishName: string;
  appName: string;
  tagline: string;
  cameraActive: string;
  cameraDenied: string;
  cameraUnavailable: string;
  externalAiNotice: string;
  demoModeBanner: string;
  youAskedLabel: string;
  familyAlertBtn: string;
  /** {name} */
  familyAlertOpened: string;
  familyAlertNoContact: string;
  quotaFallbackBanner: string;
  offlineBanner: string;
  holdSteadySpeak: string;
  tiltGlareCoach: string;
  moveCloserCoach: string;
  clarifySpeechPrompt: string;
  tapAndSpeak: string;
  listeningHold: string;
  stopAndAsk: string;
  processingText: string;
  tonightsSchedule: string;
  caregiverAndDemo: string;
  repeatSlower: string;
  askFollowUp: string;
  verdictGreen: string;
  verdictAmber: string;
  verdictRed: string;
  verdictLab: string;
  reminderAskTemplate: string;
  confirmReminderBtn: string;
  declineReminderBtn: string;
  reminderSavedFeedback: string;
  noTonightMeds: string;
  tonightMedsPrefix: string;
  unsafeRefusal: string;
  deleteAllData: string;
  dataDeletedConfirm: string;
  pharmacistDirective: string;
  speakQuestionPlaceholder: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, LanguageStrings> = {
  'en-IN': {
    nativeName: 'English',
    youAskedLabel: 'You asked',
    familyAlertBtn: 'Tell my family',
    familyAlertOpened: 'I have opened WhatsApp with a message for {name}. Please tap send.',
    familyAlertNoContact: 'No family contact saved yet. Ask your family to add one in settings.',
    wrongSlotTemplate: 'Stop. {found} is your {foundSlot} medicine, not your {asked} medicine. Do not take it now.',
    wrongSlotExpected: 'Your {asked} medicine is {expected}.',
    slotNames: { morning: 'morning', afternoon: 'afternoon', night: 'night' },
    notNowLabel: 'Not Now — Wrong Time',
    englishName: 'English',
    appName: 'DrishtiVani',
    tagline: 'Voice Health Companion',
    cameraActive: 'Camera Active',
    cameraDenied: 'Camera Permission Needed',
    cameraUnavailable: 'Camera Unavailable — Use Demo Mode',
    externalAiNotice:
      'Voice and camera snapshots are sent to AI only when you tap Speak. Raw photos and audio are never saved.',
    demoModeBanner: 'SYNTHETIC DEMO MODE — Sample Document (Not Live Camera)',
    quotaFallbackBanner:
      'Live AI quota reached or keys missing. Live scan paused safely — explore Synthetic Demo Mode below or use Device Voice.',
    offlineBanner: 'You are offline. Saved schedule & Device Voice remain available.',
    holdSteadySpeak: 'Hold steady for five seconds. Ask your question now.',
    tiltGlareCoach: 'Tilt slightly to reduce foil glare.',
    moveCloserCoach: 'Hold slightly closer for sharper text.',
    clarifySpeechPrompt:
      'I could not hear your question clearly. Please tap Speak again and ask, for example: Is this my evening tablet?',
    tapAndSpeak: 'Tap & Speak',
    listeningHold: 'Hold Steady & Speak',
    stopAndAsk: 'Done Speaking',
    processingText: 'Checking carefully...',
    tonightsSchedule: "Tonight's Schedule",
    caregiverAndDemo: 'Caregiver & Demo',
    repeatSlower: 'Repeat Slower',
    askFollowUp: 'Ask Follow-up',
    verdictGreen: 'Matches Saved Record',
    verdictAmber: 'Needs Pharmacist Confirmation',
    verdictRed: 'Unable to Verify',
    verdictLab: 'Lab Report Values',
    reminderAskTemplate:
      'Your prescription says {timing}. Shall I remind you every day at {time}?',
    confirmReminderBtn: 'Yes, Set Reminder',
    declineReminderBtn: 'No, Not Now',
    reminderSavedFeedback: 'Reminder saved for {medicine} at {time}.',
    noTonightMeds: 'You have no confirmed evening tablets saved yet.',
    tonightMedsPrefix: 'Tonight you have:',
    unsafeRefusal:
      'I cannot diagnose, identify loose pills by look, change doses, or approve brand swaps. Please check with your doctor or registered pharmacist.',
    deleteAllData: 'Delete All Local Data',
    dataDeletedConfirm: 'All saved prescriptions, reminders, and settings have been erased.',
    pharmacistDirective: 'Please confirm this strip with a registered pharmacist before taking.',
    speakQuestionPlaceholder: 'Or type a quick question if mic is unavailable...',
  },
  'kn-IN': {
    nativeName: 'ಕನ್ನಡ',
    youAskedLabel: 'ನೀವು ಕೇಳಿದ್ದು',
    familyAlertBtn: 'ಮನೆಯವರಿಗೆ ತಿಳಿಸಿ',
    familyAlertOpened: '{name} ಅವರಿಗೆ ಸಂದೇಶದೊಂದಿಗೆ ವಾಟ್ಸ್‌ಆಪ್ ತೆರೆದಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ಕಳುಹಿಸು ಒತ್ತಿ.',
    familyAlertNoContact: 'ಇನ್ನೂ ಕುಟುಂಬದ ಸಂಪರ್ಕ ಉಳಿಸಿಲ್ಲ. ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಸೇರಿಸಲು ಮನೆಯವರನ್ನು ಕೇಳಿ.',
    wrongSlotTemplate: 'ನಿಲ್ಲಿ. {found} ನಿಮ್ಮ {foundSlot} ಮಾತ್ರೆ, {asked} ಮಾತ್ರೆ ಅಲ್ಲ. ಈಗ ತೆಗೆದುಕೊಳ್ಳಬೇಡಿ.',
    wrongSlotExpected: 'ನಿಮ್ಮ {asked} ಮಾತ್ರೆ {expected}.',
    slotNames: { morning: 'ಬೆಳಿಗ್ಗೆಯ', afternoon: 'ಮಧ್ಯಾಹ್ನದ', night: 'ರಾತ್ರಿಯ' },
    notNowLabel: 'ಈಗ ಅಲ್ಲ — ತಪ್ಪು ಸಮಯ',
    englishName: 'Kannada',
    appName: 'ದೃಷ್ಟಿವಾಣಿ',
    tagline: 'ಧ್ವನಿ ಆರೋಗ್ಯ ಸಹಾಯಕ',
    cameraActive: 'ಕ್ಯಾಮೆರಾ ಸಕ್ರಿಯವಾಗಿದೆ',
    cameraDenied: 'ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ಅಗತ್ಯವಿದೆ',
    cameraUnavailable: 'ಕ್ಯಾಮೆರಾ ಲಭ್ಯವಿಲ್ಲ — ಡೆಮೊ ಬಳಸಿ',
    externalAiNotice:
      'ನೀವು ಮಾತನಾಡಿ ಬಟನ್ ಒತ್ತಿದಾಗ ಮಾತ್ರ ಧ್ವನಿ ಮತ್ತು ಚಿತ್ರವನ್ನು ಎಐಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಯಾವುದೇ ಫೋಟೋ ಅಥವಾ ಆಡಿಯೋ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ.',
    demoModeBanner: 'ಡೆಮೊ ಮೋಡ್ — ಮಾದರಿ ದಾಖಲೆ (ನೇರ ಕ್ಯಾಮೆರಾ ಅಲ್ಲ)',
    quotaFallbackBanner:
      'ಲೈವ್ ಎಐ ಸೇವೆ ಲಭ್ಯವಿಲ್ಲ. ಸುರಕ್ಷಿತವಾಗಿ ನಿಲ್ಲಿಸಲಾಗಿದೆ — ಕೆಳಗಿನ ಡೆಮೊ ಮಾದರಿಗಳನ್ನು ನೋಡಿ.',
    offlineBanner: 'ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ಉಳಿಸಿದ ವೇಳಾಪಟ್ಟಿ ಮತ್ತು ಸಾಧನದ ಧ್ವನಿ ಲಭ್ಯವಿದೆ.',
    holdSteadySpeak: 'ಐದು ಸೆಕೆಂಡುಗಳ ಕಾಲ ಸ್ಥಿರವಾಗಿ ಹಿಡಿಯಿರಿ. ಈಗ ಕೇಳಿ.',
    tiltGlareCoach: 'ಹೊಳಪನ್ನು ಕಡಿಮೆ ಮಾಡಲು ಸ್ವಲ್ಪ ಓರೆಯಾಗಿ ಹಿಡಿಯಿರಿ.',
    moveCloserCoach: 'ಅಕ್ಷರ ಸ್ಪಷ್ಟವಾಗಲು ಸ್ವಲ್ಪ ಹತ್ತಿರ ಹಿಡಿಯಿರಿ.',
    clarifySpeechPrompt:
      'ನಿಮ್ಮ ಮಾತು ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಒತ್ತಿ ಕೇಳಿ.',
    tapAndSpeak: 'ಒತ್ತಿ ಮಾತನಾಡಿ',
    listeningHold: 'ಸ್ಥಿರವಾಗಿ ಹಿಡಿದು ಮಾತನಾಡಿ',
    stopAndAsk: 'ಮಾತು ಮುಗಿಯಿತು',
    processingText: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
    tonightsSchedule: 'ಇಂದಿನ ರಾತ್ರಿ ಮಾತ್ರೆಗಳು',
    caregiverAndDemo: 'ಆರೈಕೆದಾರರು ಮತ್ತು ಡೆಮೊ',
    repeatSlower: 'ನಿಧಾನವಾಗಿ ಮತ್ತೆ ಹೇಳಿ',
    askFollowUp: 'ಮುಂದಿನ ಪ್ರಶ್ನೆ ಕೇಳಿ',
    verdictGreen: 'ಉಳಿಸಿದ ದಾಖಲೆಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ',
    verdictAmber: 'ಔಷಧಿಕಾರರ ದೃಢೀಕರಣ ಅಗತ್ಯವಿದೆ',
    verdictRed: 'ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ',
    verdictLab: 'ಲ್ಯಾಬ್ ವರದಿ ವಿವರ',
    reminderAskTemplate:
      'ನಿಮ್ಮ ಚೀಟಿಯಲ್ಲಿ "{timing}" ಎಂದು ಬರೆದಿದೆ. ಪ್ರತಿದಿನ {time} ಕ್ಕೆ ನೆನಪಿಸಲೇ?',
    confirmReminderBtn: 'ಹೌದು, ನೆನಪು ಹೊಂದಿಸಿ',
    declineReminderBtn: 'ಬೇಡ, ಈಗಲ್ಲ',
    reminderSavedFeedback: '{medicine} ಗಾಗಿ {time} ಕ್ಕೆ ನೆನಪು ಉಳಿಸಲಾಗಿದೆ.',
    noTonightMeds: 'ಇಂದು ರಾತ್ರಿಗೆ ಯಾವುದೇ ದೃಢೀಕೃತ ಮಾತ್ರೆಗಳು ಉಳಿಸಲಾಗಿಲ್ಲ.',
    tonightMedsPrefix: 'ಇಂದು ರಾತ್ರಿ ನೀವು ತೆಗೆದುಕೊಳ್ಳಬೇಕಾದ ಮಾತ್ರೆಗಳು:',
    unsafeRefusal:
      'ನಾನು ರೋಗನಿರ್ಣಯ ಮಾಡಲು, ಸಡಿಲ ಮಾತ್ರೆಗಳನ್ನು ಗುರುತಿಸಲು ಅಥವಾ ಬ್ರಾಂಡ್ ಬದಲಾವಣೆಗೆ ಅನುಮತಿ ನೀಡಲು ಸಾಧ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ವೈದ್ಯರು ಅಥವಾ ಔಷಧಿಕಾರರನ್ನು ಕೇಳಿ.',
    deleteAllData: 'ಎಲ್ಲಾ ಸ್ಥಳೀಯ ಡೇಟಾ ಅಳಿಸಿ',
    dataDeletedConfirm: 'ಎಲ್ಲಾ ಉಳಿಸಿದ ದಾಖಲೆಗಳು ಮತ್ತು ನೆನಪುಗಳನ್ನು ಅಳಿಸಲಾಗಿದೆ.',
    pharmacistDirective: 'ತೆಗೆದುಕೊಳ್ಳುವ ಮೊದಲು ದಯವಿಟ್ಟು ನೋಂದಾಯಿತ ಔಷಧಿಕಾರರಿಂದ ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.',
    speakQuestionPlaceholder: 'ಮೈಕ್ ಲಭ್ಯವಿಲ್ಲದಿದ್ದರೆ ಇಲ್ಲಿ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ...',
  },
  'ta-IN': {
    nativeName: 'தமிழ்',
    youAskedLabel: 'நீங்கள் கேட்டது',
    familyAlertBtn: 'குடும்பத்திடம் சொல்லுங்கள்',
    familyAlertOpened: '{name} அவர்களுக்கு செய்தியுடன் வாட்ஸ்அப் திறந்துள்ளேன். அனுப்பு என்பதை அழுத்துங்கள்.',
    familyAlertNoContact: 'குடும்பத் தொடர்பு இன்னும் சேமிக்கப்படவில்லை. அமைப்புகளில் சேர்க்க குடும்பத்தினரிடம் கேளுங்கள்.',
    wrongSlotTemplate: 'நிறுத்துங்கள். {found} உங்கள் {foundSlot} மாத்திரை, {asked} மாத்திரை அல்ல. இப்போது எடுக்காதீர்கள்.',
    wrongSlotExpected: 'உங்கள் {asked} மாத்திரை {expected}.',
    slotNames: { morning: 'காலை', afternoon: 'மதிய', night: 'இரவு' },
    notNowLabel: 'இப்போது அல்ல — தவறான நேரம்',
    englishName: 'Tamil',
    appName: 'திருஷ்டிவாணி',
    tagline: 'குரல் சுகாதார துணை',
    cameraActive: 'கேமரா இயக்கத்தில் உள்ளது',
    cameraDenied: 'கேமரா அனுமதி தேவை',
    cameraUnavailable: 'கேமரா இல்லை — டெமோ பயன்படுத்தவும்',
    externalAiNotice:
      'நீங்கள் பேசும்போது மட்டுமே குரலும் படமும் ஏஐ-க்கு அனுப்பப்படும். படங்களோ குரலோ சேமிக்கப்படாது.',
    demoModeBanner: 'டெமோ பயன்முறை — மாதிரி ஆவணம் (நேரடி கேமரா அல்ல)',
    quotaFallbackBanner:
      'நேரடி ஏஐ சேவை தற்போது இல்லை. பாதுகாப்பாக நிறுத்தப்பட்டது — டெமோ மாதிரிகளைப் பார்க்கவும்.',
    offlineBanner: 'இணையம் இல்லை. சேமித்த அட்டவணை மற்றும் சாதனக் குரல் உள்ளது.',
    holdSteadySpeak: 'ஐந்து வினாடிகள் அசையாமல் பிடிக்கவும். இப்போது கேளுங்கள்.',
    tiltGlareCoach: 'வெளிச்சம் குறைய சிறிது சாய்த்துப் பிடிக்கவும்.',
    moveCloserCoach: 'எழுத்துத் தெளிவாகத் தெரிய சற்று அருகில் பிடிக்கவும்.',
    clarifySpeechPrompt:
      'உங்கள் கேள்வி தெளிவாகக் கேட்கவில்லை. தயவுசெய்து மீண்டும் அழுத்தி கேளுங்கள்.',
    tapAndSpeak: 'அழுத்தி பேசுங்கள்',
    listeningHold: 'அசையாமல் பிடித்து பேசுங்கள்',
    stopAndAsk: 'பேசி முடித்தேன்',
    processingText: 'கவனமாக சரிபார்க்கிறது...',
    tonightsSchedule: 'இன்றிரவு மாத்திரைகள்',
    caregiverAndDemo: 'பராமரிப்பாளர் & டெமோ',
    repeatSlower: 'மெதுவாக மீண்டும் சொல்',
    askFollowUp: 'அடுத்த கேள்வி கேள்',
    verdictGreen: 'சேமித்த பதிவோடு பொருந்துகிறது',
    verdictAmber: 'மருந்தாளர் உறுதிப்படுத்தல் தேவை',
    verdictRed: 'சரிபார்க்க முடியவில்லை',
    verdictLab: 'ஆய்வக அறிக்கை விவரம்',
    reminderAskTemplate:
      'உங்கள் மருந்துச்சீட்டில் "{timing}" என உள்ளது. தினமும் {time} மணிக்கு நினைவூட்டட்டுமா?',
    confirmReminderBtn: 'ஆம், நினைவூட்டல் அமை',
    declineReminderBtn: 'வேண்டாம்',
    reminderSavedFeedback: '{medicine} க்கான நினைவூட்டல் {time} மணிக்கு சேமிக்கப்பட்டது.',
    noTonightMeds: 'இன்றிரவுக்கான மாத்திரைகள் எதுவும் சேமிக்கப்படவில்லை.',
    tonightMedsPrefix: 'இன்றிரவு நீங்கள் எடுக்க வேண்டியவை:',
    unsafeRefusal:
      'என்னால் நோய் கண்டறியவோ, தனி மாத்திரைகளை அடையாளம் காணவோ, மருந்தை மாற்றவோ முடியாது. மருத்துவர் அல்லது மருந்தாளரிடம் கேளுங்கள்.',
    deleteAllData: 'அனைத்து தரவையும் அழி',
    dataDeletedConfirm: 'அனைத்து சேமித்த தகவல்களும் அழிக்கப்பட்டன.',
    pharmacistDirective: 'எடுத்துக்கொள்வதற்கு முன் பதிவு பெற்ற மருந்தாளரிடம் உறுதிப்படுத்தவும்.',
    speakQuestionPlaceholder: 'மைக் இல்லையென்றால் இங்கே தட்டச்சு செய்யவும்...',
  },
  'hi-IN': {
    nativeName: 'हिन्दी',
    youAskedLabel: 'आपने पूछा',
    familyAlertBtn: 'परिवार को बताएँ',
    familyAlertOpened: 'मैंने {name} के लिए संदेश के साथ व्हाट्सऐप खोल दिया है। कृपया भेजें दबाएँ।',
    familyAlertNoContact: 'अभी कोई पारिवारिक संपर्क सहेजा नहीं गया है। परिवार से सेटिंग्स में जोड़ने को कहें।',
    wrongSlotTemplate: 'रुकिए। {found} आपकी {foundSlot} की दवा है, {asked} की नहीं। इसे अभी न लें।',
    wrongSlotExpected: 'आपकी {asked} की दवा {expected} है।',
    slotNames: { morning: 'सुबह', afternoon: 'दोपहर', night: 'रात' },
    notNowLabel: 'अभी नहीं — गलत समय',
    englishName: 'Hindi',
    appName: 'दृष्टिवाणी',
    tagline: 'आवाज़ स्वास्थ्य साथी',
    cameraActive: 'कैमरा चालू है',
    cameraDenied: 'कैमरे की अनुमति ज़रूरी है',
    cameraUnavailable: 'कैमरा उपलब्ध नहीं — डेमो मोड उपयोग करें',
    externalAiNotice:
      'जब आप बोलने का बटन दबाते हैं, तभी आवाज़ और फ़ोटो AI को भेजे जाते हैं। कोई भी कच्ची फ़ोटो या ऑडियो सेव नहीं होता।',
    demoModeBanner: 'सिंथेटिक डेमो मोड — नमूना दस्तावेज़ (लाइव कैमरा नहीं)',
    quotaFallbackBanner:
      'लाइव AI सीमा पूरी हो गई है या कुंजी नहीं है। सुरक्षित रूप से रोका गया — नीचे डेमो उदाहरण देखें।',
    offlineBanner: 'इंटरनेट बंद है। सेव की गई सूची और फ़ोन की आवाज़ उपलब्ध है।',
    holdSteadySpeak: 'पाँच सेकंड तक स्थिर पकड़ें। अब अपना सवाल पूछें।',
    tiltGlareCoach: 'चमक कम करने के लिए थोड़ा तिरछा करें।',
    moveCloserCoach: 'साफ़ पढ़ने के लिए थोड़ा पास लाएँ।',
    clarifySpeechPrompt:
      'आपकी आवाज़ साफ़ सुनाई नहीं दी। कृपया फिर से बटन दबाकर पूछें।',
    tapAndSpeak: 'दबाएँ और बोलें',
    listeningHold: 'स्थिर पकड़ें और बोलें',
    stopAndAsk: 'बोलना पूरा हुआ',
    processingText: 'सावधानी से जाँच हो रही है...',
    tonightsSchedule: 'आज रात की दवाइयाँ',
    caregiverAndDemo: 'देखभाल और डेमो',
    repeatSlower: 'धीरे फिर से बोलें',
    askFollowUp: 'अगला सवाल पूछें',
    verdictGreen: 'सेव रिकॉर्ड से मेल खाता है',
    verdictAmber: 'फार्मासिस्ट से पुष्टि ज़रूरी है',
    verdictRed: 'सत्यापन नहीं हो सका',
    verdictLab: 'लैब रिपोर्ट विवरण',
    reminderAskTemplate:
      'आपके पर्चे में "{timing}" लिखा है। क्या मैं रोज़ {time} बजे याद दिलाऊँ?',
    confirmReminderBtn: 'हाँ, रिमाइंडर लगाएँ',
    declineReminderBtn: 'नहीं, अभी नहीं',
    reminderSavedFeedback: '{medicine} के लिए {time} बजे का रिमाइंडर सेव हो गया।',
    noTonightMeds: 'आज रात के लिए कोई पक्की दवाई सेव नहीं है।',
    tonightMedsPrefix: 'आज रात आपको ये दवाइयाँ लेनी हैं:',
    unsafeRefusal:
      'मैं बीमारी की जांच नहीं कर सकता, खुली गोली की पहचान नहीं कर सकता, या दवा बदलने की सलाह नहीं दे सकता। कृपया डॉक्टर या फार्मासिस्ट से पूछें।',
    deleteAllData: 'सभी स्थानीय डेटा मिटाएँ',
    dataDeletedConfirm: 'सभी सेव की गई दवाइयाँ और रिमाइंडर मिटा दिए गए हैं।',
    pharmacistDirective: 'लेने से पहले कृपया पंजीकृत फार्मासिस्ट से पुष्टि ज़रूर करें।',
    speakQuestionPlaceholder: 'माइक न होने पर यहाँ सवाल लिखें...',
  },
};

export const LANGUAGE_OPTIONS: SupportedLanguage[] = ['kn-IN', 'ta-IN', 'hi-IN', 'en-IN'];
