export default {
  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(),
      });
    }

    if (url.pathname !== '/api/luogu') {
      return jsonResponse({ error: 'not found' }, 404);
    }

    const uid = (url.searchParams.get('uid') || '').trim();
    if (!uid) {
      return jsonResponse({ error: 'missing uid' }, 400);
    }

    const target = `https://www.luogu.com.cn/user/${encodeURIComponent(uid)}/practice?_contentOnly=1`;

    let html;
    try {
      const response = await fetch(target, {
        headers: {
          'User-Agent': 'Luogu-Rating-Predictor-Worker/1.0',
          Accept: 'text/html,application/xhtml+xml,application/json',
        },
      });
      html = await response.text();
      if (!response.ok) {
        return jsonResponse({ error: `upstream HTTP ${response.status}` }, 502);
      }
    } catch (error) {
      return jsonResponse({ error: error.message || String(error) }, 502);
    }

    const match = html.match(/<script\s+id="lentille-context"\s+type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) {
      return jsonResponse({ error: 'lentille-context not found' }, 502);
    }

    let payload;
    try {
      payload = JSON.parse(match[1]);
    } catch (error) {
      return jsonResponse({ error: `failed to parse upstream JSON: ${error.message || error}` }, 502);
    }

    const data = payload.data || {};
    const user = data.user || {};
    const passed = Array.isArray(data.passed) ? data.passed : [];

    const problems = passed.map((problem) => ({
      pid: problem.pid || '',
      title: problem.title || '',
      difficulty: Number.isFinite(Number(problem.difficulty)) ? Number(problem.difficulty) : 1,
      type: problem.type || '',
    }));

    return jsonResponse({
      user: user.name || user.nick || `uid_${uid}`,
      problems,
      privacy: Boolean(data.privacy),
      count: problems.length,
    });
  },
};

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: corsHeaders(),
  });
}
