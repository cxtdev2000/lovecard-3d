import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

/**
 * One DynamoDB table (on-demand billing, so no monthly cap that could lock the guest book):
 *   pk "reply"    / sk "rsvp/<time>-<id>.json"  one RSVP + wish; sk sorts by time
 *   pk "settings" / sk "current"                card overrides edited on /manage
 *   pk "invite"   / sk "<guest name>"           one named link made on /invite, shared by every device
 * Vercel reserves the AWS_* env names, so the credentials live in DDB_*.
 */

const env = (key: string) => (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[key];

export const TABLE = env("DDB_TABLE") ?? "lovecard-wedding";

export const db = DynamoDBDocumentClient.from(
  new DynamoDBClient({
    region: env("DDB_REGION") ?? "ap-southeast-1",
    credentials: { accessKeyId: env("DDB_ACCESS_KEY_ID") ?? "", secretAccessKey: env("DDB_SECRET_ACCESS_KEY") ?? "" },
  }),
  { marshallOptions: { removeUndefinedValues: true } },
);
