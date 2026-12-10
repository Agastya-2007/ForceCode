export type ThemeMode = 'dark' | 'light';

export type ProblemStatus = 'solved' | 'attempted' | 'unsolved';

export type DifficultyTier = 'Newbie' | 'Pupil' | 'Specialist' | 'Expert' | 'Master';

export interface SampleTestCase {
  input: string;
  output: string;
}

export interface ProblemPreview {
  id: string; // e.g. "1850E"
  contestId: number;
  index: string;
  name: string;
  rating: number;
  difficulty: DifficultyTier;
  tags: string[];
  solvedCount: number;
  userAttempts: number;
  status: ProblemStatus;
  bookmarked: boolean;
  timeLimit: string;
  memoryLimit: string;
  statementPreview: string;
  inputSpec: string;
  outputSpec: string;
  samples: SampleTestCase[];
}

export interface RatingPoint {
  contestName: string;
  date: string;
  rating: number;
}

export interface TopicStat {
  topic: string;
  solved: number;
  total: number;
}

export interface SubmissionPreview {
  id: number;
  problemId: string;
  problemName: string;
  language: string;
  verdict: 'OK' | 'WRONG_ANSWER' | 'TIME_LIMIT_EXCEEDED' | 'COMPILATION_ERROR';
  timeMs: number;
  memoryKb: number;
  timestamp: string;
}

export interface StudyPlanPreview {
  id: string;
  title: string;
  subtitle: string;
  level: string;
  problemCount: number;
  solvedCount: number;
  estimatedHours: number;
  topics: string[];
  problemIds: string[];
}

export interface UserProfilePreview {
  handle: string;
  rank: string;
  rating: number;
  maxRating: number;
  maxRank: string;
  totalSolved: number;
  totalSubmissions: number;
  acceptanceRate: number;
  currentStreakDays: number;
}
