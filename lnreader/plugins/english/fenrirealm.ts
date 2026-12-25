import { fetchApi } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { load as loadCheerio } from 'cheerio';
import { NovelStatus } from '@libs/novelStatus';
import { assertNoChallenge, checkResponse } from '@libs/pluginError';

// Plugin LNReader orisinal untuk halaman publik fenrirealm.com (Fenrir Realm).
// Hanya membaca halaman publik: katalog /series, detail /series/<slug>,
// chapter /series/<slug>/<nomor>. Tidak melewati paywall, login, captcha,
// atau perlindungan konten situs. Bila situs menampilkan verifikasi akses,
// plugin melaporkan error agar pengguna membuka situs resminya.
class FenriRealmPlugin implements Plugin.PluginBase {
  id = 'fenrirealm';
  name = 'FenriRealm';
  icon = 'src/en/fenrirealm/icon.png';
  site = 'https://fenrirealm.com/';
  version = '1.0.0';
  imageRequestInit: Plugin.ImageRequestInit = {
    headers: { Referer: 'https://fenrirealm.com/' },
  };

  resolveUrl(path: string): string {
    return new URL(path, this.site).href;
  }

  private absolute(path?: string): string | undefined {
    if (!path) return undefined;
    return new URL(path, this.site).href;
  }

  private relative(url: string): string {
    const parsed = new URL(url, this.site);
    return parsed.pathname + parsed.search;
  }

  private async getHTML(path: string) {
    const url = this.absolute(path) as string;
    const res = checkResponse(
      await fetchApi(url, { headers: { Referer: this.site } }),
    );
    const html = await res.text();
    assertNoChallenge(html, url, res.url);
    return loadCheerio(html);
  }

  private parseList($: ReturnType<typeof loadCheerio>): Plugin.NovelItem[] {
    const novels: Plugin.NovelItem[] = [];
    const seen = new Set<string>();
    $("a[href*='/series/']").each((_, el) => {
      const link = $(el);
      const href = link.attr('href');
      if (!href) return;
      const path = this.relative(href).replace(/\/$/, '');
      if (!/^\/series\/[^/?#]+$/.test(path) || seen.has(path)) return;
      const card = link.closest('article, li, div');
      const img = link.find('img').first().length
        ? link.find('img').first()
        : card.find('img').first();
      const name = (
        link.find('h1, h2, h3, h4').first().text() ||
        card.find('h1, h2, h3, h4').first().text() ||
        img.attr('alt') ||
        link.attr('title') ||
        link.text()
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!name || name.length < 2) return;
      seen.add(path);
      const cover =
        img.attr('src') || img.attr('data-src') || img.attr('srcset')?.split(' ')[0];
      novels.push({ name, path, cover: this.absolute(cover) });
    });
    return novels;
  }

  async popularNovels(
    pageNo: number,
    options: Plugin.PopularNovelsOptions<Record<string, never>>,
  ): Promise<Plugin.NovelItem[]> {
    void options;
    const $ = await this.getHTML('/series?page=' + pageNo);
    return this.parseList($);
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const term = encodeURIComponent(searchTerm.trim());
    const attempts = [
      '/series?search=' + term + '&page=' + pageNo,
      '/series?q=' + term + '&page=' + pageNo,
      '/search?q=' + term + '&page=' + pageNo,
    ];
    for (const path of attempts) {
      try {
        const $ = await this.getHTML(path);
        const results = this.parseList($).filter(novel =>
          novel.name.toLowerCase().includes(searchTerm.trim().toLowerCase()),
        );
        if (results.length) return results;
        const all = this.parseList($);
        if (all.length && path.startsWith('/search')) return all;
      } catch {
        // Coba pola URL pencarian berikutnya.
      }
    }
    return [];
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const $ = await this.getHTML(novelPath);
    const slug = novelPath.replace(/\/$/, '').split('/').pop() || '';
    const name =
      $('h1').first().text().replace(/\s+/g, ' ').trim() ||
      $('title').first().text().split('-')[0].trim();
    const bodyText = $('body').text().replace(/\s+/g, ' ');
    const authorMatch = bodyText.match(/\bby\s+([A-Za-z0-9_.-]{2,40})\b/);
    const cover =
      $("meta[property='og:image']").attr('content') ||
      $('main img, article img, img').first().attr('src');
    const summary =
      $("meta[property='og:description']").attr('content') ||
      $('h2:contains("Synopsis")').nextAll('p').first().text().trim() ||
      undefined;
    let status = NovelStatus.Unknown;
    if (/\bCompleted\b/i.test(bodyText)) status = NovelStatus.Completed;
    else if (/\bOngoing\b/i.test(bodyText)) status = NovelStatus.Ongoing;

    const chapters: Plugin.ChapterItem[] = [];
    const seen = new Set<string>();
    $("a[href*='/series/']").each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;
      const path = this.relative(href).replace(/\/$/, '');
      const match = path.match(
        new RegExp('^/series/' + slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/(\\d+)$'),
      );
      if (!match || seen.has(path)) return;
      seen.add(path);
      const number = parseInt(match[1], 10);
      const label = $(el).text().replace(/\s+/g, ' ').trim();
      chapters.push({
        name: label && label.length <= 120 ? label : 'Chapter ' + number,
        path,
        chapterNumber: number,
      });
    });
    chapters.sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0));

    return {
      path: novelPath,
      name,
      cover: this.absolute(cover),
      author: authorMatch ? authorMatch[1] : undefined,
      summary,
      status,
      chapters,
    };
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const $ = await this.getHTML(chapterPath);
    const content = $(
      'div.content-area, [id^="reader-area-"], .reader-area, article',
    ).first();
    content
      .find('script, style, iframe, form, button, nav, .ads, ins')
      .remove();
    const html = content.html() || '';
    const text = content.text().replace(/\s+/g, ' ').trim();
    if (
      !text ||
      /verifying access|confirm you'?re human|just a moment/i.test(text)
    ) {
      throw new Error(
        'FenriRealm meminta verifikasi akses untuk chapter ini. Buka chapter di situs resmi fenrirealm.com.',
      );
    }
    return html;
  }
}

export default new FenriRealmPlugin();
