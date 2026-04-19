import { Question } from './types';

export const QUESTIONS: Question[] = [
  {
    id: 'values_scale',
    text: {
      en: 'Where do you stand on the Traditional vs Modern scale?',
      hi: 'आप पारंपरिक बनाम आधुनिक पैमाने पर कहां खड़े हैं?'
    },
    type: 'scale'
  },
  {
    id: 'relationship_goals',
    text: {
      en: 'What are you looking for on Ishqify?',
      hi: 'आप इश्कीफाई पर क्या तलाश रहे हैं?'
    },
    type: 'choice',
    options: [
      { en: 'Long-term relationship', hi: 'दीर्घकालिक संबंध', value: 'long_term' },
      { en: 'Casual dating', hi: 'कैजुअल डेटिंग', value: 'casual' },
      { en: 'Friendship first', hi: 'पहले दोस्ती', value: 'friendship' },
      { en: 'Marriage eventually', hi: 'अंततः विवाह', value: 'marriage' }
    ]
  },
  {
    id: 'living_preference',
    text: {
      en: 'What is your preferred living arrangement?',
      hi: 'आपकी पसंदीदा रहने की व्यवस्था क्या है?'
    },
    type: 'choice',
    options: [
      { en: 'Independent / Nuclear', hi: 'स्वतंत्र / छोटा परिवार', value: 'nuclear' },
      { en: 'With family / Joint', hi: 'परिवार के साथ / संयुक्त', value: 'joint' },
      { en: 'Flexible', hi: 'लचीला', value: 'flexible' }
    ]
  },
  {
    id: 'career_goals',
    text: {
      en: 'What are your long-term career dreams?',
      hi: 'आपके दीर्घकालिक करियर के सपने क्या हैं?'
    },
    type: 'text'
  },
  {
    id: 'lifestyle_habits',
    text: {
      en: 'Describe your daily lifestyle and habits.',
      hi: 'अपनी दैनिक जीवनशैली और आदतों का वर्णन करें।'
    },
    type: 'text'
  },
  {
    id: 'family_importance',
    text: {
      en: 'How important is family involvement in your relationship decisions?',
      hi: 'आपके रिश्तों के फैसलों में परिवार की भागीदारी कितनी महत्वपूर्ण है?'
    },
    type: 'scale'
  }
];

export const TRANSLATIONS = {
  en: {
    appName: 'Ishqify',
    tagline: "India's First AI powered dating App",
    taglineSub: 'Smart matching for modern hearts',
    getStarted: 'Start Dating',
    next: 'Next',
    back: 'Back',
    submit: 'Find Matches',
    onboardingTitle: 'Welcome to Ishqify',
    onboardingSub: 'Let AI find the heart that beats in sync with your values.',
    traditional: 'Traditional',
    modern: 'Modern',
    matching: 'Finding your matches...',
    compatibility: 'Compatibility Score',
    redFlags: 'Safety Alert',
    noRedFlags: 'Safe conversation. No red flags detected.',
    hindi: 'हिंदी',
    english: 'English',
    profile: 'Profile',
    matches: 'Discover',
    chat: 'Messages',
    sentiment: 'AI Personality Insights',
    dreams: 'Interests & Goals',
    lifestyle: 'Lifestyle',
    family: 'Relationship Values',
    pros: 'Strengths',
    cons: 'Challenges',
    name: 'Name',
    age: 'Age',
    gender: 'Gender',
    bio: 'About Me',
    male: 'Male',
    female: 'Female',
    other: 'Other',
    logout: 'Logout',
    sendInterest: 'Like Profile',
    online: 'Online',
    typeMessage: 'Say something...',
    matchScore: 'Match Score',
    compatible: 'Compatible',
    aiSafetyGuard: 'AI Safety Monitor',
    analyzing: 'Getting to know you...',
    notSpecified: 'Not specified',
    phoneLogin: 'Login with Phone Number',
    phoneNumber: 'Phone Number (e.g. +91...)',
    sendOtp: 'Send OTP',
    verifyOtp: 'Verify OTP',
    enterOtp: 'Enter 6-digit verification code',
    invalidPhone: 'Please enter a valid phone number',
    invalidOtp: 'Invalid OTP. Please try again.',
    otpSent: 'OTP shared with your phone'
  },
  hi: {
    appName: 'इश्कीफाई (Ishqify)',
    tagline: 'भारत का पहला AI संचालित डेटिंग ऐप',
    taglineSub: 'आधुनिक दिलों के लिए स्मार्ट मैचिंग',
    getStarted: 'डेटिंग शुरू करें',
    next: 'अगला',
    back: 'पीछे',
    submit: 'मैच खोजें',
    onboardingTitle: 'इश्कीफाई में आपका स्वागत है',
    onboardingSub: 'AI को वह दिल खोजने दें जो आपके मूल्यों के साथ तालमेल बिठाता है।',
    traditional: 'पारंपरिक',
    modern: 'आधुनिक',
    matching: 'आपके मैच खोज रहे हैं...',
    compatibility: 'संगतता स्कोर',
    redFlags: 'सुरक्षा अलर्ट',
    noRedFlags: 'सुरक्षित बातचीत। कोई रेड फ्लैग नहीं मिला।',
    hindi: 'हिंदी',
    english: 'English',
    profile: 'प्रोफ़ाइल',
    matches: 'खोजें',
    chat: 'संदेश',
    sentiment: 'AI व्यक्तित्व अंतर्दृष्टि',
    dreams: 'रुचि और लक्ष्य',
    lifestyle: 'जीवनशैली',
    family: 'रिश्ता मूल्य',
    pros: 'खूबियां',
    cons: 'चुनौतियां',
    name: 'नाम',
    age: 'उम्र',
    gender: 'लिंग',
    bio: 'मेरे बारे में',
    male: 'पुरुष',
    female: 'महिला',
    other: 'अन्य',
    logout: 'लॉगआउट',
    sendInterest: 'प्रोफ़ाइल पसंद करें',
    online: 'ऑनलाइन',
    typeMessage: 'कुछ कहें...',
    matchScore: 'मैच स्कोर',
    compatible: 'संगत',
    aiSafetyGuard: 'AI सुरक्षा मॉनिटर',
    analyzing: 'आपको जान रहे हैं...',
    notSpecified: 'निर्दिष्ट नहीं है',
    phoneLogin: 'फोन नंबर से लॉगिन करें',
    phoneNumber: 'फोन नंबर (उदाहरण +91...)',
    sendOtp: 'ओटीपी भेजें',
    verifyOtp: 'ओटीपी सत्यापित करें',
    enterOtp: '6 अंकों का सत्यापन कोड दर्ज करें',
    invalidPhone: 'कृपया एक मान्य फोन नंबर दर्ज करें',
    invalidOtp: 'अमान्य ओटीपी। कृपया पुनः प्रयास करें।',
    otpSent: 'आपके फोन पर ओटीपी भेजा गया'
  }
};
