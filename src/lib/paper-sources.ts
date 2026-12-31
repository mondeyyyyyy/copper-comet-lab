export const EXAM_BOARDS = ["AQA", "Edexcel", "OCR", "WJEC", "Eduqas", "CCEA", "SQA", "CIE"] as const;
export type ExamBoard = (typeof EXAM_BOARDS)[number];

export const LEVELS = ["KS3", "GCSE", "IGCSE", "AS", "A2"] as const;
export type Level = (typeof LEVELS)[number];

export const GCSE_SUBJECTS: Record<string, string[]> = {
  AQA: [
    "Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics",
    "Combined Science: Trilogy", "History", "Geography", "Religious Studies",
    "Computer Science", "French", "Spanish", "German", "Design and Technology",
    "Food Preparation and Nutrition", "Art and Design", "Music", "Physical Education",
    "Business", "Economics", "Psychology", "Sociology", "Citizenship Studies",
    "Media Studies", "Drama", "Dance", "Astronomy",
  ],
  Edexcel: [
    "Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics",
    "Combined Science", "History", "Geography", "Religious Studies",
    "Computer Science", "French", "Spanish", "German", "Italian", "Arabic", "Chinese",
    "Design and Technology", "Art and Design", "Music", "Physical Education",
    "Business", "Economics", "Psychology", "Astronomy", "Statistics",
  ],
  OCR: [
    "Mathematics", "English Language", "English Literature", "Biology A (Gateway)",
    "Biology B (21st Century)", "Chemistry A (Gateway)", "Chemistry B (21st Century)",
    "Physics A (Gateway)", "Physics B (21st Century)", "Combined Science A",
    "Combined Science B", "History", "Geography", "Religious Studies",
    "Computer Science", "Design and Technology", "Food Preparation and Nutrition",
    "Art and Design", "Music", "Physical Education", "Business", "Economics",
    "Psychology", "Sociology", "Citizenship Studies", "Media Studies",
  ],
  WJEC: [
    "Mathematics", "Mathematics - Numeracy", "English Language", "English Literature",
    "Biology", "Chemistry", "Physics", "Science (Double Award)",
    "History", "Geography", "Religious Studies", "Welsh Language",
    "Welsh Literature", "French", "Spanish", "German",
    "Design and Technology", "Art and Design", "Music", "Physical Education",
    "Business", "ICT", "Media Studies", "Drama",
  ],
  Eduqas: [
    "Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics",
    "Combined Science", "History", "Geography", "Religious Studies",
    "Computer Science", "French", "Spanish", "German",
    "Design and Technology", "Food Preparation and Nutrition",
    "Art and Design", "Music", "Physical Education", "Business",
    "Economics", "Psychology", "Sociology", "Film Studies", "Media Studies",
  ],
  CCEA: [
    "Mathematics", "Further Mathematics", "English Language", "English Literature",
    "Biology", "Chemistry", "Physics", "Double Award Science", "Single Award Science",
    "History", "Geography", "Religious Studies", "Irish", "French", "Spanish", "German",
    "Technology and Design", "Home Economics", "Art and Design", "Music",
    "Physical Education", "Business Studies", "Economics",
    "Learning for Life and Work", "Digital Technology", "Drama",
  ],
  SQA: [
    "Mathematics", "English", "Biology", "Chemistry", "Physics",
    "History", "Geography", "Modern Studies", "Religious Moral and Philosophical Studies",
    "Computing Science", "French", "Spanish", "German", "Gaelic",
    "Design and Manufacture", "Practical Cookery", "Art and Design", "Music",
    "Physical Education", "Business Management", "Economics",
    "Administration and IT", "Drama",
  ],
  CIE: [
    "Mathematics", "Additional Mathematics", "English Language", "English Literature",
    "Biology", "Chemistry", "Physics", "Combined Science", "Co-ordinated Sciences",
    "History", "Geography", "Religious Studies", "Computer Science",
    "French", "Spanish", "German", "Arabic", "Chinese",
    "Design and Technology", "Art and Design", "Music",
    "Physical Education", "Business Studies", "Economics",
    "Accounting", "Sociology", "Travel and Tourism",
  ],
};

export const A_LEVEL_SUBJECTS: Record<string, string[]> = {
  AQA: [
    "Mathematics", "Further Mathematics", "Biology", "Chemistry", "Physics",
    "English Language", "English Literature", "English Language and Literature",
    "History", "Geography", "Religious Studies", "Philosophy",
    "Computer Science", "French", "Spanish", "German",
    "Design and Technology: Product Design", "Art and Design", "Music", "Music Technology",
    "Physical Education", "Business", "Economics", "Psychology", "Sociology",
    "Politics", "Law", "Media Studies", "Film Studies", "Drama and Theatre",
    "Accounting", "Classical Civilisation", "Ancient History",
  ],
  Edexcel: [
    "Mathematics", "Further Mathematics", "Pure Mathematics", "Biology A", "Biology B",
    "Chemistry", "Physics", "English Language", "English Literature",
    "History", "Geography", "Religious Studies",
    "Computer Science", "French", "Spanish", "German", "Italian", "Arabic", "Chinese",
    "Design and Technology", "Art and Design", "Music", "Music Technology",
    "Physical Education", "Business", "Economics", "Psychology",
    "Politics", "Law", "Media Studies", "Drama and Theatre",
    "Accounting", "Statistics",
  ],
  OCR: [
    "Mathematics A", "Mathematics B (MEI)", "Further Mathematics A", "Further Mathematics B (MEI)",
    "Biology A", "Biology B", "Chemistry A", "Chemistry B",
    "Physics A", "Physics B", "English Language", "English Literature",
    "History A", "History B", "Geography", "Religious Studies", "Philosophy",
    "Computer Science", "French", "Spanish", "German",
    "Design and Technology: Product Design", "Art and Design", "Music",
    "Physical Education", "Business", "Economics", "Psychology", "Sociology",
    "Politics", "Law", "Media Studies", "Film Studies",
    "Classical Civilisation", "Ancient History", "Archaeology",
  ],
  WJEC: [
    "Mathematics", "Further Mathematics", "Biology", "Chemistry", "Physics",
    "English Language", "English Literature",
    "History", "Geography", "Religious Studies", "Welsh Language", "Welsh Literature",
    "Computer Science", "French", "Spanish", "German",
    "Design and Technology", "Art and Design", "Music",
    "Physical Education", "Business", "Economics", "Psychology",
    "Politics", "Law", "Media Studies", "Film Studies", "Drama and Theatre",
  ],
  CCEA: [
    "Mathematics", "Further Mathematics", "Biology", "Chemistry", "Physics",
    "English Literature", "History", "Geography", "Religious Studies",
    "Computer Science", "French", "Spanish", "German", "Irish",
    "Technology and Design", "Art and Design", "Music",
    "Physical Education", "Business Studies", "Economics",
    "Government and Politics", "Sociology", "Health and Social Care",
    "Digital Technology", "Drama",
  ],
  SQA: [
    "Mathematics", "Biology", "Chemistry", "Physics",
    "English", "History", "Geography", "Modern Studies",
    "Computing Science", "French", "Spanish", "German", "Gaelic",
    "Design and Manufacture", "Art and Design", "Music",
    "Physical Education", "Business Management", "Economics",
    "Administration and IT", "Drama",
  ],
};

export const KS3_SUBJECTS: Record<string, string[]> = {
  AQA: [
    "Mathematics", "English Language", "English Literature", "Biology", "Chemistry", "Physics",
    "Combined Science", "History", "Geography", "Religious Education",
    "French", "Spanish", "German", "Design and Technology", "Computing",
    "Art and Design", "Music", "Physical Education", "PSHE",
  ],
  Edexcel: [
    "Mathematics", "English", "Science", "History", "Geography",
    "French", "Spanish", "German", "Design and Technology", "Computing",
    "Art and Design", "Music", "Physical Education",
  ],
  OCR: [
    "Mathematics", "English", "Science", "History", "Geography",
    "French", "Spanish", "Computing", "Design and Technology",
    "Art and Design", "Music", "Physical Education",
  ],
  WJEC: [
    "Mathematics", "English", "Science", "History", "Geography",
    "Welsh", "French", "Spanish", "Design and Technology",
    "Art and Design", "Music", "Physical Education",
  ],
  SQA: [
    "Mathematics", "English", "Science", "History", "Geography",
    "Modern Studies", "French", "Spanish", "Computing Science",
    "Art and Design", "Music", "Physical Education",
  ],
};

export const PAPER_YEARS = {
  GCSE: Array.from({ length: 15 }, (_, i) => 2010 + i),
  IGCSE: Array.from({ length: 15 }, (_, i) => 2010 + i),
  AS: Array.from({ length: 15 }, (_, i) => 2010 + i),
  A2: Array.from({ length: 15 }, (_, i) => 2010 + i),
  KS3: Array.from({ length: 10 }, (_, i) => 2015 + i),
};

export function getTotalPaperCount(): number {
  let count = 0;
  for (const board of Object.keys(GCSE_SUBJECTS)) {
    count += GCSE_SUBJECTS[board].length * PAPER_YEARS.GCSE.length * 2;
  }
  for (const board of Object.keys(A_LEVEL_SUBJECTS)) {
    count += A_LEVEL_SUBJECTS[board].length * PAPER_YEARS.A2.length * 2;
  }
  for (const board of Object.keys(KS3_SUBJECTS)) {
    count += KS3_SUBJECTS[board].length * PAPER_YEARS.KS3.length * 2;
  }
  return count;
}
