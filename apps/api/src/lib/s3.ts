import fs from 'node:fs';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { PublicSiteManifestDTO } from '@portfolio/shared';

export interface S3Config {
  endpoint: string;
  region: string;
  privateBucket: string;
  publicBucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicMediaBaseUrl: string;
}

export function loadS3ConfigFromEnv(): S3Config {
  const endpoint = (
    process.env.AWS_ENDPOINT_URL_S3 ??
    process.env.S3_ENDPOINT ??
    'http://localhost:9000'
  ).replace(/\/$/, '');
  const privateBucket =
    process.env.S3_PRIVATE_BUCKET ?? process.env.S3_BUCKET ?? 'portfolio-private';
  const publicBucket =
    process.env.S3_PUBLIC_BUCKET ?? process.env.S3_BUCKET ?? 'portfolio-public';
  const defaultPublicBase = `${endpoint}/${publicBucket}`;

  return {
    endpoint,
    region: process.env.AWS_REGION ?? process.env.S3_REGION ?? 'auto',
    privateBucket,
    publicBucket,
    accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? process.env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? process.env.S3_SECRET_ACCESS_KEY ?? '',
    publicMediaBaseUrl: (process.env.PUBLIC_MEDIA_BASE_URL ?? defaultPublicBase).replace(/\/$/, ''),
  };
}

export class StorageClient {
  private readonly client: S3Client;
  private readonly privateBucket: string;
  private readonly publicBucket: string;
  private readonly publicMediaBaseUrl: string;

  constructor(config: S3Config = loadS3ConfigFromEnv(), clientOverride?: S3Client) {
    this.privateBucket = config.privateBucket;
    this.publicBucket = config.publicBucket;
    this.publicMediaBaseUrl = config.publicMediaBaseUrl;
    this.client =
      clientOverride ??
      new S3Client({
        endpoint: config.endpoint,
        region: config.region,
        forcePathStyle: true,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
  }

  private bucketForKey(objectKey: string): string {
    return objectKey.startsWith('public-media/') ? this.publicBucket : this.privateBucket;
  }

  public getPublicUrl(publicObjectKey: string): string {
    return `${this.publicMediaBaseUrl}/${publicObjectKey}`;
  }

  public async uploadFile(objectKey: string, filePath: string, contentType: string): Promise<void> {
    const stream = fs.createReadStream(filePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketForKey(objectKey),
        Key: objectKey,
        Body: stream,
        ContentType: contentType,
      })
    );
  }

  public async publishPublicManifest(manifest: PublicSiteManifestDTO): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.publicBucket,
        Key: 'public-media/public-projects.json',
        Body: JSON.stringify(manifest),
        ContentType: 'application/json; charset=utf-8',
        CacheControl: 'public, max-age=60, s-maxage=300',
      })
    );
  }

  public async createPresignedPutUrl(
    objectKey: string,
    contentType: string,
    contentLength: number
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucketForKey(objectKey),
      Key: objectKey,
      ContentType: contentType,
      ContentLength: contentLength,
    });
    return getSignedUrl(this.client, command, { expiresIn: 300 });
  }

  public async createPresignedGetUrl(objectKey: string, expiresInSeconds = 300): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketForKey(objectKey),
      Key: objectKey,
    });
    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  public async headObject(objectKey: string): Promise<{ exists: boolean; contentLength?: number }> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucketForKey(objectKey),
          Key: objectKey,
        })
      );
      return { exists: true, contentLength: res.ContentLength };
    } catch {
      return { exists: false };
    }
  }

  public async copyObject(sourceKey: string, destinationKey: string): Promise<void> {
    const sourceBucket = this.bucketForKey(sourceKey);
    const destBucket = this.bucketForKey(destinationKey);
    await this.client.send(
      new CopyObjectCommand({
        Bucket: destBucket,
        CopySource: `${sourceBucket}/${sourceKey}`,
        Key: destinationKey,
      })
    );
  }

  public async deleteObject(objectKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketForKey(objectKey),
        Key: objectKey,
      })
    );
  }

  public async deletePrefix(prefix: string): Promise<void> {
    const bucket = this.bucketForKey(prefix);
    let continuationToken: string | undefined;
    do {
      const list = await this.client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        })
      );
      const objects = (list.Contents ?? [])
        .map((item) => item.Key)
        .filter((key): key is string => Boolean(key))
        .map((Key) => ({ Key }));
      if (objects.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: objects },
          })
        );
      }
      continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
    } while (continuationToken);
  }
}
