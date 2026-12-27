// Mirrors the structure approved in profile_schema.json / ARCHITECTURE.md Section 4.5.
// Kept as plain types (no class/validation library) since this is a static,
// single-source-of-truth JSON file, not user-submitted data — Iteration 2's
// CV parser is what eventually writes new values into this shape.

export interface ProfileLinks {
  linkedin?: string | null;
  github?: string | null;
  twitter?: string | null;
  instagram?: string | null;
}

export interface ProfileBasics {
  name: string;
  title: string;
  location: string;
  address?: string | null;
  email: string;
  headshot?: string | null;
  phone?: string | null;
  links?: ProfileLinks;
  image?: string | null;
}

export interface ProfileSkill {
  name: string;
  category: string;
}

export interface ProfileExperience {
  role: string;
  org: string;
  location: string;
  startDate: string;
  endDate: string | null;
  current?: boolean;
  bullets: string[];
  skills?: string[];
  keyWin?: string;
  image?: string | null;
}

export interface ProfileProject {
  name: string;
  badge: string;
  description: string;
  stack: string[];
  link?: string | null;
  image?: string | null;
}

export interface ProfileTechnicalProject {
  title: string;
  subtitle: string;
  whatItIs: string;
  howBuilt: string[];
  contributions: string[];
  impact: string;
}

export interface ProfileTechnicalSkillCategory {
  category: string;
  items: string[];
}

export interface ProfileAdditionalProject {
  title: string;
  subtitle: string;
  bullets: string[];
  link?: string | null;
}

export interface ProfileEducation {
  degree: string;
  school: string;
  startDate: string;
  endDate: string;
  notes?: string;
}

export interface ProfileCertification {
  name: string;
  issuer?: string;
  year: string;
}

export interface ProfileHighlightStat {
  value: string;
  label: string;
}

export interface ProfileHighlight {
  title: string;
  description: string;
  stats?: ProfileHighlightStat[];
  dateRange?: string;
  location?: string;
  bullets?: string[];
  image?: string | null;
  url?: string;
}

export interface ProfileFeaturedIn {
  title: string;
  publisher: string;
  date: string;
  summary: string;
  url: string;
  image?: string | null;
}

export interface ProfileFeaturedVideo {
  title: string;
  publisher: string;
  date: string;
  summary: string;
  url: string;
}

export interface Profile {
  basics: ProfileBasics;
  objective?: string;
  summary: string;
  skills: ProfileSkill[];
  experience: ProfileExperience[];
  projects: ProfileProject[];
  technicalPortfolioNote?: string;
  technicalPortfolioDemonstrates?: string[];
  technicalProjects?: ProfileTechnicalProject[];
  additionalProjects?: ProfileAdditionalProject[];
  technicalSkills?: ProfileTechnicalSkillCategory[];
  workingMethodNote?: string;
  education: ProfileEducation[];
  certifications: ProfileCertification[];
  highlights?: ProfileHighlight[];
  featuredIn?: ProfileFeaturedIn[];
  featuredVideos?: ProfileFeaturedVideo[];
}
