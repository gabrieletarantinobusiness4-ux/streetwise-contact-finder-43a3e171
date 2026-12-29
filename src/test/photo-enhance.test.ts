import { describe, expect, it, vi } from 'vitest';
import {
  buildEnhancePrompt,
  enhanceBusinessPhotos,
  enhanceSinglePhoto,
  isSafePhotoUrl,
} from '@/lib/photo-enhance.server';

const business = { name: 'Da Mario', category: 'Ristoranti & Pizzerie', city: 'Palermo' };
const validDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('AI photo enhancement', () => {
  it('blocks non-HTTPS and private network URLs while allowing public HTTPS and inline images', () => {
    expect(isSafePhotoUrl('https://lh3.googleusercontent.com/p/photo.jpg')).toBe(true);
    expect(isSafePhotoUrl(validDataUri)).toBe(true);
    expect(isSafePhotoUrl('http://example.com/photo.jpg')).toBe(false);
    expect(isSafePhotoUrl('https://localhost/photo.jpg')).toBe(false);
    expect(isSafePhotoUrl('https://127.0.0.1/photo.jpg')).toBe(false);
    expect(isSafePhotoUrl('https://169.254.169.254/latest')).toBe(false);
  });

  it('builds a faithful prompt that forbids inventing elements or watermarks', () => {
    const prompt = buildEnhancePrompt(business);
    expect(prompt).toContain('Da Mario');
    expect(prompt).toContain('Ristoranti & Pizzerie');
    expect(prompt).toContain('Palermo');
    expect(prompt).toContain('Non inventare');
  });

  it('reuses cached enhanced photos from storage without calling the AI model again', async () => {
    const editor = vi.fn();
    const upload = vi.fn();
    const result = await enhanceSinglePhoto('https://example.com/real.jpg', business, {
      editor,
      storage: {
        exists: async () => true,
        upload,
        signedUrl: async (path) => `https://cdn.example.com/${path}`,
      },
    });
    expect(result.enhanced).toBe(true);
    expect(result.url).toContain('https://cdn.example.com/enhanced/');
    expect(editor).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('enhances a real photo, uploads WebP to storage, and returns its signed URL', async () => {
    const upload = vi.fn(async () => {});
    const editor = vi.fn(async () => ({
      created: 1,
      data: [{ b64_json: Buffer.from('webp-bytes').toString('base64') }],
    })) as never;
    const result = await enhanceBusinessPhotos([validDataUri], business, {
      editor,
      storage: {
        exists: async () => false,
        upload,
        signedUrl: async (path) => `https://cdn.example.com/${path}`,
      },
    });
    expect(result.enhanced).toBe(1);
    expect(result.photos[0]).toMatch(/^https:\/\/cdn\.example\.com\/enhanced\/[a-f0-9]+\.webp$/);
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('uses OpenRouter for image enhancement when a server key is configured', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'server-test-key');
    const NativeBlob = globalThis.Blob;
    class TestBlob extends NativeBlob {
      override async arrayBuffer() {
        return new Uint8Array([1, 2, 3]).buffer;
      }
    }
    vi.stubGlobal('Blob', TestBlob);
    const image = 'data:image/png;base64,d2VicA==';
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      choices: [{ message: { content: '', images: [{ image_url: { url: image } }] } }],
    })));
    const upload = vi.fn(async (_path: string, _bytes: Uint8Array, _contentType: string) => {});

    try {
      const result = await enhanceSinglePhoto(validDataUri, business, {
        storage: {
          exists: async () => false,
          upload,
          signedUrl: async (path) => `https://cdn.example.com/${path}`,
        },
      });
      expect(result.enhanced).toBe(true);
      expect(upload.mock.calls[0]?.[0]).toMatch(/\.png$/);
      expect(upload.mock.calls[0]?.[2]).toBe('image/png');
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it('falls back to the original photo if AI enhancement fails', async () => {
    const result = await enhanceBusinessPhotos(['https://example.com/real.jpg'], business, {
      fetcher: (async () => new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      })) as typeof fetch,
      editor: (async () => {
        throw new Error('AI unavailable');
      }) as never,
      storage: {
        exists: async () => false,
        upload: async () => {},
        signedUrl: async (p) => p,
      },
    });
    expect(result).toEqual({ photos: ['https://example.com/real.jpg'], enhanced: 0 });
  });
});
