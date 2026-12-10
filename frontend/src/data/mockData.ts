import {
  ProblemPreview,
  RatingPoint,
  StudyPlanPreview,
  SubmissionPreview,
  TopicStat,
  UserProfilePreview,
} from '../types';

export const SAMPLE_USER: UserProfilePreview = {
  handle: 'demo_coder',
  rank: 'Specialist',
  rating: 1468,
  maxRating: 1512,
  maxRank: 'Specialist',
  totalSolved: 184,
  totalSubmissions: 342,
  acceptanceRate: 53.8,
  currentStreakDays: 11,
};

export const SAMPLE_RATING_HISTORY: RatingPoint[] = [
  { contestName: 'Round #918 (Div. 4)', date: 'Jan', rating: 1120 },
  { contestName: 'Round #925 (Div. 3)', date: 'Feb', rating: 1215 },
  { contestName: 'Edu Round #163', date: 'Mar', rating: 1188 },
  { contestName: 'Round #937 (Div. 4)', date: 'Apr', rating: 1294 },
  { contestName: 'Round #944 (Div. 4)', date: 'May', rating: 1365 },
  { contestName: 'Round #952 (Div. 4)', date: 'Jun', rating: 1420 },
  { contestName: 'Round #964 (Div. 4)', date: 'Jul', rating: 1512 },
  { contestName: 'Round #971 (Div. 4)', date: 'Aug', rating: 1468 },
];

export const SAMPLE_TOPIC_STATS: TopicStat[] = [
  { topic: 'Implementation', solved: 54, total: 80 },
  { topic: 'Binary Search', solved: 28, total: 45 },
  { topic: 'Dynamic Programming', solved: 24, total: 60 },
  { topic: 'Graphs & Trees', solved: 19, total: 50 },
  { topic: 'Greedy', solved: 38, total: 55 },
  { topic: 'Number Theory', solved: 21, total: 40 },
];

export const SAMPLE_PROBLEMS: ProblemPreview[] = [
  {
    id: '4A',
    contestId: 4,
    index: 'A',
    name: 'Watermelon',
    rating: 800,
    difficulty: 'Newbie',
    tags: ['brute force', 'math'],
    solvedCount: 284510,
    userAttempts: 1,
    status: 'solved',
    bookmarked: false,
    timeLimit: '1.0 s',
    memoryLimit: '64 MB',
    statementPreview:
      'Given an integer weight w (1 <= w <= 100), determine whether it can be split into two parts, each having a positive even integer weight.',
    inputSpec: 'The first and only line contains an integer w (1 <= w <= 100).',
    outputSpec: 'Print YES if the weight can be divided into two positive even integers, and NO otherwise.',
    samples: [{ input: '8', output: 'YES' }],
  },
  {
    id: '1352C',
    contestId: 1352,
    index: 'C',
    name: 'K-th Not Divisible by n',
    rating: 1200,
    difficulty: 'Pupil',
    tags: ['binary search', 'math'],
    solvedCount: 74210,
    userAttempts: 2,
    status: 'solved',
    bookmarked: true,
    timeLimit: '1.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'You are given two positive integers n and k. Find the k-th positive integer that is not divisible by n.',
    inputSpec: 'First line contains t test cases. Each test case contains two integers n (2 <= n <= 10^9) and k (1 <= k <= 10^9).',
    outputSpec: 'For each test case, print the k-th positive integer not divisible by n.',
    samples: [{ input: '3\n3 7\n4 12\n2 1000000000', output: '10\n15\n1999999999' }],
  },
  {
    id: '1850E',
    contestId: 1850,
    index: 'E',
    name: 'Cardboard for Pictures',
    rating: 1100,
    difficulty: 'Newbie',
    tags: ['binary search', 'implementation', 'math'],
    solvedCount: 38920,
    userAttempts: 1,
    status: 'solved',
    bookmarked: true,
    timeLimit: '2.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'Given n square pictures with side lengths s_i and total cardboard area c, find the uniform border width w added around every side of each picture.',
    inputSpec: 'Multiple test cases. Each starts with n and c, followed by n integers s_1 ... s_n.',
    outputSpec: 'Print the positive integer width w satisfying sum((s_i + 2w)^2) = c.',
    samples: [{ input: '2\n3 50\n3 2 1\n1 100\n6', output: '1\n2' }],
  },
  {
    id: '1742E',
    contestId: 1742,
    index: 'E',
    name: 'Scuza',
    rating: 1200,
    difficulty: 'Pupil',
    tags: ['binary search', 'greedy', 'math'],
    solvedCount: 36410,
    userAttempts: 3,
    status: 'attempted',
    bookmarked: false,
    timeLimit: '3.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'Timur climbs a staircase with step height differences a_i. For each query leg length k_j, output the maximum height he can climb while each step difference <= k_j.',
    inputSpec: 'Test cases with n steps and q queries, array a of step differences, and array k of query limits.',
    outputSpec: 'For each query, print the total height reachable.',
    samples: [{ input: '1\n4 5\n1 2 1 5\n1 2 4 9 10', output: '1 4 4 9 9' }],
  },
  {
    id: '1915F',
    contestId: 1915,
    index: 'F',
    name: 'Greetings',
    rating: 1500,
    difficulty: 'Specialist',
    tags: ['data structures', 'divide and conquer', 'sortings'],
    solvedCount: 24180,
    userAttempts: 0,
    status: 'unsolved',
    bookmarked: true,
    timeLimit: '5.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'People move from position a_i to b_i at unit speed. Two people greet if they meet at the exact same position. Count the total number of greetings.',
    inputSpec: 'Number of test cases t, then n pairs (a_i, b_i) with distinct coordinates.',
    outputSpec: 'Print one integer: the total number of greetings.',
    samples: [{ input: '2\n2\n2 3\n1 4\n3\n2 6\n3 9\n4 5', output: '1\n2' }],
  },
  {
    id: '1692G',
    contestId: 1692,
    index: 'G',
    name: '2^Sort',
    rating: 1400,
    difficulty: 'Specialist',
    tags: ['dp', 'two pointers'],
    solvedCount: 27900,
    userAttempts: 1,
    status: 'solved',
    bookmarked: false,
    timeLimit: '1.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'Count contiguous subarrays of length k + 1 where 2^0 * a_i < 2^1 * a_{i+1} < ... < 2^k * a_{i+k}.',
    inputSpec: 'Test cases with n, k and array a of length n.',
    outputSpec: 'Print the count of valid subarrays.',
    samples: [{ input: '2\n4 2\n20 22 19 84\n5 1\n9 5 3 2 1', output: '2\n3' }],
  },
  {
    id: '1800D',
    contestId: 1800,
    index: 'D',
    name: 'Remove Two Letters',
    rating: 1200,
    difficulty: 'Pupil',
    tags: ['data structures', 'greedy', 'hashing', 'strings'],
    solvedCount: 31200,
    userAttempts: 0,
    status: 'unsolved',
    bookmarked: false,
    timeLimit: '2.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'Given a string s of length n, remove exactly two consecutive characters once. Count how many distinct resulting strings can be obtained.',
    inputSpec: 'Test cases with length n and lowercase string s.',
    outputSpec: 'Output the number of distinct strings.',
    samples: [{ input: '3\n6\naaabcc\n10\naaaaaaaaaa\n6\nabcdef', output: '4\n1\n5' }],
  },
  {
    id: '1926E',
    contestId: 1926,
    index: 'E',
    name: 'Vlad and an Odd Ordering',
    rating: 1500,
    difficulty: 'Specialist',
    tags: ['binary search', 'bitmasks', 'math'],
    solvedCount: 19840,
    userAttempts: 2,
    status: 'attempted',
    bookmarked: false,
    timeLimit: '2.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'Cards 1..n are laid down in rounds: odd numbers, then 2x odd numbers, then 4x odd numbers, etc. Find the k-th card placed.',
    inputSpec: 'Test cases with n and k (1 <= k <= n <= 10^9).',
    outputSpec: 'Output the value of the k-th card.',
    samples: [{ input: '3\n7 1\n7 5\n10 8', output: '1\n2\n6' }],
  },
  {
    id: '1932E',
    contestId: 1932,
    index: 'E',
    name: 'Final Countdown',
    rating: 1600,
    difficulty: 'Expert',
    tags: ['implementation', 'math', 'number theory'],
    solvedCount: 14560,
    userAttempts: 0,
    status: 'unsolved',
    bookmarked: true,
    timeLimit: '2.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'A digital timer counts down from N to 0 one second at a time. Each digit change takes 1 unit of effort. Compute total digit changes.',
    inputSpec: 'Test cases with length n and large integer string without leading zeros.',
    outputSpec: 'Print the exact total number of digit transitions.',
    samples: [{ input: '2\n2\n42\n5\n12345', output: '46\n13715' }],
  },
  {
    id: '1873H',
    contestId: 1873,
    index: 'H',
    name: 'Mad City',
    rating: 1700,
    difficulty: 'Expert',
    tags: ['dfs and similar', 'graphs', 'shortest paths', 'trees'],
    solvedCount: 12190,
    userAttempts: 0,
    status: 'unsolved',
    bookmarked: false,
    timeLimit: '4.0 s',
    memoryLimit: '256 MB',
    statementPreview:
      'In a connected unicyclic graph of n vertices, Valeriu tries to evade Marcel forever. Determine if Valeriu can escape indefinitely.',
    inputSpec: 'Test cases with n, start vertices a, b, and n undirected edges.',
    outputSpec: 'Print YES if Valeriu can escape forever, else NO.',
    samples: [{ input: '1\n3 2 1\n2 1\n3 2\n1 3', output: 'NO' }],
  },
];

export const SAMPLE_SUBMISSIONS: SubmissionPreview[] = [
  {
    id: 289401221,
    contestId: 1850,
    problemId: '1850E',
    problemName: 'Cardboard for Pictures',
    language: 'GNU C++20 (64)',
    languageId: 'cpp20',
    verdict: 'OK',
    timeMs: 62,
    memoryKb: 1800,
    passedTestCount: 18,
    totalTestCount: 18,
    submittedAt: '2026-12-10 11:18 UTC',
    timestamp: '2h ago',
    sourceOrigin: 'forcecode_snapshot',
    isDemoData: true,
    sourceCode: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int t;
    cin >> t;
    while (t--) {
        int n;
        long long c;
        cin >> n >> c;
        vector<long long> s(n);
        for (int i = 0; i < n; i++) cin >> s[i];

        long long lo = 1, hi = 1e9, ans = 1;
        while (lo <= hi) {
            long long mid = lo + (hi - lo) / 2;
            __int128 sum = 0;
            for (long long x : s) {
                __int128 side = x + 2 * mid;
                sum += side * side;
                if (sum > c) break;
            }
            if (sum <= c) {
                ans = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        cout << ans << '\\n';
    }
    return 0;
}
`,
  },
  {
    id: 289389014,
    contestId: 1742,
    problemId: '1742E',
    problemName: 'Scuza',
    language: 'GNU C++20 (64)',
    languageId: 'cpp20',
    verdict: 'TIME_LIMIT_EXCEEDED',
    timeMs: 3000,
    memoryKb: 4200,
    passedTestCount: 7,
    submittedAt: '2026-12-10 08:05 UTC',
    timestamp: '5h ago',
    sourceOrigin: 'codeforces_historical',
    isDemoData: true,
    sourceCode: null,
  },
  {
    id: 289310440,
    contestId: 1692,
    problemId: '1692G',
    problemName: '2^Sort',
    language: 'Python 3',
    languageId: 'python3',
    verdict: 'OK',
    timeMs: 187,
    memoryKb: 9400,
    passedTestCount: 24,
    totalTestCount: 24,
    submittedAt: '2026-12-09 14:40 UTC',
    timestamp: '1d ago',
    sourceOrigin: 'forcecode_snapshot',
    isDemoData: true,
    sourceCode: `import sys

def solve() -> None:
    data = list(map(int, sys.stdin.read().split()))
    idx = 0
    t = data[idx]
    idx += 1
    out = []
    for _ in range(t):
        n = data[idx]
        k = data[idx + 1]
        idx += 2
        a = data[idx:idx + n]
        idx += n

        run = 1
        ans = 0
        for i in range(1, n):
            if a[i - 1] < 2 * a[i]:
                run += 1
            else:
                run = 1
            if run >= k + 1:
                ans += 1
        out.append(str(ans))
    print("\\n".join(out))

if __name__ == "__main__":
    solve()
`,
  },
  {
    id: 289220198,
    contestId: 1926,
    problemId: '1926E',
    problemName: 'Vlad and an Odd Ordering',
    language: 'GNU C++20 (64)',
    languageId: 'cpp20',
    verdict: 'WRONG_ANSWER',
    timeMs: 31,
    memoryKb: 256,
    passedTestCount: 3,
    submittedAt: '2026-12-08 19:22 UTC',
    timestamp: '2d ago',
    sourceOrigin: 'codeforces_historical',
    isDemoData: true,
    sourceCode: null,
  },
];

export const SAMPLE_STUDY_PLANS: StudyPlanPreview[] = [
  {
    id: 'binary-search-ladder',
    title: 'Binary Search & Monotonicity',
    subtitle: 'Master search-on-answer and upper/lower bound patterns.',
    level: '1100 – 1500',
    problemCount: 16,
    solvedCount: 9,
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
    solvedCount: 6,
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
    solvedCount: 5,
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
    solvedCount: 19,
    estimatedHours: 6,
    topics: ['implementation', 'math', 'brute force'],
    problemIds: ['4A', '1850E'],
  },
];

// Deterministic 12-week (84-day) sample activity counts for Phase 1 heatmap preview
export const SAMPLE_HEATMAP_DAYS: { date: string; count: number }[] = Array.from(
  { length: 84 },
  (_, i) => {
    const d = new Date(2026, 11, 10);
    d.setDate(d.getDate() - (83 - i));
    const seed = (i * 17 + 7) % 11;
    const count = seed < 4 ? 0 : seed < 7 ? 1 : seed < 9 ? 2 : seed < 10 ? 4 : 6;
    return {
      date: d.toISOString().slice(0, 10),
      count,
    };
  },
);
