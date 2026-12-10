import { StudyPlanPreview } from '../types';

// Phase 6 preview only (user analytics, problems, and submissions now use live Codeforces API + SQLite)
export const SAMPLE_STUDY_PLANS: StudyPlanPreview[] = [
  {
    id: 'binary-search-ladder',
    title: 'Binary Search & Monotonicity',
    subtitle: 'Master search-on-answer and upper/lower bound patterns.',
    level: '1100 – 1500',
    problemCount: 16,
    solvedCount: 0,
    estimatedHours: 8,
    topics: ['binary search', 'math', 'greedy'],
    problemIds: ['1352C', '1850E', '1742E', '1926E'],
  },
  {
    id: 'dp-foundations',
    title: 'Dynamic Programming Core',
    subtitle: 'State transitions, prefix optimizations, and bitmask DP.',
    level: '1200 – 1700',
    problemCount: 20,
    solvedCount: 0,
    estimatedHours: 14,
    topics: ['dp', 'two pointers', 'bitmasks'],
    problemIds: ['1692G'],
  },
  {
    id: 'graphs-unicyclic',
    title: 'Graphs, Trees & Shortest Paths',
    subtitle: 'DFS/BFS invariants, cycle detection, and Dijkstra.',
    level: '1300 – 1800',
    problemCount: 18,
    solvedCount: 0,
    estimatedHours: 12,
    topics: ['graphs', 'trees', 'dfs and similar', 'shortest paths'],
    problemIds: ['1873H'],
  },
  {
    id: 'cf-800-1100-warmups',
    title: 'CP Speed & Implementation',
    subtitle: 'Clean parsing, edge-case discipline, and fast AC habits.',
    level: '800 – 1100',
    problemCount: 24,
    solvedCount: 0,
    estimatedHours: 6,
    topics: ['implementation', 'math', 'brute force'],
    problemIds: ['4A', '1850E'],
  },
];
