const SUBJECT_PATTERNS: Record<string, RegExp[]> = {
  MATHS: [/maths?/i, /algebra/i, /geometry/i, /quadratic/i, /equation/i, /calculus/i, /trigonometry/i, /statistics/i, /probability/i, /fraction/i],
  ENGLISH_LANG: [/english language/i, /creative writing/i, /language paper/i, /non-fiction/i, /transactional/i],
  ENGLISH_LIT: [/english lit/i, /literature/i, /shakespeare/i, /poetry/i, /novel/i, /mice and men/i, /inspector calls/i, /macbeth/i, /jekyll/i, /christmas carol/i],
  BIOLOGY: [/biology/i, /cell/i, /photosynthesis/i, /dna/i, /enzyme/i, /ecology/i, /organ/i, /respiration/i],
  CHEMISTRY: [/chemistry/i, /element/i, /compound/i, /reaction/i, /acid/i, /bonding/i, /electrolysis/i, /periodic table/i],
  PHYSICS: [/physics/i, /force/i, /energy/i, /wave/i, /electric/i, /circuit/i, /momentum/i, /radioact/i],
  COMBINED_SCIENCE: [/combined science/i, /science.*paper/i, /trilogy/i, /synergy/i],
  HISTORY: [/history/i, /treaty/i, /war/i, /weimar/i, /cold war/i, /norman/i, /medieval/i, /elizabeth/i],
  GEOGRAPHY: [/geography/i, /tectonic/i, /weather/i, /urban/i, /climate/i, /river/i, /coast/i, /ecosystem/i],
  RE: [/religious/i, /religion/i, /christian/i, /islam/i, /buddhis/i, /hindu/i, /sikh/i, /jewish/i, /ethics/i],
  COMPUTER_SCIENCE: [/computer science/i, /algorithm/i, /programming/i, /binary/i, /network/i, /database/i, /python/i, /pseudocode/i],
  FRENCH: [/french/i, /fran[cç]ais/i],
  SPANISH: [/spanish/i, /espa[nñ]ol/i],
  GERMAN: [/german/i, /deutsch/i],
  DT: [/design tech/i, /design & tech/i, /d&t/i, /product design/i, /resistant material/i, /textiles/i, /food tech/i],
  ART: [/art/i, /fine art/i, /graphic/i, /photography/i, /textiles design/i],
  MUSIC: [/music/i, /composition/i, /appraising/i],
  PE: [/physical education/i, /\bpe\b/i, /sport/i],
  BUSINESS: [/business/i, /enterprise/i, /marketing/i],
  ECONOMICS: [/economics/i, /macro/i, /micro.*econom/i, /supply.*demand/i],
  PSYCHOLOGY: [/psychology/i, /psych/i, /cognitive/i, /behaviouris/i],
  SOCIOLOGY: [/sociology/i, /social stratification/i, /functionalis/i],
};

export function detectSubject(title: string, className: string, description?: string): string | null {
  const text = `${className} ${title} ${description ?? ""}`;
  let bestMatch: string | null = null;
  let bestCount = 0;

  for (const [subject, patterns] of Object.entries(SUBJECT_PATTERNS)) {
    const count = patterns.filter((p) => p.test(text)).length;
    if (count > bestCount) {
      bestCount = count;
      bestMatch = subject;
    }
  }

  return bestMatch;
}

export function detectAttachmentType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    pdf: "PDF", doc: "DOCX", docx: "DOCX", ppt: "SLIDES", pptx: "SLIDES",
    xls: "SHEET", xlsx: "SHEET", csv: "SHEET", png: "IMAGE", jpg: "IMAGE",
    jpeg: "IMAGE", gif: "IMAGE", mp4: "VIDEO", mp3: "AUDIO", wav: "AUDIO",
  };
  return map[ext] ?? "OTHER";
}

export const SUBJECT_LABELS: Record<string, string> = {
  MATHS: "Maths", ENGLISH_LANG: "English Language", ENGLISH_LIT: "English Literature",
  BIOLOGY: "Biology", CHEMISTRY: "Chemistry", PHYSICS: "Physics",
  COMBINED_SCIENCE: "Combined Science", HISTORY: "History", GEOGRAPHY: "Geography",
  RE: "Religious Education", COMPUTER_SCIENCE: "Computer Science",
  FRENCH: "French", SPANISH: "Spanish", GERMAN: "German",
  DT: "Design & Technology", ART: "Art & Design", MUSIC: "Music",
  PE: "Physical Education", BUSINESS: "Business Studies",
  ECONOMICS: "Economics", PSYCHOLOGY: "Psychology", SOCIOLOGY: "Sociology",
};
