import { GoogleGenAI, Type } from "@google/genai";
import { UserProfile, CompatibilityResult, RedFlagResult } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function analyzeSentiment(profile: UserProfile): Promise<string> {
  const prompt = `
    Analyze the following user profile for a values-based Indian dating app.
    Provide a brief personality insight (2-3 sentences) in both English and Hindi.
    Focus on their sincerity, emotional maturity, and what makes them a unique partner.

    Name: ${profile.name}
    Bio: ${profile.bio}
    Dreams: ${profile.dreams}
    Lifestyle: ${profile.lifestyle}
    Traditional Scale: ${profile.valuesScale}/10
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
    });
    return response.text || "Analysis unavailable.";
  } catch (error) {
    console.error("Sentiment analysis error:", error);
    return "Error analyzing sentiment.";
  }
}

export async function calculateCompatibility(
  user1: UserProfile,
  user2: UserProfile
): Promise<CompatibilityResult> {
  const prompt = `
    Compare these two profiles for a values-based Indian dating app and calculate their compatibility for a relationship.
    Return the result in JSON format.
    
    User 1:
    Name: ${user1.name}, Age: ${user1.age}, Values: ${user1.valuesScale}/10
    Dreams: ${user1.dreams}
    Lifestyle: ${user1.lifestyle}
    
    User 2:
    Name: ${user2.name}, Age: ${user2.age}, Values: ${user2.valuesScale}/10
    Dreams: ${user2.dreams}
    Lifestyle: ${user2.lifestyle}

    Consider:
    1. Value alignment (Traditional vs Modern).
    2. Shared interests and lifestyle.
    3. Emotional compatibility and communication style.
    4. Potential for a meaningful relationship.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            score: { type: Type.NUMBER, description: "Compatibility score from 0 to 100" },
            reasoning: {
              type: Type.OBJECT,
              properties: {
                en: { type: Type.STRING },
                hi: { type: Type.STRING }
              }
            },
            pros: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  hi: { type: Type.STRING }
                }
              }
            },
            cons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  hi: { type: Type.STRING }
                }
              }
            },
            verdict: {
              type: Type.OBJECT,
              properties: {
                verdict: { type: Type.STRING, enum: ["Excellent", "Good", "Fair", "Caution"] },
                summary: {
                  type: Type.OBJECT,
                  properties: {
                    en: { type: Type.STRING },
                    hi: { type: Type.STRING }
                  }
                }
              }
            }
          },
          required: ["score", "reasoning", "pros", "cons", "verdict"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Compatibility calculation error:", error);
    return {
      score: 0,
      reasoning: { en: "Error calculating compatibility.", hi: "संगतता की गणना करने में त्रुटि।" },
      pros: [],
      cons: []
    };
  }
}

export async function detectRedFlags(text: string): Promise<RedFlagResult> {
  const prompt = `
    Analyze the following text from a dating app conversation or profile for "red flags" in the context of healthy relationship boundaries and values.
    Look for: disrespect, aggression, deceptive behavior, or pressure.
    Return the result in JSON format.

    Text: "${text}"
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hasRedFlags: { type: Type.BOOLEAN },
            flags: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  hi: { type: Type.STRING },
                  severity: { type: Type.STRING, enum: ["low", "medium", "high"] }
                }
              }
            }
          },
          required: ["hasRedFlags", "flags"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  } catch (error) {
    console.error("Red flag detection error:", error);
    return { hasRedFlags: false, flags: [] };
  }
}
