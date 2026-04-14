const REDIS = 'redis';
const enabled = !!process.env.REDIS_URL;

async function getClient() {
  if (!enabled) {
    return null;
  }

  if (globalThis[REDIS]) {
    return globalThis[REDIS];
  }

  const { UmamiRedisClient } = await import('@umami/redis-client');
  const redis = new UmamiRedisClient({ url: process.env.REDIS_URL });

  if (process.env.NODE_ENV !== 'production') {
    globalThis[REDIS] = redis;
  }

  return redis;
}

export default { enabled, getClient };
