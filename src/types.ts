export type Language = 'hi' | 'en';

export interface UserProfile {
  id: string;
  uid?: string;
  name: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  location: string;
  bio: string;
  valuesScale: number; // 1 (Modern) to 10 (Traditional)
  answers: Record<string, string | number>;
  dreams: string;
  lifestyle: string;
  familyValues: string;
  sentiment?: string;
  photoUrl?: string;
  photos?: string[];
  geo?: {
    lat: number;
    lng: number;
  };
  lastActive?: any;
  isOnline?: boolean;
  isVerified?: boolean;
  verificationStatus?: 'none' | 'pending' | 'verified' | 'rejected';
  blockedUsers?: string[];
  redFlags?: RedFlagResult;
  createdAt?: any;
}

export interface MatchVerdict {
  verdict: 'Excellent' | 'Good' | 'Fair' | 'Caution';
  summary: {
    en: string;
    hi: string;
  };
}


export interface Question {
  id: string;
  text: {
    en: string;
    hi: string;
  };
  type: 'scale' | 'text' | 'choice';
  options?: {
    en: string;
    hi: string;
    value: string | number;
  }[];
}

export interface CompatibilityResult {
  score: number; // 0 to 100
  reasoning: {
    en: string;
    hi: string;
  };
  pros: {
    en: string;
    hi: string;
  }[];
  cons: {
    en: string;
    hi: string;
  }[];
  verdict?: MatchVerdict;
}

export interface RedFlagResult {
  hasRedFlags: boolean;
  flags: {
    en: string;
    hi: string;
    severity: 'low' | 'medium' | 'high';
  }[];
}
