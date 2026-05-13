/**
 * CloudVault Backend Helper
 * 
 * This file provides server-side endpoints for secure R2 operations.
 * Deploy this as a Cloudflare Worker or Node.js server.
 * 
 * For Cloudflare Workers, create a worker.js with this code.
 */

// Cloudflare Worker Configuration
export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Generate presigned upload URL
      if (path === '/api/upload-url' && request.method === 'POST') {
        const { filename, contentType } = await request.json();
        
        if (!filename || !contentType) {
          return jsonResponse({ error: 'Filename and contentType required' }, 400);
        }

        const { PutObjectCommand } = await import('@aws-sdk/client-s3');
        const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
        
        const s3Client = new S3Client({
          region: 'auto',
          endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          credentials: {
            accessKeyId: env.R2_ACCESS_KEY_ID,
            secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          },
        });

        const uniqueKey = `${Date.now()}_${filename}`;
        const command = new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: uniqueKey,
          ContentType: contentType,
        });

        const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

        return jsonResponse({
          success: true,
          uploadUrl,
          key: uniqueKey,
          publicUrl: `https://${env.R2_BUCKET_NAME}.${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${uniqueKey}`,
        });
      }

      // Generate presigned download URL
      if (path === '/api/download-url' && request.method === 'POST') {
        const { key } = await request.json();
        
        if (!key) {
          return jsonResponse({ error: 'Key required' }, 400);
        }

        const { GetObjectCommand } = await import('@aws-sdk/client-s3');
        const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
        
        const s3Client = new S3Client({
          region: 'auto',
          endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          credentials: {
            accessKeyId: env.R2_ACCESS_KEY_ID,
            secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          },
        });

        const command = new GetObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        });

        const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

        return jsonResponse({
          success: true,
          downloadUrl,
        });
      }

      // List all files in bucket
      if (path === '/api/files' && request.method === 'GET') {
        const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
        
        const s3Client = new S3Client({
          region: 'auto',
          endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          credentials: {
            accessKeyId: env.R2_ACCESS_KEY_ID,
            secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          },
        });

        const command = new ListObjectsV2Command({
          Bucket: env.R2_BUCKET_NAME,
          MaxKeys: 1000,
        });

        const response = await s3Client.send(command);

        const files = response.Contents?.map(obj => ({
          key: obj.Key,
          size: obj.Size,
          lastModified: obj.LastModified,
          publicUrl: `https://${env.R2_BUCKET_NAME}.${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${obj.Key}`,
        })) || [];

        return jsonResponse({
          success: true,
          files,
        });
      }

      // Delete file
      if (path === '/api/files' && request.method === 'DELETE') {
        const { key } = await request.json();
        
        if (!key) {
          return jsonResponse({ error: 'Key required' }, 400);
        }

        const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
        
        const s3Client = new S3Client({
          region: 'auto',
          endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
          credentials: {
            accessKeyId: env.R2_ACCESS_KEY_ID,
            secretAccessKey: env.R2_SECRET_ACCESS_KEY,
          },
        });

        const command = new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        });

        await s3Client.send(command);

        return jsonResponse({
          success: true,
          message: 'File deleted',
        });
      }

      return jsonResponse({ error: 'Not found' }, 404);
    } catch (error) {
      console.error('Error:', error);
      return jsonResponse({ error: error.message }, 500);
    }
  },
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

// S3 Client import for Cloudflare Workers
async function importS3Client() {
  return {
    S3Client: class S3Client {
      constructor(config) {
        this.config = config;
      }
      
      async send(command) {
        // Implementation depends on your environment
        // This is a placeholder - use actual AWS SDK in production
      }
    },
    PutObjectCommand: class PutObjectCommand {},
    GetObjectCommand: class GetObjectCommand {},
    DeleteObjectCommand: class DeleteObjectCommand {},
    ListObjectsV2Command: class ListObjectsV2Command {},
  };
}
