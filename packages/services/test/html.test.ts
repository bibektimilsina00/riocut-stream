import { describe, expect, it } from 'vitest';
import { sanitizePostHtml } from '../src/html';

describe('sanitizePostHtml', () => {
    it('removes scripts, handlers and javascript: links', () => {
        const out = sanitizePostHtml('<p onclick="x()">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src=x onerror="alert(1)">');
        expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
        expect(out).toContain('<p>Hi</p>');
    });
    it('keeps editor output: classes, tables, YouTube embeds', () => {
        const yt = '<iframe src="https://www.youtube.com/embed/abc" class="w-full" allowfullscreen></iframe>';
        const out = sanitizePostHtml(`<table class="w-full"><tr><td class="px-4">a</td></tr></table>${yt}`);
        expect(out).toContain('class="px-4"');
        expect(out).toContain('youtube.com/embed/abc');
    });
    it('drops iframes from other hosts', () => {
        expect(sanitizePostHtml('<iframe src="https://evil.example/x"></iframe>')).not.toContain('evil.example');
    });
    it('makes external links safe', () => {
        expect(sanitizePostHtml('<a href="https://example.com">x</a>')).toContain('rel="noopener noreferrer nofollow"');
        expect(sanitizePostHtml('<a href="https://riocut.com/movie/1">x</a>')).not.toContain('nofollow');
    });
});
