const forecastUrl = 'https://api.open-meteo.com/v1/forecast';
const forecastParams = [
  'latitude', 'longitude', 'hourly', 'wind_speed_unit', 'precipitation_unit',
  'forecast_days', 'timezone',
];

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    if (incoming.pathname !== '/v1/forecast') return new Response(null, { status: 404 });
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    }
    if (!env.AEROVANE_FORECAST_WORKER_TOKEN ||
        request.headers.get('Authorization') !== `Bearer ${env.AEROVANE_FORECAST_WORKER_TOKEN}`) {
      return new Response(null, { status: 401 });
    }

    const upstreamUrl = new URL(forecastUrl);
    for (const name of forecastParams) {
      const value = incoming.searchParams.get(name);
      if (!value) return new Response(`Missing ${name}`, { status: 400 });
      upstreamUrl.searchParams.set(name, value);
    }
    const upstream = await fetch(upstreamUrl, { redirect: 'manual' });
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of ['Content-Type', 'Retry-After']) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
