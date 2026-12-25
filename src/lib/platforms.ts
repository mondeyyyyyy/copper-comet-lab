export const PLATFORMS = [
  { key: "maths", label: "Sparx Maths" },
  { key: "reader", label: "Sparx Reader" },
  { key: "science", label: "Sparx Science" },
  { key: "learning", label: "Sparx Learning" },
  { key: "bedrock", label: "Bedrock" },
  { key: "mathswatch", label: "MathsWatch" },
  { key: "tassomai", label: "Tassomai" },
  { key: "century", label: "Century" },
  { key: "educake", label: "Educake" },
  { key: "carousel", label: "Carousel Learning" },
  { key: "languagenut", label: "Languagenut" },
  { key: "drfrost", label: "Dr Frost Maths" },
  { key: "sentencebuilders", label: "Sentence Builders" },
  { key: "activehub", label: "ActiveHub" },
  { key: "kayscience", label: "Kay Science" },
  { key: "uplearn", label: "Up Learn" },
  { key: "smartrevise", label: "Smart Revise" },
] as const;

export type PlatformKey = (typeof PLATFORMS)[number]["key"];

export const PLATFORM_KEYS = PLATFORMS.map((p) => p.key) as PlatformKey[];

export function getPlatformLabel(key: string): string {
  const platform = PLATFORMS.find((p) => p.key === key);
  return platform?.label ?? key;
}

export function isValidPlatform(key: string): key is PlatformKey {
  return PLATFORM_KEYS.includes(key as PlatformKey);
}
