/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Heart, 
  User, 
  MessageCircle, 
  Settings, 
  Languages, 
  ChevronRight, 
  ChevronLeft, 
  Sparkles,
  CheckCircle2,
  Info,
  LogOut,
  MapPin,
  Loader2,
  Camera,
  Plus,
  Trash2,
  Image as ImageIcon,
  Filter,
  X,
  Check,
  Send,
  ShieldCheck,
  ShieldAlert,
  FileText,
  RotateCcw,
  Ban,
  Zap,
  Coins,
  CreditCard,
  ThumbsUp,
  ThumbsDown,
  Phone
} from 'lucide-react';
import { Language, UserProfile, CompatibilityResult, RedFlagResult } from './types';
import { QUESTIONS, TRANSLATIONS } from './constants';
import { analyzeSentiment, calculateCompatibility, detectRedFlags } from './services/geminiService';
import { auth, db, storage } from './firebase';
import { 
  signInWithPopup, 
  GoogleAuthProvider, 
  onAuthStateChanged, 
  signOut,
  User as FirebaseUser,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  collection, 
  query, 
  where, 
  getDocs,
  onSnapshot,
  orderBy,
  addDoc,
  updateDoc,
  serverTimestamp,
  limit
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

// Mock data for demonstration
const MOCK_MATCHES: UserProfile[] = [
  {
    id: '2',
    name: 'Priya Sharma',
    age: 26,
    gender: 'female',
    location: 'Delhi',
    bio: 'Art curator & yoga enthusiast. Looking for a smart connection that values both tradition and modern ambition.',
    valuesScale: 8,
    answers: {},
    dreams: 'To open a global art gallery and find a partner who loves deep conversations.',
    lifestyle: 'Vegetarian, early riser, enjoys reading and yoga.',
    familyValues: 'Family is my anchor, and I value deep, meaningful connections.',
    photoUrl: 'https://picsum.photos/seed/priya/400/600',
    verificationStatus: 'verified'
  },
  {
    id: '3',
    name: 'Rahul Verma',
    age: 29,
    gender: 'male',
    location: 'Mumbai',
    bio: 'Tech lead by day, trekker by weekend. Seeking a partner to share life\'s adventures and quiet moments.',
    valuesScale: 6,
    answers: {},
    dreams: 'To build impactful tech and travel the world with someone special.',
    lifestyle: 'Active, social, enjoys weekend trips.',
    familyValues: 'Balanced approach to family and independence.',
    photoUrl: 'https://picsum.photos/seed/rahul/400/600',
    verificationStatus: 'verified'
  }
];

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<'landing' | 'phone-login' | 'otp-verify' | 'onboarding' | 'main'>('landing');
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile>({
    id: '',
    name: '',
    age: 24,
    gender: 'male',
    location: '',
    bio: '',
    valuesScale: 5,
    answers: {},
    dreams: '',
    lifestyle: '',
    familyValues: '',
    blockedUsers: [],
    verificationStatus: 'none',
    isOnline: true,
  });
  const [matches, setMatches] = useState<(UserProfile & { compatibility?: CompatibilityResult })[]>([]);
  const [isMatching, setIsMatching] = useState(false);
  const [activeTab, setActiveTab] = useState<'matches' | 'profile' | 'chat'>('matches');
  const [sentimentAnalysis, setSentimentAnalysis] = useState<string>('');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [filters, setFilters] = useState({
    minAge: 18,
    maxAge: 50,
    gender: 'all',
    minValues: 1,
    maxValues: 10
  });
  const [showFilters, setShowFilters] = useState(false);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatRedFlags, setChatRedFlags] = useState<Record<string, RedFlagResult>>({});
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState('');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [userPresenceMap, setUserPresenceMap] = useState<Record<string, { isOnline: boolean, lastActive?: any }>>({});
  const [swipeIndex, setSwipeIndex] = useState(0);
  const [swipeHistory, setSwipeHistory] = useState<number[]>([]);
  const [showCompatibilityDetail, setShowCompatibilityDetail] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!user || step !== 'main') return;

    const userRef = doc(db, 'users', user.uid);
    
    // Set online status
    const setStatus = (online: boolean) => {
      updateDoc(userRef, {
        isOnline: online,
        lastActive: serverTimestamp()
      }).catch(err => console.error("Presence error:", err));
    };

    setStatus(true);

    // Heartbeat to keep status alive
    const heartbeat = setInterval(() => {
      setStatus(true);
    }, 30000); // Every 30 seconds

    const handleVisibilityChange = () => {
      setStatus(document.visibilityState === 'visible');
    };

    const handleBeforeUnload = () => {
      setStatus(false);
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    
    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      setStatus(false);
    };
  }, [user]);

  // Real-time presence listener for matches
  useEffect(() => {
    if (!user || matches.length === 0) return;

    const userIds = matches.map(m => m.id).filter(id => id !== user.uid);
    if (userIds.length === 0) return;

    // Firebase queries have limits, but for this app it should be fine
    const q = query(collection(db, 'users'), where('uid', 'in', userIds.slice(0, 10)));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const presence: Record<string, any> = {};
      snapshot.forEach(doc => {
        const data = doc.data();
        // A user is considered online if isOnline is true AND lastActive is within 2 minutes
        const lastActive = data.lastActive?.toDate?.() || new Date(0);
        const now = new Date();
        const isRecentlyActive = (now.getTime() - lastActive.getTime()) < 120000;
        
        presence[doc.id] = {
          isOnline: data.isOnline && isRecentlyActive,
          lastActive: data.lastActive
        };
      });
      setUserPresenceMap(prev => ({ ...prev, ...presence }));
    });

    return () => unsubscribe();
  }, [user, matches]);

  // Typing indicator broadcast
  useEffect(() => {
    if (!user || !activeChatId) return;

    const chatRef = doc(db, 'chats', activeChatId);
    
    // Create the chat document if it doesn't exist (initialization)
    setDoc(chatRef, { exists: true }, { merge: true });

    let typingTimeout: NodeJS.Timeout;

    if (newMessage.trim()) {
      // Set typing to true immediately if it's the first character or after a long pause
      updateDoc(chatRef, {
        [`typing.${user.uid}`]: true
      }).catch(() => {});

      // Clear previous timeout and set a new one to turn off typing after 3 seconds of inactivity
      typingTimeout = setTimeout(() => {
        updateDoc(chatRef, {
          [`typing.${user.uid}`]: false
        }).catch(() => {});
      }, 3000);
    } else {
      // If message is cleared, set typing to false immediately
      updateDoc(chatRef, {
        [`typing.${user.uid}`]: false
      }).catch(() => {});
    }

    return () => {
      if (typingTimeout) clearTimeout(typingTimeout);
    };
  }, [newMessage, activeChatId, user]);

  // Typing indicator listener
  useEffect(() => {
    if (!user || !activeChatId) {
      setIsOtherTyping(false);
      return;
    }

    const chatRef = doc(db, 'chats', activeChatId);
    const unsubscribe = onSnapshot(chatRef, (doc) => {
      if (doc.exists()) {
        const typing = doc.data().typing || {};
        const otherUserId = activeChatId.split('_').find(id => id !== user.uid);
        if (otherUserId) {
          setIsOtherTyping(!!typing[otherUserId]);
        }
      }
    });

    return () => unsubscribe();
  }, [activeChatId, user]);

  useEffect(() => {
    if (!activeChatId) return;

    const messagesRef = collection(db, 'chats', activeChatId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'asc'), limit(50));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setChatMessages(msgs);
    });

    return () => unsubscribe();
  }, [activeChatId]);

  useEffect(() => {
    if (chatMessages.length === 0 || !activeChatId) return;
    
    const lastMessage = chatMessages[chatMessages.length - 1];
    if (lastMessage.senderId === user?.uid) return;

    const analyze = async () => {
      const result = await detectRedFlags(lastMessage.text);
      if (result.hasRedFlags) {
        setChatRedFlags(prev => ({ ...prev, [activeChatId]: result }));
      }
    };
    analyze();
  }, [chatMessages, activeChatId]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const docRef = doc(db, 'users', firebaseUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setUserProfile(docSnap.data() as UserProfile);
          setStep('main');
          runInitialAnalysis(docSnap.data() as UserProfile);
        } else {
          setStep('onboarding');
        }
      } else {
        setStep('landing');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const handlePhoneSubmit = async () => {
    if (!phone.trim()) {
      setAuthError(t.invalidPhone);
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible'
      });
      const result = await signInWithPhoneNumber(auth, phone, verifier);
      setConfirmationResult(result);
      setStep('otp-verify');
      alert(t.otpSent);
    } catch (error: any) {
      console.error("Phone login error:", error);
      setAuthError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpVerify = async () => {
    if (!otp.trim() || !confirmationResult) return;
    setLoading(true);
    setAuthError(null);
    try {
      await confirmationResult.confirm(otp);
      // step will be updated by onAuthStateChanged
    } catch (error: any) {
      console.error("OTP verification error:", error);
      setAuthError(t.invalidOtp);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setStep('landing');
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsUploading(true);
    try {
      const storageRef = ref(storage, `profiles/${user.uid}/${Date.now()}_${file.name}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      
      const newPhotos = [...(userProfile.photos || []), url];
      setUserProfile(prev => ({
        ...prev,
        photoUrl: prev.photoUrl || url, // Set first image as primary
        photos: newPhotos
      }));
    } catch (error) {
      console.error("Upload error:", error);
    } finally {
      setIsUploading(false);
    }
  };

  const removePhoto = (url: string) => {
    setUserProfile(prev => {
      const newPhotos = prev.photos?.filter(p => p !== url) || [];
      return {
        ...prev,
        photoUrl: prev.photoUrl === url ? newPhotos[0] || '' : prev.photoUrl,
        photos: newPhotos
      };
    });
  };

  const handleIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    setIsVerifying(true);
    try {
      const storageRef = ref(storage, `verifications/${user.uid}/${Date.now()}_${file.name}`);
      await uploadBytes(storageRef, file);
      
      // In a real app, this would trigger a backend process.
      // For this demo, we'll set it to 'pending'.
      const updatedProfile = {
        ...userProfile,
        verificationStatus: 'pending' as const
      };
      setUserProfile(updatedProfile);
      await updateDoc(doc(db, 'users', user.uid), { verificationStatus: 'pending' });
    } catch (error) {
      console.error("ID Upload error:", error);
    } finally {
      setIsVerifying(false);
    }
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeChatId || !user) return;

    const [u1, u2] = activeChatId.split('_');
    const receiverId = u1 === user.uid ? u2 : u1;

    try {
      await addDoc(collection(db, 'chats', activeChatId, 'messages'), {
        senderId: user.uid,
        receiverId,
        text: newMessage,
        timestamp: serverTimestamp(),
        chatId: activeChatId
      });
      setNewMessage('');
    } catch (error) {
      console.error("Send message error:", error);
    }
  };

  const handleSwipe = async (direction: 'left' | 'right') => {
    if (!user) return;

    const targetUser = filteredMatches[swipeIndex];
    if (!targetUser) return;

    setSwipeHistory(prev => [...prev, swipeIndex]);

    try {
      // Record the swipe in Firestore
      await addDoc(collection(db, 'likes'), {
        userId: user.uid,
        targetId: targetUser.id,
        type: direction,
        timestamp: serverTimestamp()
      });

      if (direction === 'right') {
        // Check if it's a mutual match
        const likesRef = collection(db, 'likes');
        const q = query(likesRef, where('userId', '==', targetUser.id), where('targetId', '==', user.uid), where('type', '==', 'right'));
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
          // It's a match!
          const chatId = [user.uid, targetUser.id].sort().join('_');
          setActiveChatId(chatId);
          setActiveTab('chat');
        }
      }
    } catch (error) {
      console.error("Swipe error:", error);
    }

    setSwipeIndex(prev => prev + 1);
  };

  const handleUndo = () => {
    if (swipeHistory.length === 0) return;
    
    const lastIndex = swipeHistory[swipeHistory.length - 1];
    setSwipeIndex(lastIndex);
    setSwipeHistory(prev => prev.slice(0, -1));
  };

  const handleBlock = async (targetUserId: string) => {
    if (!user) return;
    const newBlocked = [...(userProfile.blockedUsers || []), targetUserId];
    setUserProfile(prev => ({ ...prev, blockedUsers: newBlocked }));
    await updateDoc(doc(db, 'users', user.uid), { blockedUsers: newBlocked });
    setActiveChatId(null);
    alert("User blocked successfully.");
  };

  const filteredMatches = matches.filter(match => {
    // Exclude blocked users
    if (userProfile.blockedUsers?.includes(match.id)) return false;
    
    const ageMatch = match.age >= filters.minAge && match.age <= filters.maxAge;
    const genderMatch = filters.gender === 'all' || match.gender === filters.gender;
    const valuesMatch = match.valuesScale >= filters.minValues && match.valuesScale <= filters.maxValues;
    return ageMatch && genderMatch && valuesMatch;
  });

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by your browser");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        updateProfile('geo', { lat: latitude, lng: longitude });
        setLocationError(null);
      },
      (error) => {
        setLocationError("Unable to retrieve your location");
        console.error("Location error:", error);
      }
    );
  };

  const handleOnboardingNext = async () => {
    if (onboardingStep < QUESTIONS.length) {
      setOnboardingStep(onboardingStep + 1);
    } else {
      await saveProfile();
      setStep('main');
      await runInitialAnalysis(userProfile);
    }
  };

  const saveProfile = async () => {
    if (!user) return;
    const profileData = {
      ...userProfile,
      id: user.uid,
      uid: user.uid,
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, 'users', user.uid), profileData);
  };

  const runInitialAnalysis = async (profile: UserProfile) => {
    setIsMatching(true);
    const sentiment = await analyzeSentiment(profile);
    setSentimentAnalysis(sentiment);

    // Fetch potential matches from Firestore (excluding self)
    const usersRef = collection(db, 'users');
    const q = query(usersRef, limit(10));
    const querySnapshot = await getDocs(q);
    
    const potentialMatches: UserProfile[] = [];
    querySnapshot.forEach((doc) => {
      if (doc.id !== user?.uid) {
        potentialMatches.push(doc.data() as UserProfile);
      }
    });

    // If no real matches, use mock data for demo
    const dataToMatch = potentialMatches.length > 0 ? potentialMatches : MOCK_MATCHES;

    const results = await Promise.all(
      dataToMatch.map(async (match) => {
        const [comp, flags] = await Promise.all([
          calculateCompatibility(profile, match),
          detectRedFlags(match.bio)
        ]);
        return { ...match, compatibility: comp, redFlags: flags };
      })
    );
    setMatches(results.sort((a, b) => (b.compatibility?.score || 0) - (a.compatibility?.score || 0)));
    setIsMatching(false);
  };

  const updateProfile = (field: keyof UserProfile, value: any) => {
    setUserProfile(prev => ({ ...prev, [field]: value }));
  };

  const updateAnswer = (questionId: string, value: any) => {
    setUserProfile(prev => ({
      ...prev,
      answers: { ...prev.answers, [questionId]: value }
    }));
  };

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-bg shadow-2xl relative overflow-hidden">
      {/* Header */}
      <header className="h-20 px-6 flex justify-between items-center glass sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-primary to-secondary rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-sm">
            I
          </div>
          <div className="flex flex-col">
            <h1 className="text-xl font-bold text-gradient tracking-tight leading-none">{t.appName}</h1>
            <span className="text-[10px] text-muted uppercase tracking-widest mt-0.5 font-medium">{t.taglineSub}</span>
          </div>
        </div>
        <button 
          onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
          className="pill flex items-center gap-1 font-medium text-muted hover:text-primary hover:border-primary transition-colors"
        >
          <Languages size={16} />
          {lang === 'en' ? 'हिंदी' : 'EN'}
        </button>
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-24">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-full space-y-4">
            <Loader2 className="animate-spin text-primary" size={48} />
            <p className="text-muted font-medium">{t.analyzing}</p>
          </div>
        ) : (
          <AnimatePresence mode="wait">
            {step === 'landing' && (
              <motion.div 
                key="landing"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="flex flex-col items-center justify-center h-full text-center py-12 px-6"
              >
                <div className="relative mb-10">
                  <motion.div 
                    animate={{ 
                      scale: [1, 1.2, 1],
                      rotate: [0, 5, -5, 0]
                    }}
                    transition={{ duration: 6, repeat: Infinity }}
                    className="w-64 h-64 bg-gradient-to-br from-primary via-secondary to-accent rounded-full absolute -top-4 -left-4 blur-3xl opacity-20"
                  />
                  <div className="w-64 h-64 bg-gradient-to-br from-primary to-secondary rounded-[2rem] shadow-2xl flex items-center justify-center overflow-hidden relative z-10 border-4 border-white/20">
                    <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
                      <motion.div
                        animate={{ 
                          y: [0, -10, 0],
                          opacity: [0.2, 0.4, 0.2],
                          scale: [1, 1.1, 1]
                        }}
                        transition={{ duration: 4, repeat: Infinity }}
                        className="absolute"
                      >
                        <Heart size={120} className="text-white fill-white" />
                      </motion.div>
                      <div className="text-white text-7xl font-bold tracking-tighter italic relative z-10">I</div>
                    </div>
                    {/* Using the logo image provided by the user */}
                    <img 
                      src="https://storage.googleapis.com/ai-studio-build-assets/ishqify-logo.png" 
                      alt="Ishqify Logo" 
                      className="w-full h-full object-cover mix-blend-overlay opacity-80"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        // Fallback if the URL is not correct
                        e.currentTarget.src = "https://picsum.photos/seed/ishqify-logo/600/600";
                      }}
                    />
                  </div>
                </div>
                <h2 className="text-5xl font-bold text-gradient mb-2 tracking-tighter">{t.appName}</h2>
                <p className="text-lg text-text font-medium mb-10 max-w-[280px] leading-tight">{t.tagline}</p>
                
                <div className="flex flex-col gap-3 w-full">
                  <button 
                    onClick={handleLogin}
                    className="w-full bg-gradient-to-r from-primary to-secondary text-white py-4 rounded-2xl font-bold text-lg shadow-lg shadow-primary/20 flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all"
                  >
                    {t.getStarted}
                    <ChevronRight size={20} />
                  </button>
                  <button 
                    onClick={() => setStep('phone-login')}
                    className="w-full bg-white text-text py-4 rounded-2xl font-bold text-lg border border-border flex items-center justify-center gap-2 hover:bg-gray-50 active:scale-95 transition-all"
                  >
                    <Phone size={20} className="text-secondary" />
                    {t.phoneLogin}
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'phone-login' && (
              <motion.div 
                key="phone-login"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-6 py-8 px-2"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold text-primary tracking-tighter">{t.phoneLogin}</h2>
                  <p className="text-muted text-sm">Enter your phone number with country code.</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.phoneNumber}</label>
                    <input 
                      type="tel" 
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full p-4 rounded-xl border border-border focus:border-secondary outline-none transition-all text-lg font-mono"
                      placeholder="+91 9876543210"
                    />
                  </div>
                  {authError && <p className="text-sm text-red-500 font-medium">{authError}</p>}
                  <button 
                    onClick={handlePhoneSubmit}
                    disabled={loading}
                    className="w-full bg-primary text-white py-4 rounded-2xl font-bold text-lg shadow-lg shadow-primary/20 flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : t.sendOtp}
                  </button>
                  <div id="recaptcha-container"></div>
                  <button 
                    onClick={() => setStep('landing')}
                    className="w-full text-muted py-2 text-sm font-medium hover:text-primary transition-colors"
                  >
                    {t.back}
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'otp-verify' && (
              <motion.div 
                key="otp-verify"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-6 py-8 px-2"
              >
                <div className="space-y-2">
                  <h2 className="text-3xl font-bold text-primary tracking-tighter">{t.verifyOtp}</h2>
                  <p className="text-muted text-sm">{t.otpSent} to {phone}</p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.enterOtp}</label>
                    <input 
                      type="text" 
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      className="w-full p-4 rounded-xl border border-border focus:border-secondary outline-none transition-all text-2xl font-mono text-center tracking-[1em]"
                      placeholder="000000"
                    />
                  </div>
                  {authError && <p className="text-sm text-red-500 font-medium">{authError}</p>}
                  <button 
                    onClick={handleOtpVerify}
                    disabled={loading}
                    className="w-full bg-primary text-white py-4 rounded-2xl font-bold text-lg shadow-lg shadow-primary/20 flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" /> : t.verifyOtp}
                  </button>
                  <button 
                    onClick={() => setStep('phone-login')}
                    className="w-full text-muted py-2 text-sm font-medium hover:text-primary transition-colors"
                  >
                    Resend or Change Number
                  </button>
                </div>
              </motion.div>
            )}

            {step === 'onboarding' && (
              <motion.div 
                key="onboarding"
                initial={{ opacity: 0, x: 50 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -50 }}
                className="space-y-6"
              >
                <div className="mb-8">
                  <h2 className="text-3xl font-bold text-primary serif-title">{t.onboardingTitle}</h2>
                  <p className="text-muted">{t.onboardingSub}</p>
                  <div className="flex gap-1 mt-4">
                    {[...Array(QUESTIONS.length + 1)].map((_, i) => (
                      <div 
                        key={i} 
                        className={`h-1 flex-1 rounded-full transition-all ${i <= onboardingStep ? 'bg-secondary' : 'bg-gray-200'}`}
                      />
                    ))}
                  </div>
                </div>

                {onboardingStep === 0 ? (
                  <div className="space-y-6">
                    <div className="text-center space-y-2 py-4">
                      <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto text-primary mb-2">
                        <Sparkles size={32} />
                      </div>
                      <h3 className="text-2xl font-bold text-primary tracking-tighter">Welcome to Ishqify</h3>
                      <p className="text-muted text-sm">Let's build your AI-powered profile for meaningful connections.</p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.name}</label>
                        <input 
                          type="text" 
                          value={userProfile.name}
                          onChange={(e) => updateProfile('name', e.target.value)}
                          className="w-full p-3 rounded-lg border border-border focus:border-secondary outline-none transition-all text-sm"
                          placeholder={t.name}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.age}</label>
                          <input 
                            type="number" 
                            value={userProfile.age}
                            onChange={(e) => updateProfile('age', parseInt(e.target.value))}
                            className="w-full p-3 rounded-lg border border-border focus:border-secondary outline-none transition-all text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.gender}</label>
                          <select 
                            value={userProfile.gender}
                            onChange={(e) => updateProfile('gender', e.target.value)}
                            className="w-full p-3 rounded-lg border border-border focus:border-secondary outline-none transition-all text-sm"
                          >
                            <option value="male">{t.male}</option>
                            <option value="female">{t.female}</option>
                            <option value="other">{t.other}</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">{t.bio}</label>
                        <textarea 
                          value={userProfile.bio}
                          onChange={(e) => updateProfile('bio', e.target.value)}
                          className="w-full p-3 rounded-lg border border-border focus:border-secondary outline-none transition-all h-24 text-sm"
                          placeholder={t.bio}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">Profile Photos</label>
                        <div className="grid grid-cols-3 gap-2">
                          {userProfile.photos?.map((photo, idx) => (
                            <div key={idx} className="relative aspect-square rounded-lg overflow-hidden group">
                              <img src={photo} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                              <button 
                                onClick={() => removePhoto(photo)}
                                className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                          {(userProfile.photos?.length || 0) < 6 && (
                            <label className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary transition-all bg-gray-50">
                              {isUploading ? (
                                <Loader2 className="animate-spin text-primary" size={20} />
                              ) : (
                                <>
                                  <Camera size={20} className="text-muted" />
                                  <span className="text-[10px] text-muted mt-1 font-bold">Add Photo</span>
                                </>
                              )}
                              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" disabled={isUploading} />
                            </label>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-muted uppercase tracking-widest mb-1">Location</label>
                        <button 
                          onClick={requestLocation}
                          className={`w-full p-3 rounded-lg border flex items-center justify-center gap-2 transition-all text-sm font-bold ${
                            userProfile.geo ? 'bg-green-50 border-green-200 text-green-700' : 'border-border hover:border-primary'
                          }`}
                        >
                          <MapPin size={18} />
                          {userProfile.geo ? 'Location Captured' : 'Share Location for Local Matches'}
                        </button>
                        {locationError && <p className="text-[10px] text-red-500 mt-1">{locationError}</p>}
                      </div>
                    </div>
                  </div>
                ) : (
                <div className="space-y-6">
                  <h3 className="text-xl font-semibold text-text serif-title">
                    {QUESTIONS[onboardingStep - 1].text[lang]}
                  </h3>
                  
                  {QUESTIONS[onboardingStep - 1].type === 'scale' && (
                    <div className="space-y-4">
                      <div className="h-1.5 bg-gray-200 rounded-full relative">
                        <input 
                          type="range" 
                          min="1" 
                          max="10" 
                          value={userProfile.answers[QUESTIONS[onboardingStep - 1].id] || 5}
                          onChange={(e) => {
                            const val = parseInt(e.target.value);
                            updateAnswer(QUESTIONS[onboardingStep - 1].id, val);
                            if (QUESTIONS[onboardingStep - 1].id === 'values_scale') {
                              updateProfile('valuesScale', val);
                            }
                          }}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />
                        <div 
                          className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-secondary rounded-full shadow-md"
                          style={{ left: `calc(${(userProfile.answers[QUESTIONS[onboardingStep - 1].id] || 5) * 10}% - 8px)` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-bold text-muted uppercase tracking-widest">
                        <span>{t.modern}</span>
                        <span className="text-primary text-sm">{userProfile.answers[QUESTIONS[onboardingStep - 1].id] || 5}</span>
                        <span>{t.traditional}</span>
                      </div>
                    </div>
                  )}

                  {QUESTIONS[onboardingStep - 1].type === 'choice' && (
                    <div className="grid gap-3">
                      {QUESTIONS[onboardingStep - 1].options?.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => updateAnswer(QUESTIONS[onboardingStep - 1].id, opt.value)}
                          className={`p-4 rounded-lg border transition-all text-left ${
                            userProfile.answers[QUESTIONS[onboardingStep - 1].id] === opt.value
                              ? 'border-primary bg-primary/5 text-primary font-bold'
                              : 'border-border hover:border-primary/50'
                          }`}
                        >
                          {opt[lang]}
                        </button>
                      ))}
                    </div>
                  )}

                  {QUESTIONS[onboardingStep - 1].type === 'text' && (
                    <textarea 
                      value={userProfile.answers[QUESTIONS[onboardingStep - 1].id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAnswer(QUESTIONS[onboardingStep - 1].id, val);
                        if (QUESTIONS[onboardingStep - 1].id === 'career_goals') updateProfile('dreams', val);
                        if (QUESTIONS[onboardingStep - 1].id === 'lifestyle_habits') updateProfile('lifestyle', val);
                      }}
                      className="w-full p-4 rounded-lg border border-border focus:border-secondary outline-none transition-all h-32"
                      placeholder="Write your thoughts..."
                    />
                  )}
                </div>
              )}

              <div className="flex gap-4 pt-4">
                {onboardingStep > 0 && (
                  <button 
                    onClick={() => setOnboardingStep(onboardingStep - 1)}
                    className="flex-1 p-4 rounded-lg border border-border font-bold text-muted hover:bg-gray-50 transition-all"
                  >
                    {t.back}
                  </button>
                )}
                <button 
                  onClick={handleOnboardingNext}
                  disabled={onboardingStep === 0 && !userProfile.name}
                  className="flex-[2] btn-primary disabled:opacity-50 disabled:scale-100"
                >
                  {onboardingStep === QUESTIONS.length ? t.submit : t.next}
                </button>
              </div>
            </motion.div>
          )}

          {step === 'main' && (
            <motion.div 
              key="main"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-6"
            >
              {activeTab === 'matches' && (
                <div className="space-y-6 relative h-[600px]">
                  <div className="flex justify-between items-center">
                    <div className="flex gap-4 items-center">
                      <h2 className="text-2xl font-bold text-primary tracking-tighter">{t.matches}</h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => setShowFilters(true)}
                        className="p-2 rounded-lg bg-gray-100 text-muted hover:text-primary transition-colors"
                      >
                        <Filter size={20} />
                      </button>
                      {isMatching && (
                        <div className="flex items-center gap-2 text-secondary font-medium animate-pulse">
                          <Sparkles size={18} />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Filter Modal */}
                  <AnimatePresence>
                    {showFilters && (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
                      >
                        <motion.div 
                          initial={{ y: 100 }}
                          animate={{ y: 0 }}
                          exit={{ y: 100 }}
                          className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl p-6 space-y-6"
                        >
                          <div className="flex justify-between items-center">
                            <h3 className="text-xl font-bold text-text">Filters</h3>
                            <button onClick={() => setShowFilters(false)} className="p-2 rounded-full bg-gray-100"><X size={20} /></button>
                          </div>
                          
                          <div className="space-y-4">
                            <div>
                              <label className="text-xs font-bold text-muted uppercase tracking-widest block mb-2">Age Range: {filters.minAge} - {filters.maxAge}</label>
                              <div className="flex gap-4">
                                <input 
                                  type="range" min="18" max="60" value={filters.minAge} 
                                  onChange={(e) => setFilters({...filters, minAge: parseInt(e.target.value)})}
                                  className="flex-1 accent-primary"
                                />
                                <input 
                                  type="range" min="18" max="60" value={filters.maxAge} 
                                  onChange={(e) => setFilters({...filters, maxAge: parseInt(e.target.value)})}
                                  className="flex-1 accent-primary"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-xs font-bold text-muted uppercase tracking-widest block mb-2">Gender</label>
                              <div className="flex gap-2">
                                {['all', 'male', 'female'].map(g => (
                                  <button 
                                    key={g}
                                    onClick={() => setFilters({...filters, gender: g})}
                                    className={`flex-1 py-2 rounded-lg border text-sm font-bold capitalize transition-all ${filters.gender === g ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-border'}`}
                                  >
                                    {g}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="text-xs font-bold text-muted uppercase tracking-widest block mb-2">Values (1-10)</label>
                              <div className="flex gap-4">
                                <input 
                                  type="range" min="1" max="10" value={filters.minValues} 
                                  onChange={(e) => setFilters({...filters, minValues: parseInt(e.target.value)})}
                                  className="flex-1 accent-secondary"
                                />
                                <input 
                                  type="range" min="1" max="10" value={filters.maxValues} 
                                  onChange={(e) => setFilters({...filters, maxValues: parseInt(e.target.value)})}
                                  className="flex-1 accent-secondary"
                                />
                              </div>
                            </div>
                          </div>
                          
                          <button 
                            onClick={() => setShowFilters(false)}
                            className="w-full btn-primary py-4 rounded-2xl"
                          >
                            Apply Filters
                          </button>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Swipe Stack */}
                  <div className="relative w-full h-[500px] flex items-center justify-center">
                    {filteredMatches.length > swipeIndex ? (
                      <AnimatePresence>
                        {filteredMatches.slice(swipeIndex, swipeIndex + 2).reverse().map((match, idx) => {
                          const isTop = idx === 1 || filteredMatches.slice(swipeIndex, swipeIndex + 2).length === 1;
                          return (
                            <motion.div
                              key={match.id}
                              style={{ zIndex: idx }}
                              drag={isTop ? "x" : false}
                              dragConstraints={{ left: 0, right: 0 }}
                              onDragEnd={(_, info) => {
                                if (info.offset.x > 100) handleSwipe('right');
                                else if (info.offset.x < -100) handleSwipe('left');
                              }}
                              initial={{ scale: 0.9, opacity: 0 }}
                              animate={{ scale: isTop ? 1 : 0.95, opacity: 1, y: isTop ? 0 : 10 }}
                              exit={{ x: 500, opacity: 0, rotate: 20 }}
                              className="absolute inset-0 card !p-0 overflow-hidden shadow-2xl cursor-grab active:cursor-grabbing"
                            >
                              <div className="relative h-full">
                                <img 
                                  src={match.photoUrl} 
                                  alt={match.name} 
                                  className="w-full h-full object-cover pointer-events-none"
                                  referrerPolicy="no-referrer"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent pointer-events-none" />
                                
                                <div className="absolute bottom-0 left-0 right-0 p-6 text-white space-y-3">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <h3 className="text-3xl font-bold tracking-tighter">{match.name}, {match.age}</h3>
                                        {match.isOnline && <div className="w-2.5 h-2.5 bg-green-500 rounded-full animate-pulse" />}
                                        {match.verificationStatus === 'verified' && (
                                          <div className="flex items-center gap-1 px-2 py-1 bg-blue-500 text-white rounded-full shadow-lg shadow-blue-500/30 border border-blue-400">
                                            <ShieldCheck size={14} className="fill-white/20" />
                                            <span className="text-[10px] font-black uppercase tracking-tighter">Verified</span>
                                          </div>
                                        )}
                                      </div>
                                      <p className="text-sm opacity-80 flex items-center gap-1"><MapPin size={14} /> {match.location}</p>
                                    </div>
                                    {match.compatibility && (
                                      <button 
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setShowCompatibilityDetail(match.id);
                                        }}
                                        className="bg-white/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/30 flex items-center gap-1.5 hover:bg-white/30 transition-all active:scale-95"
                                        title="View detailed AI compatibility report"
                                      >
                                        <Sparkles size={14} className="text-accent" />
                                        <span className="text-sm font-bold">{match.compatibility.score}%</span>
                                      </button>
                                    )}
                                  </div>

                                  <p className="text-sm line-clamp-2 opacity-90 italic">"{match.bio}"</p>
                                  
                                  {match.redFlags?.hasRedFlags && (
                                    <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/30 flex items-start gap-3">
                                      <ShieldAlert size={18} className="text-red-400 shrink-0 mt-1" />
                                      <div>
                                        <h4 className="text-xs font-bold uppercase tracking-widest text-red-400 mb-1">Safety Warning</h4>
                                        <div className="space-y-1">
                                          {match.redFlags.flags.map((flag, i) => (
                                            <p key={i} className="text-[10px] leading-tight text-white/90">
                                              • {flag[lang]} <span className="text-[8px] font-bold uppercase px-1 rounded bg-red-500/40 ml-1">{flag.severity}</span>
                                            </p>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  )}

                                  {match.compatibility?.verdict && (
                                    <div className={`p-3 rounded-xl border flex items-start gap-3 ${
                                      match.compatibility.verdict.verdict === 'Excellent' ? 'bg-green-500/20 border-green-500/30' :
                                      match.compatibility.verdict.verdict === 'Good' ? 'bg-blue-500/20 border-blue-500/30' :
                                      'bg-yellow-500/20 border-yellow-500/30'
                                    }`}>
                                      <div className="shrink-0 mt-1">
                                        {match.compatibility.verdict.verdict === 'Excellent' ? <CheckCircle2 size={18} className="text-green-400" /> : <Sparkles size={18} className="text-blue-400" />}
                                      </div>
                                      <div>
                                        <h4 className="text-xs font-bold uppercase tracking-widest mb-0.5">AI Verdict: {match.compatibility.verdict.verdict}</h4>
                                        <p className="text-[11px] leading-tight opacity-90">{match.compatibility.verdict.summary[lang]}</p>
                                      </div>
                                    </div>
                                  )}

                                  <div className="flex gap-4 pt-2">
                                    <button 
                                      onClick={() => handleSwipe('left')}
                                      className="flex-1 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white hover:bg-white/20 transition-all"
                                    >
                                      <X size={28} />
                                    </button>
                                    <button 
                                      onClick={handleUndo}
                                      className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-accent hover:bg-white/20 transition-all"
                                      title="Undo last swipe (10 credits)"
                                    >
                                      <RotateCcw size={24} />
                                    </button>
                                    <button 
                                      onClick={() => handleSwipe('right')}
                                      className="flex-1 h-14 rounded-2xl bg-gradient-to-r from-primary to-secondary flex items-center justify-center text-white shadow-lg shadow-primary/20 hover:opacity-90 transition-all"
                                    >
                                      <Heart size={28} className="fill-white" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    ) : (
                      <div className="text-center space-y-4">
                        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto text-muted">
                          <User size={40} />
                        </div>
                        <h3 className="text-xl font-bold text-text">No more matches!</h3>
                        <p className="text-muted text-sm px-10">Try adjusting your filters to see more people.</p>
                        <button 
                          onClick={() => { setSwipeIndex(0); setFilters({ minAge: 18, maxAge: 50, gender: 'all', minValues: 1, maxValues: 10 }); }}
                          className="text-primary font-bold text-sm"
                        >
                          Reset Filters
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Compatibility Detail Modal */}
                  <AnimatePresence>
                    {showCompatibilityDetail && (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
                      >
                        <motion.div 
                          initial={{ scale: 0.9, y: 20 }}
                          animate={{ scale: 1, y: 0 }}
                          exit={{ scale: 0.9, y: 20 }}
                          className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
                        >
                          <div className="p-6 border-b border-border flex justify-between items-center bg-gradient-to-r from-primary/5 to-secondary/5">
                            <div className="flex items-center gap-3">
                              <div className="p-2 rounded-xl bg-primary/10 text-primary">
                                <Sparkles size={24} />
                              </div>
                              <div>
                                <h3 className="text-xl font-bold text-text">AI Compatibility Report</h3>
                                <p className="text-xs text-muted font-medium uppercase tracking-widest">Deep Values Analysis</p>
                              </div>
                            </div>
                            <button 
                              onClick={() => setShowCompatibilityDetail(null)}
                              className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors"
                            >
                              <X size={20} />
                            </button>
                          </div>

                          <div className="flex-1 overflow-y-auto p-6 space-y-8">
                            {(() => {
                              const match = filteredMatches.find(m => m.id === showCompatibilityDetail);
                              if (!match || !match.compatibility) return null;
                              
                              return (
                                <>
                                  <div className="text-center space-y-2">
                                    <div className="inline-flex items-center justify-center w-24 h-24 rounded-full border-4 border-primary/20 bg-primary/5 relative">
                                      <span className="text-3xl font-black text-primary">{match.compatibility.score}%</span>
                                      <div className="absolute -bottom-2 px-3 py-1 bg-primary text-white text-[10px] font-bold rounded-full shadow-lg">MATCH SCORE</div>
                                    </div>
                                    <p className="text-sm text-text font-medium italic pt-4 px-4">
                                      "{match.compatibility.reasoning[lang]}"
                                    </p>
                                  </div>

                                  <div className="grid sm:grid-cols-2 gap-6">
                                    <div className="space-y-4">
                                      <h4 className="flex items-center gap-2 text-sm font-bold text-green-600 uppercase tracking-widest">
                                        <ThumbsUp size={16} />
                                        Why it works
                                      </h4>
                                      <ul className="space-y-3">
                                        {match.compatibility.pros.map((pro, i) => (
                                          <li key={i} className="flex gap-2 text-sm text-text leading-relaxed">
                                            <span className="text-green-500 font-bold">•</span>
                                            {pro[lang]}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                    <div className="space-y-4">
                                      <h4 className="flex items-center gap-2 text-sm font-bold text-amber-600 uppercase tracking-widest">
                                        <ThumbsDown size={16} />
                                        Potential Gaps
                                      </h4>
                                      <ul className="space-y-3">
                                        {match.compatibility.cons.map((con, i) => (
                                          <li key={i} className="flex gap-2 text-sm text-text leading-relaxed">
                                            <span className="text-amber-500 font-bold">•</span>
                                            {con[lang]}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  </div>

                                  <div className="p-4 rounded-2xl bg-gray-50 border border-border space-y-3">
                                    <div className="flex items-center gap-2 text-xs font-bold text-muted uppercase tracking-widest">
                                      <Info size={14} />
                                      AI Insight Summary
                                    </div>
                                    <p className="text-sm text-text leading-relaxed">
                                      {match.compatibility.verdict?.summary[lang]}
                                    </p>
                                  </div>
                                </>
                              );
                            })()}
                          </div>

                          <div className="p-6 border-t border-border bg-gray-50">
                            <button 
                              onClick={() => setShowCompatibilityDetail(null)}
                              className="w-full btn-primary py-4 rounded-2xl shadow-xl shadow-primary/20"
                            >
                              Got it, thanks!
                            </button>
                          </div>
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {activeTab === 'chat' && (
                <div className="flex flex-col h-[600px] -m-4">
                  {!activeChatId ? (
                    <div className="flex-1 p-4 space-y-4 overflow-y-auto">
                      <h2 className="text-2xl font-bold text-primary tracking-tighter px-2">{t.chat}</h2>
                      {matches.filter(m => m.id !== user?.uid).map(match => (
                        <button 
                          key={match.id}
                          onClick={() => setActiveChatId([user?.uid, match.id].sort().join('_'))}
                          className="w-full card !p-3 flex items-center gap-4 hover:border-primary/30 transition-all"
                        >
                          <div className="relative">
                            <img src={match.photoUrl} alt={match.name} className="w-14 h-14 rounded-full object-cover border border-border" />
                            {userPresenceMap[match.id]?.isOnline && <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-green-500 rounded-full border-2 border-white shadow-sm" />}
                            {match.verificationStatus === 'verified' && (
                              <div className="absolute -top-1 -right-1 w-6 h-6 bg-blue-500 rounded-full border-2 border-white flex items-center justify-center text-white shadow-sm">
                                <ShieldCheck size={12} />
                              </div>
                            )}
                          </div>
                          <div className="flex-1 text-left">
                            <h4 className="font-bold text-text">{match.name}</h4>
                            <p className="text-xs text-muted truncate">Tap to start a conversation</p>
                          </div>
                          <ChevronRight size={18} className="text-muted" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col h-full bg-white">
                      <div className="p-4 border-b border-border flex items-center gap-3">
                        <button onClick={() => setActiveChatId(null)} className="p-1 rounded-full hover:bg-gray-100"><ChevronLeft size={24} /></button>
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <img 
                              src={matches.find(m => activeChatId.includes(m.id) && m.id !== user?.uid)?.photoUrl} 
                              className="w-10 h-10 rounded-full object-cover" 
                            />
                            {matches.find(m => activeChatId.includes(m.id) && m.id !== user?.uid)?.verificationStatus === 'verified' && (
                              <div className="absolute -top-1 -right-1 w-5 h-5 bg-blue-500 rounded-full border-2 border-white flex items-center justify-center text-white">
                                <ShieldCheck size={10} />
                              </div>
                            )}
                          </div>
                          <div>
                            <h4 className="font-bold text-sm">{matches.find(m => activeChatId.includes(m.id) && m.id !== user?.uid)?.name}</h4>
                            <div className="flex items-center gap-2">
                              {isOtherTyping ? (
                                <p className="text-[10px] text-primary font-bold uppercase animate-pulse">Typing...</p>
                              ) : (
                                <p className={`text-[10px] font-bold uppercase tracking-widest ${userPresenceMap[activeChatId.split('_').find(id => id !== user?.uid) || '']?.isOnline ? 'text-green-500' : 'text-gray-400'}`}>
                                  {userPresenceMap[activeChatId.split('_').find(id => id !== user?.uid) || '']?.isOnline ? 'Online' : 'Offline'}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                        <button 
                          onClick={() => {
                            const targetId = activeChatId.split('_').find(id => id !== user?.uid);
                            if (targetId) handleBlock(targetId);
                          }}
                          className="ml-auto p-2 text-muted hover:text-red-500 transition-colors"
                          title="Block User"
                        >
                          <Ban size={20} />
                        </button>
                      </div>

                      {chatRedFlags[activeChatId] && (
                        <div className="bg-red-50 p-3 border-b border-red-100 flex items-start gap-3">
                          <ShieldAlert size={18} className="text-red-500 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <h5 className="text-[10px] font-bold text-red-600 uppercase tracking-widest mb-1">Safety Alert</h5>
                            <div className="space-y-1">
                              {chatRedFlags[activeChatId].flags.map((flag, i) => (
                                <p key={i} className="text-[11px] text-red-700 leading-tight">
                                  • {flag[lang]} <span className="text-[9px] font-bold uppercase px-1 rounded bg-red-200 ml-1">{flag.severity}</span>
                                </p>
                              ))}
                            </div>
                          </div>
                          <button 
                            onClick={() => {
                              const newFlags = { ...chatRedFlags };
                              delete newFlags[activeChatId];
                              setChatRedFlags(newFlags);
                            }}
                            className="text-red-400 hover:text-red-600"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}

                      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50/50">
                        {chatMessages.map((msg, idx) => (
                          <div key={idx} className={`flex ${msg.senderId === user?.uid ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[80%] p-3 rounded-2xl text-sm shadow-sm ${
                              msg.senderId === user?.uid 
                                ? 'bg-primary text-white rounded-tr-none' 
                                : 'bg-white text-text border border-border rounded-tl-none'
                            }`}>
                              {msg.text}
                            </div>
                          </div>
                        ))}
                        {isOtherTyping && (
                          <div className="flex justify-start">
                            <div className="bg-white border border-border p-3 rounded-2xl rounded-tl-none shadow-sm flex items-center gap-1">
                              <div className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.3s]" />
                              <div className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce [animation-delay:-0.15s]" />
                              <div className="w-1.5 h-1.5 bg-primary/40 rounded-full animate-bounce" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="p-4 border-t border-border bg-white">
                        <div className="flex gap-2">
                          <input 
                            type="text" 
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                            placeholder={t.typeMessage} 
                            className="flex-1 p-3 rounded-xl bg-gray-100 border-none outline-none focus:ring-2 focus:ring-primary/20 text-sm"
                          />
                          <button 
                            onClick={sendMessage}
                            disabled={!newMessage.trim()}
                            className="p-3 bg-primary text-white rounded-xl shadow-lg shadow-primary/20 disabled:opacity-50"
                          >
                            <Send size={20} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-4">
                    <div className="w-24 h-24 rounded-full bg-secondary/10 border-4 border-white shadow-xl overflow-hidden relative group">
                      <img 
                        src={userProfile.photoUrl || `https://ui-avatars.com/api/?name=${userProfile.name}&background=E91E63&color=fff`} 
                        alt="Me" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      {userProfile.verificationStatus === 'verified' && (
                        <div className="absolute top-0 right-0 w-7 h-7 bg-blue-500 rounded-full border-2 border-white flex items-center justify-center text-white shadow-lg z-10">
                          <ShieldCheck size={16} />
                        </div>
                      )}
                      <label className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                        <Camera size={24} className="text-white" />
                        <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                      </label>
                    </div>
                    <div>
                      <h2 className="text-3xl font-bold text-gradient tracking-tighter">{userProfile.name}</h2>
                      <p className="text-muted font-medium">{userProfile.age} • {userProfile.location || 'India'}</p>
                    </div>
                  </div>

                  <div className="card space-y-4">
                    <div className="flex justify-between items-center">
                      <h3 className="text-xl font-bold text-primary serif-title flex items-center gap-2">
                        <ImageIcon size={20} className="text-accent" />
                        My Photos
                      </h3>
                      {isUploading && <Loader2 className="animate-spin text-primary" size={18} />}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {userProfile.photos?.map((photo, idx) => (
                        <div key={idx} className="relative aspect-square rounded-lg overflow-hidden group border border-border">
                          <img src={photo} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity gap-2">
                            <button 
                              onClick={() => removePhoto(photo)}
                              className="p-1.5 bg-red-500 text-white rounded-full hover:scale-110 transition-transform"
                            >
                              <Trash2 size={12} />
                            </button>
                            {userProfile.photoUrl !== photo && (
                              <button 
                                onClick={() => updateProfile('photoUrl', photo)}
                                className="p-1.5 bg-green-500 text-white rounded-full hover:scale-110 transition-transform"
                              >
                                <CheckCircle2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      {(userProfile.photos?.length || 0) < 6 && (
                        <label className="aspect-square rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary transition-all bg-gray-50">
                          <Plus size={20} className="text-muted" />
                          <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" disabled={isUploading} />
                        </label>
                      )}
                    </div>
                  </div>

                  <div className="card space-y-4">
                    <h3 className="text-xl font-bold text-primary serif-title flex items-center gap-2">
                      <ShieldCheck size={20} className="text-accent" />
                      Safety & Verification
                    </h3>
                    
                    <div className={`p-4 rounded-xl border transition-all ${
                      userProfile.verificationStatus === 'verified' ? 'bg-blue-50 border-blue-200' : 'bg-gray-50 border-border'
                    } space-y-4`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-full ${
                            userProfile.verificationStatus === 'verified' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' :
                            userProfile.verificationStatus === 'pending' ? 'bg-yellow-100 text-yellow-600' :
                            'bg-gray-200 text-muted'
                          }`}>
                            <ShieldCheck size={20} />
                          </div>
                          <div>
                            <h4 className={`font-bold text-sm ${userProfile.verificationStatus === 'verified' ? 'text-blue-700' : 'text-text'}`}>
                              Identity Verification
                            </h4>
                            <p className={`text-[10px] uppercase tracking-widest font-bold ${
                              userProfile.verificationStatus === 'verified' ? 'text-blue-500' : 'text-muted'
                            }`}>
                              {userProfile.verificationStatus === 'verified' ? 'Verified Account' :
                               userProfile.verificationStatus === 'pending' ? 'Verification Pending' :
                               'Not Verified'}
                            </p>
                          </div>
                        </div>
                        {userProfile.verificationStatus === 'verified' && (
                          <div className="px-3 py-1 bg-blue-500 text-white text-[10px] font-black rounded-full uppercase tracking-tighter">
                            Official
                          </div>
                        )}
                      </div>

                      {userProfile.verificationStatus === 'none' || !userProfile.verificationStatus ? (
                        <div className="space-y-3">
                          <p className="text-xs text-muted leading-relaxed">
                            Upload a government-issued ID (Aadhar, PAN, or Passport) to get a verified badge and increase your trust score.
                          </p>
                          <label className="w-full py-3 rounded-xl border-2 border-dashed border-border flex items-center justify-center gap-2 cursor-pointer hover:border-primary transition-all bg-white">
                            {isVerifying ? (
                              <Loader2 className="animate-spin text-primary" size={20} />
                            ) : (
                              <>
                                <FileText size={18} className="text-muted" />
                                <span className="text-xs font-bold text-muted">Upload ID Document</span>
                              </>
                            )}
                            <input type="file" accept="image/*,.pdf" onChange={handleIdUpload} className="hidden" disabled={isVerifying} />
                          </label>
                        </div>
                      ) : userProfile.verificationStatus === 'pending' ? (
                        <div className="p-3 bg-yellow-50 border border-yellow-100 rounded-lg">
                          <p className="text-[11px] text-yellow-700 font-medium">
                            Your document is being reviewed. This usually takes 24-48 hours.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="card space-y-4">
                    <h3 className="text-xl font-bold text-primary serif-title flex items-center gap-2">
                      <Sparkles size={20} className="text-accent" />
                      {t.sentiment}
                    </h3>
                    <div className="p-4 bg-bg rounded-lg border-l-4 border-secondary italic text-text text-sm">
                      {sentimentAnalysis || t.analyzing}
                    </div>
                  </div>

                  <div className="grid gap-4">
                    <div className="card !p-4">
                      <h4 className="font-bold text-muted text-[10px] uppercase tracking-widest mb-2">{t.dreams}</h4>
                      <p className="text-text text-sm">{userProfile.dreams || t.notSpecified}</p>
                    </div>
                    <div className="card !p-4">
                      <h4 className="font-bold text-muted text-[10px] uppercase tracking-widest mb-2">{t.lifestyle}</h4>
                      <p className="text-text text-sm">{userProfile.lifestyle || t.notSpecified}</p>
                    </div>
                    <div className="card !p-4">
                      <h4 className="font-bold text-muted text-[10px] uppercase tracking-widest mb-2">{t.traditional} vs {t.modern}</h4>
                      <div className="flex items-center gap-4">
                        <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-secondary" style={{ width: `${userProfile.valuesScale * 10}%` }} />
                        </div>
                        <span className="font-bold text-primary text-sm">{userProfile.valuesScale}/10</span>
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={handleLogout}
                    className="w-full p-4 rounded-lg border border-primary text-primary font-bold hover:bg-primary hover:text-white transition-all flex items-center justify-center gap-2"
                  >
                    <LogOut size={20} />
                    {t.logout}
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        )}
      </main>

      {/* Navigation Bar */}
      {step === 'main' && (
        <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto glass border-t border-border p-4 flex justify-around items-center z-50">
          <button 
            onClick={() => setActiveTab('matches')}
            className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'matches' ? 'text-primary scale-110' : 'text-muted'}`}
          >
            <Heart size={24} fill={activeTab === 'matches' ? 'currentColor' : 'none'} />
            <span className="text-[10px] font-bold uppercase tracking-widest">{t.matches}</span>
          </button>
          <button 
            onClick={() => setActiveTab('chat')}
            className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'chat' ? 'text-primary scale-110' : 'text-muted'}`}
          >
            <MessageCircle size={24} fill={activeTab === 'chat' ? 'currentColor' : 'none'} />
            <span className="text-[10px] font-bold uppercase tracking-widest">{t.chat}</span>
          </button>
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'profile' ? 'text-primary scale-110' : 'text-muted'}`}
          >
            <User size={24} fill={activeTab === 'profile' ? 'currentColor' : 'none'} />
            <span className="text-[10px] font-bold uppercase tracking-widest">{t.profile}</span>
          </button>
        </nav>
      )}
    </div>
  );
}
