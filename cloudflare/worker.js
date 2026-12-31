// Optional Cloudflare Worker for Gemini v3.1
// Serves public config from Worker env vars (never hardcode secrets here).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (url.pathname === '/api/health') {
      return Response.json(
        {
          ok: true,
          app: 'gemini-schedule',
          version: env.APP_VERSION || '3.1.0',
          supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY)
        },
        { headers: cors }
      );
    }

    if (url.pathname === '/api/config') {
      return Response.json(
        {
          supabaseUrl: env.SUPABASE_URL || '',
          supabaseAnonKey: env.SUPABASE_ANON_KEY || ''
        },
        { headers: { ...cors, 'Cache-Control': 'public, max-age=300' } }
      );
    }

    return Response.json({ error: 'Not found' }, { status: 404, headers: cors });
  }
};
