import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isTelegramMediaPath,
  sanitizeExternalUrl,
  sanitizeImageUrl,
} from '../src/utils/urlSafety.ts';

describe('urlSafety Telegram media & image validation', () => {
  it('accepts valid internal /api/media/telegram/:fileId paths', () => {
    const path = '/api/media/telegram/AgACAgIAAxkBAAIB_TelegramMedia_01';
    assert.equal(isTelegramMediaPath(path), true);
    assert.equal(sanitizeImageUrl(path), path);
  });

  it('rejects arbitrary relative URLs, data URLs, and unsafe schemes', () => {
    const badUrls = [
      '/admin',
      '/api/posts',
      '//evil.example.com/a.png',
      '/api/media/telegram/../../secret',
      '/api/media/telegram/AgACAgIAAxkB?foo=1',
      '/api/media/telegram/short',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'data:image/png;base64,iVBORw0KGgo=',
      'data:image/svg+xml;utf8,<svg></svg>',
    ];

    for (const url of badUrls) {
      assert.equal(isTelegramMediaPath(url), false, `expected false for ${url}`);
      assert.equal(sanitizeImageUrl(url), '', `expected empty string for ${url}`);
    }
  });

  it('accepts HTTPS replacement URLs for both image and external links', () => {
    const httpsUrl = 'https://cdn.example.com/cover.png';
    assert.equal(sanitizeImageUrl(httpsUrl), httpsUrl);
    assert.equal(sanitizeExternalUrl(httpsUrl), httpsUrl);
    assert.equal(sanitizeExternalUrl('/api/media/telegram/AgACAgIAAxkBAAIB_TelegramMedia_01'), '');
  });
});
