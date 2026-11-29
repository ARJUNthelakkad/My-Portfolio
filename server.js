import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const DEFAULT_GITHUB_USERNAME = 'ARJUNthelakkad';
const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const CACHE_TTL_MS = 10 * 60 * 1000;
const MIN_REFRESH_INTERVAL_MS = 30 * 1000;
const MAX_CACHE_ENTRIES = 24;

const githubCache = new Map();

app.disable('x-powered-by');

function getConfiguredUsername() {
  const raw = (process.env.GITHUB_USERNAME || DEFAULT_GITHUB_USERNAME).trim();
  return GITHUB_USERNAME_RE.test(raw) ? raw : DEFAULT_GITHUB_USERNAME;
}

function isSafeGithubUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com';
  } catch {
    return false;
  }
}

function getGithubApiHeaders(includeAuth = true) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'arjun-t-portfolio',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = includeAuth ? process.env.GITHUB_TOKEN?.trim() : '';
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGithubJson(apiPath) {
  const url = `https://api.github.com${apiPath}`;
  let response = await fetch(url, {
    headers: getGithubApiHeaders(true),
    signal: AbortSignal.timeout(8000),
  });

  if (response.status === 401 && process.env.GITHUB_TOKEN?.trim()) {
    response = await fetch(url, {
      headers: getGithubApiHeaders(false),
      signal: AbortSignal.timeout(8000),
    });
  }

  if (!response.ok) {
    const err = new Error(`GitHub API responded with status ${response.status}`);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

function parseContributionCount(tooltipText, fallbackLevel) {
  if (!tooltipText) return fallbackLevel > 0 ? fallbackLevel : 0;
  const trimmed = tooltipText.trim();
  if (/^no contributions/i.test(trimmed)) return 0;
  const match = trimmed.match(/^(\d[\d,]*)\s+contribution/i);
  if (match) {
    return Number.parseInt(match[1].replace(/,/g, ''), 10) || 0;
  }
  return fallbackLevel > 0 ? fallbackLevel : 0;
}

function parseContributionsHtml(html) {
  const totalMatch = html.match(/<h2[^>]*id="js-contribution-activity-description"[^>]*>([\s\S]*?)<\/h2>/i);
  let totalFromHeading = null;
  if (totalMatch) {
    const cleaned = totalMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const numMatch = cleaned.match(/(\d[\d,]*)\s+contribution/i);
    if (numMatch) {
      totalFromHeading = Number.parseInt(numMatch[1].replace(/,/g, ''), 10);
    }
  }

  const tooltipById = new Map();
  const tooltipRe = /<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g;
  for (const match of html.matchAll(tooltipRe)) {
    tooltipById.set(match[1], match[2].trim());
  }

  const days = [];
  const cellRe = /<td\b[^>]*class="[^"]*ContributionCalendar-day[^"]*"[^>]*>/g;
  for (const match of html.matchAll(cellRe)) {
    const tag = match[0];
    const dateMatch = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/);
    const levelMatch = tag.match(/data-level="([0-4])"/);
    if (!dateMatch || !levelMatch) continue;

    const idMatch = tag.match(/id="([^"]+)"/);
    const date = dateMatch[1];
    const level = Number.parseInt(levelMatch[1], 10);
    const tooltip = idMatch ? tooltipById.get(idMatch[1]) : undefined;
    const count = parseContributionCount(tooltip, level);

    days.push({ date, level, count });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));

  let summedCount = 0;
  let activeDays = 0;
  let maxDay = { count: 0, date: null };
  let longestStreak = 0;
  let currentStreak = 0;

  for (const day of days) {
    summedCount += day.count;
    if (day.count > 0) {
      activeDays += 1;
      currentStreak += 1;
      if (currentStreak > longestStreak) longestStreak = currentStreak;
      if (day.count > maxDay.count) {
        maxDay = { count: day.count, date: day.date };
      }
    } else {
      currentStreak = 0;
    }
  }

  const total = totalFromHeading !== null ? totalFromHeading : summedCount;

  return {
    total,
    activeDays,
    longestStreak,
    maxDay,
    days,
  };
}

async function fetchContributions(username, year) {
  const encodedUser = encodeURIComponent(username);
  const query = year === 'last' ? '' : `?from=${year}-01-01&to=${year}-12-31`;
  const url = `https://github.com/users/${encodedUser}/contributions${query}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'text/html',
      'User-Agent': 'arjun-t-portfolio',
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const err = new Error(`GitHub contributions responded with status ${response.status}`);
    err.status = response.status;
    throw err;
  }

  const html = await response.text();
  return parseContributionsHtml(html);
}

function buildAvailableYears(createdAt) {
  const currentYear = new Date().getUTCFullYear();
  const parsedCreatedYear = createdAt ? new Date(createdAt).getUTCFullYear() : currentYear - 2;
  const startYear = Number.isFinite(parsedCreatedYear)
    ? Math.max(2008, Math.min(parsedCreatedYear, currentYear))
    : currentYear - 2;

  const years = ['last'];
  for (let y = currentYear; y >= startYear && years.length < 5; y -= 1) {
    years.push(String(y));
  }
  return years;
}

function cacheSet(key, value) {
  if (githubCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = githubCache.keys().next().value;
    if (oldestKey) githubCache.delete(oldestKey);
  }
  githubCache.set(key, value);
}

async function loadGithubProfileAndRepos(username) {
  const encodedUser = encodeURIComponent(username);
  const [profile, rawRepos] = await Promise.all([
    fetchGithubJson(`/users/${encodedUser}`),
    fetchGithubJson(`/users/${encodedUser}/repos?sort=pushed&direction=desc&per_page=6&type=owner`),
  ]);

  const reposList = Array.isArray(rawRepos) ? rawRepos : [];

  const [commitResults, languageResults] = await Promise.all([
    Promise.allSettled(
      reposList.slice(0, 4).map(async (repo) => {
        const repoName = typeof repo.name === 'string' ? repo.name : '';
        if (!repoName) return { repoName: '', commits: [] };
        const commits = await fetchGithubJson(
          `/repos/${encodedUser}/${encodeURIComponent(repoName)}/commits?per_page=4`,
        );
        return {
          repoName,
          commits: Array.isArray(commits) ? commits : [],
        };
      }),
    ),
    Promise.allSettled(
      reposList.slice(0, 6).map(async (repo) => {
        const repoName = typeof repo.name === 'string' ? repo.name : '';
        if (!repoName) return { repoName: '', languages: {} };
        const languages = await fetchGithubJson(
          `/repos/${encodedUser}/${encodeURIComponent(repoName)}/languages`,
        );
        return {
          repoName,
          languages: languages && typeof languages === 'object' ? languages : {},
        };
      }),
    ),
  ]);

  const languageMap = new Map();
  let hasByteBreakdown = false;

  for (const result of languageResults) {
    if (result.status !== 'fulfilled') continue;
    const entries = Object.entries(result.value.languages || {});
    for (const [langName, rawBytes] of entries) {
      const bytes = Number(rawBytes);
      if (!langName || !Number.isFinite(bytes) || bytes <= 0) continue;
      hasByteBreakdown = true;
      const existing = languageMap.get(langName) || { name: langName, bytes: 0, repos: 0 };
      existing.bytes += bytes;
      existing.repos += 1;
      languageMap.set(langName, existing);
    }
  }

  if (!hasByteBreakdown) {
    for (const repo of reposList) {
      if (typeof repo.language !== 'string' || !repo.language) continue;
      const existing = languageMap.get(repo.language) || { name: repo.language, bytes: 0, repos: 0 };
      existing.bytes += 1;
      existing.repos += 1;
      languageMap.set(repo.language, existing);
    }
  }

  const sortedLanguages = Array.from(languageMap.values()).sort((a, b) => b.bytes - a.bytes);
  const totalLangBytes = sortedLanguages.reduce((sum, item) => sum + item.bytes, 0);
  const topLanguages = sortedLanguages.slice(0, 6);
  const remainingLanguages = sortedLanguages.slice(6);

  if (remainingLanguages.length > 0) {
    topLanguages.push({
      name: 'Other',
      bytes: remainingLanguages.reduce((sum, item) => sum + item.bytes, 0),
      repos: remainingLanguages.reduce((sum, item) => sum + item.repos, 0),
    });
  }

  const languages = topLanguages.map((item) => ({
    name: item.name,
    bytes: item.bytes,
    repos: item.repos,
    percent: totalLangBytes > 0 ? Number(((item.bytes / totalLangBytes) * 100).toFixed(1)) : 0,
  }));

  const commitsByRepo = new Map();
  const recentCommits = [];

  for (const result of commitResults) {
    if (result.status !== 'fulfilled') continue;
    const { repoName, commits } = result.value;
    if (!repoName) continue;

    const normalizedCommits = commits
      .map((item) => {
        const message = typeof item?.commit?.message === 'string'
          ? item.commit.message.split('\n')[0].trim()
          : '';
        const date = item?.commit?.author?.date || item?.commit?.committer?.date || null;
        const sha = typeof item?.sha === 'string' ? item.sha.slice(0, 7) : '';
        const url = isSafeGithubUrl(item?.html_url)
          ? item.html_url
          : `https://github.com/${encodedUser}/${encodeURIComponent(repoName)}`;

        return {
          repo: repoName,
          sha,
          message: message || 'Commit pushed',
          date,
          url,
        };
      })
      .filter((c) => c.sha);

    if (normalizedCommits.length > 0) {
      commitsByRepo.set(repoName, normalizedCommits[0]);
      recentCommits.push(...normalizedCommits);
    }
  }

  recentCommits.sort((a, b) => {
    const timeA = a.date ? Date.parse(a.date) : 0;
    const timeB = b.date ? Date.parse(b.date) : 0;
    return timeB - timeA;
  });

  const repositories = reposList.map((repo) => {
    const name = typeof repo.name === 'string' ? repo.name : 'repository';
    const latestCommit = commitsByRepo.get(name) || null;
    const htmlUrl = isSafeGithubUrl(repo.html_url)
      ? repo.html_url
      : `https://github.com/${encodedUser}/${encodeURIComponent(name)}`;

    return {
      name,
      description: typeof repo.description === 'string' ? repo.description.trim() : null,
      language: typeof repo.language === 'string' ? repo.language : null,
      stars: Number(repo.stargazers_count) || 0,
      forks: Number(repo.forks_count) || 0,
      pushedAt: typeof repo.pushed_at === 'string' ? repo.pushed_at : null,
      url: htmlUrl,
      latestCommit,
    };
  });

  const profileUrl = isSafeGithubUrl(profile?.html_url)
    ? profile.html_url
    : `https://github.com/${encodedUser}`;

  return {
    profile: {
      login: typeof profile?.login === 'string' ? profile.login : username,
      name: typeof profile?.name === 'string' ? profile.name : null,
      publicRepos: Number(profile?.public_repos) || repositories.length,
      followers: Number(profile?.followers) || 0,
      following: Number(profile?.following) || 0,
      createdAt: typeof profile?.created_at === 'string' ? profile.created_at : null,
      url: profileUrl,
    },
    repositories,
    recentCommits: recentCommits.slice(0, 6),
    languages,
    availableYears: buildAvailableYears(profile?.created_at),
  };
}

function validateYearParam(rawYear) {
  if (!rawYear || rawYear === 'auto') return 'auto';
  if (rawYear === 'last') return 'last';
  if (!/^\d{4}$/.test(rawYear)) return null;
  const numeric = Number.parseInt(rawYear, 10);
  const currentYear = new Date().getUTCFullYear();
  if (numeric < 2008 || numeric > currentYear) return null;
  return String(numeric);
}

app.get('/api/github', async (req, res) => {
  const configuredUsername = getConfiguredUsername();
  const rawYear = typeof req.query.year === 'string' ? req.query.year.trim() : 'auto';
  const requestedYear = validateYearParam(rawYear);

  if (!requestedYear) {
    return res.status(400).json({ error: 'Invalid year parameter.' });
  }

  const forceRefresh = req.query.refresh === '1';
  const cacheKey = `${configuredUsername}:${requestedYear}`;
  const now = Date.now();
  const cached = githubCache.get(cacheKey);

  if (cached && (!forceRefresh || now - cached.fetchedAt < MIN_REFRESH_INTERVAL_MS)) {
    if (now - cached.fetchedAt < CACHE_TTL_MS) {
      res.set('Cache-Control', 'public, max-age=120');
      return res.json(cached.payload);
    }
  }

  try {
    let activeUsername = configuredUsername;
    const baseCacheKey = `${configuredUsername}:__base__`;
    const cachedBase = githubCache.get(baseCacheKey);
    let baseData;

    if (
      cachedBase &&
      (!forceRefresh || now - cachedBase.fetchedAt < MIN_REFRESH_INTERVAL_MS) &&
      now - cachedBase.fetchedAt < CACHE_TTL_MS
    ) {
      baseData = cachedBase.payload;
      activeUsername = baseData.profile?.login || configuredUsername;
    } else {
      try {
        baseData = await loadGithubProfileAndRepos(activeUsername);
      } catch (lookupErr) {
        if (
          lookupErr?.status === 404 &&
          activeUsername.toLowerCase() !== DEFAULT_GITHUB_USERNAME.toLowerCase()
        ) {
          activeUsername = DEFAULT_GITHUB_USERNAME;
          baseData = await loadGithubProfileAndRepos(activeUsername);
        } else {
          throw lookupErr;
        }
      }
      activeUsername = baseData.profile?.login || activeUsername;
      cacheSet(baseCacheKey, { fetchedAt: now, payload: baseData });
    }

    const emptyContributions = {
      total: 0,
      activeDays: 0,
      longestStreak: 0,
      maxDay: { count: 0, date: null },
      days: [],
    };

    let selectedYear = requestedYear === 'auto' ? 'last' : requestedYear;
    let contributions;
    try {
      contributions = await fetchContributions(activeUsername, selectedYear);
    } catch {
      contributions = emptyContributions;
    }

    if (requestedYear === 'auto' && contributions.total === 0) {
      const candidateYears = baseData.availableYears.filter((y) => y !== 'last').slice(0, 3);
      for (const candidate of candidateYears) {
        try {
          const alt = await fetchContributions(activeUsername, candidate);
          if (alt.total > 0) {
            selectedYear = candidate;
            contributions = alt;
            break;
          }
        } catch {
          // Continue checking remaining years
        }
      }
    }

    const totalStars = baseData.repositories.reduce((sum, repo) => sum + repo.stars, 0);

    const payload = {
      profile: baseData.profile,
      selectedYear,
      availableYears: baseData.availableYears,
      stats: {
        contributions: contributions.total,
        publicRepos: baseData.profile.publicRepos,
        activeDays: contributions.activeDays,
        longestStreak: contributions.longestStreak,
        maxDay: contributions.maxDay,
        totalStars,
      },
      calendar: contributions.days,
      languages: baseData.languages,
      repositories: baseData.repositories,
      recentCommits: baseData.recentCommits,
      fetchedAt: new Date(now).toISOString(),
    };

    cacheSet(cacheKey, { fetchedAt: now, payload });
    if (requestedYear === 'auto') {
      cacheSet(`${configuredUsername}:${selectedYear}`, { fetchedAt: now, payload });
    }

    res.set('Cache-Control', 'public, max-age=120');
    return res.json(payload);
  } catch (error) {
    console.error('[GitHub API] Failed to load activity:', error?.message || 'Unknown error');
    if (cached?.payload) {
      res.set('Cache-Control', 'public, max-age=60');
      return res.json(cached.payload);
    }
    const status = error?.status === 403 ? 429 : 502;
    const message =
      status === 429
        ? 'GitHub rate limit reached. Try refreshing again shortly.'
        : 'Unable to reach GitHub right now.';
    return res.status(status).json({ error: message });
  }
});

app.use('/images', express.static(path.join(__dirname, 'images')));

app.get('/dist/github-lang-chart.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'github-lang-chart.js'));
});

app.get('/styles.css', (_req, res) => {
  res.sendFile(path.join(__dirname, 'styles.css'));
});

app.get('/main.js', (_req, res) => {
  res.sendFile(path.join(__dirname, 'main.js'));
});

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  return res.status(404).end();
});

app.listen(PORT, HOST, () => {
  console.log(`Portfolio server running at http://${HOST}:${PORT}`);
});
