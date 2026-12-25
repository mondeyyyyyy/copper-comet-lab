export const PLATFORMS = [
  { key: "maths", label: "Sparx Maths", emoji: "🔢", tasks: ["Compulsory", "XP Boost", "Target", "Independent Learning"] },
  { key: "reader", label: "Sparx Reader", emoji: "📖", tasks: ["Compulsory", "Stretch"] },
  { key: "science", label: "Sparx Science", emoji: "🔬", tasks: ["Compulsory", "Independent Learning"] },
  { key: "learning", label: "Sparx Learning", emoji: "📚", tasks: ["All Assignments", "Overdue Only"] },
  { key: "bedrock", label: "Bedrock Learning", emoji: "🪨", tasks: ["All", "Overdue Only"] },
  { key: "mathswatch", label: "MathsWatch", emoji: "📐", tasks: ["All", "Overdue Only", "This Week"] },
  { key: "tassomai", label: "Tassomai", emoji: "🧪", tasks: ["Daily Goal", "Full Session"] },
  { key: "century", label: "Century Tech", emoji: "💡", tasks: ["Assignments", "Recommended"] },
  { key: "educake", label: "Educake", emoji: "🎂", tasks: ["All Quizzes", "Overdue"] },
  { key: "carousel", label: "Carousel Learning", emoji: "🎠", tasks: ["All", "Priority"] },
  { key: "languagenut", label: "Languagenut", emoji: "🌍", tasks: ["All Assignments"] },
  { key: "drfrost", label: "Dr Frost Maths", emoji: "❄️", tasks: ["All", "Overdue"] },
  { key: "sentencebuilders", label: "Sentence Builders", emoji: "✍️", tasks: ["All Homework"] },
  { key: "activehub", label: "ActiveHub", emoji: "🏃", tasks: ["All Activities"] },
  { key: "kayscience", label: "Kay Science", emoji: "⚗️", tasks: ["All Quizzes"] },
  { key: "uplearn", label: "Up Learn", emoji: "📈", tasks: ["Continue Course"] },
  { key: "smartrevise", label: "Smart Revise", emoji: "🧠", tasks: ["Daily Questions", "Full Test"] },
] as const;

export type PlatformKey = (typeof PLATFORMS)[number]["key"];

export const PLATFORM_KEYS = PLATFORMS.map((p) => p.key) as PlatformKey[];

export function getPlatformLabel(key: string): string {
  const platform = PLATFORMS.find((p) => p.key === key);
  return platform?.label ?? key;
}

export function getPlatformEmoji(key: string): string {
  const platform = PLATFORMS.find((p) => p.key === key);
  return platform?.emoji ?? "📦";
}

export function getPlatformTasks(key: string): readonly string[] {
  const platform = PLATFORMS.find((p) => p.key === key);
  return platform?.tasks ?? ["All"];
}

export function isValidPlatform(key: string): key is PlatformKey {
  return PLATFORM_KEYS.includes(key as PlatformKey);
}
