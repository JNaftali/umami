export const PRISMA = 'prisma';
export const CLICKHOUSE = 'clickhouse';
export const KAFKA = 'kafka';
export const KAFKA_PRODUCER = 'kafka-producer';

// Fixes issue with converting bigint values
(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};

export async function runQuery(queries: any) {
  if (process.env.CLICKHOUSE_URL) {
    if (queries[KAFKA]) return queries[KAFKA]();
    return queries[CLICKHOUSE]();
  }

  return queries[PRISMA]();
}

export function notImplemented() {
  throw new Error('Not implemented.');
}
