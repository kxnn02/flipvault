import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { validateProofUpload } from "@/lib/domain/storage-validation";

export interface PresignedPutRequest {
  storageKey: string;
  mimeType: string;
  fileSizeBytes: number;
}

export interface StorageProvider {
  createPresignedPutUrl(req: PresignedPutRequest): Promise<string>;
  createPresignedGetUrl(storageKey: string): Promise<string>;
  deleteObject(storageKey: string): Promise<void>;
}

export interface InMemoryStorageProvider extends StorageProvider {
  putCalls: PresignedPutRequest[];
  getCalls: string[];
  deletedKeys: string[];
}

export function createInMemoryStorageProvider(): InMemoryStorageProvider {
  const putCalls: PresignedPutRequest[] = [];
  const getCalls: string[] = [];
  const deletedKeys: string[] = [];

  return {
    putCalls,
    getCalls,
    deletedKeys,
    async createPresignedPutUrl(req) {
      const check = validateProofUpload({
        mimeType: req.mimeType,
        fileSizeBytes: req.fileSizeBytes,
      });
      if (!check.ok) {
        throw new Error(check.error);
      }
      putCalls.push(req);
      return `https://fake-s3.local/put/${encodeURIComponent(req.storageKey)}`;
    },
    async createPresignedGetUrl(storageKey) {
      getCalls.push(storageKey);
      return `https://fake-s3.local/get/${encodeURIComponent(storageKey)}`;
    },
    async deleteObject(storageKey) {
      deletedKeys.push(storageKey);
    },
  };
}

export interface NeonS3Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function isS3Configured(): boolean {
  return Boolean(
    process.env.NEON_S3_ENDPOINT?.trim() &&
      process.env.NEON_S3_BUCKET?.trim() &&
      process.env.NEON_S3_ACCESS_KEY_ID?.trim() &&
      process.env.NEON_S3_SECRET_ACCESS_KEY?.trim()
  );
}

export function createNeonS3StorageProvider(
  config: NeonS3Config
): StorageProvider {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region || "auto",
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  return {
    async createPresignedPutUrl(req) {
      const check = validateProofUpload({
        mimeType: req.mimeType,
        fileSizeBytes: req.fileSizeBytes,
      });
      if (!check.ok) {
        throw new Error(check.error);
      }
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: req.storageKey,
        ContentType: req.mimeType,
        ContentLength: req.fileSizeBytes,
      });
      return getSignedUrl(client, command, { expiresIn: 300 });
    },
    async createPresignedGetUrl(storageKey) {
      const command = new GetObjectCommand({
        Bucket: config.bucket,
        Key: storageKey,
      });
      return getSignedUrl(client, command, { expiresIn: 900 });
    },
    async deleteObject(storageKey) {
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: storageKey,
        })
      );
    },
  };
}

let cachedS3Provider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (cachedS3Provider) return cachedS3Provider;
  if (!isS3Configured()) {
    throw new Error("Neon S3 storage environment variables are not configured.");
  }
  cachedS3Provider = createNeonS3StorageProvider({
    endpoint: process.env.NEON_S3_ENDPOINT!.trim(),
    region: process.env.NEON_S3_REGION?.trim() || "auto",
    bucket: process.env.NEON_S3_BUCKET!.trim(),
    accessKeyId: process.env.NEON_S3_ACCESS_KEY_ID!.trim(),
    secretAccessKey: process.env.NEON_S3_SECRET_ACCESS_KEY!.trim(),
  });
  return cachedS3Provider;
}
