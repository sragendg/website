import { fetchApi } from '@libs/fetch';
import { Plugin } from '@/types/plugin';
import { load as loadCheerio } from 'cheerio';
import { NovelStatus } from '@libs/novelStatus';
import { assertNoChallenge, checkResponse } from '@libs/pluginError';

// Plugin LNReader orisinal untuk halaman publik czbooks.net (小說狂人).
// Mengikuti quickstart resmi lnreader-plugins: file .ts di folder bahasa
// penuh (plugins/chinese/), id camelCase, class PascalCase, export instance.
// Hanya membaca halaman publik. Tidak melewati paywall, login, atau captcha.
class CzbooksPlugin implements Plugin.PluginBase {
  id = 'czbooks';
  name = 'Czbooks 小說狂人';
  icon = 'src/cn/czbooks/icon.png';
  site = 'https://czbooks.net/';
  version = '1.3.0';
  imageRequestInit: Plugin.ImageRequestInit = {
    headers: { Referer: 'https://czbooks.net/' },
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
    $('.container .novel-item, .novel-item').each((_, el) => {
      const item = $(el);
      const titleEl = item.find('.novel-item-title').first();
      const linkEl = titleEl.is('a')
        ? titleEl
        : item.find("a[href*='/n/']").first();
      const name = (titleEl.text() || linkEl.text()).trim();
      const href = linkEl.attr('href') || item.find('a').first().attr('href');
      if (!name || !href) return;
      const path = this.relative(href);
      if (!/^\/n\/[^/]+\/?$/.test(path) || seen.has(path)) return;
      seen.add(path);
      const cover =
        item.find('.novel-item-thumbnail img').first().attr('src') ||
        item.find('img').first().attr('src');
      novels.push({ name, path, cover: this.absolute(cover) });
    });
    return novels;
  }

  async popularNovels(
    pageNo: number,
    options: Plugin.PopularNovelsOptions<Record<string, never>>,
  ): Promise<Plugin.NovelItem[]> {
    void options;
    const $ = await this.getHTML('/c/xuanhuan/' + pageNo);
    return this.parseList($);
  }

  async searchNovels(
    searchTerm: string,
    pageNo: number,
  ): Promise<Plugin.NovelItem[]> {
    const term = encodeURIComponent(searchTerm.trim());
    const $ = await this.getHTML('/s/' + term + '/' + pageNo);
    return this.parseList($);
  }

  async parseNovel(novelPath: string): Promise<Plugin.SourceNovel> {
    const $ = await this.getHTML(novelPath);
    const detail = $('.novel-detail').first();
    const name = detail
      .find('.title')
      .first()
      .text()
      .replace(/[《》]/g, '')
      .trim();
    const author =
      detail.find('.author > a').first().text().trim() ||
      detail.find('.author').first().text().replace(/作者[:：]?/, '').trim() ||
      undefined;
    const cover =
      $('.thumbnail img').first().attr('src') ||
      detail.find('img').first().attr('src');
    const summary =
      detail.find('.description').first().text().trim() || undefined;
    const stateText = detail.find('.state').first().text();
    let status = NovelStatus.Unknown;
    if (/已完結|已完结|完結|完结/.test(stateText)) {
      status = NovelStatus.Completed;
    } else if (/連載中|连载中|連載|连载/.test(stateText)) {
      status = NovelStatus.Ongoing;
    }
    const genres: string[] = [];
    detail.find(".state a[href*='/c/']").each((_, el) => {
      const genre = $(el).text().trim();
      if (genre && !genres.includes(genre)) genres.push(genre);
    });

    const chapters: Plugin.ChapterItem[] = [];
    const seen = new Set<string>();
    $('#chapter-list li > a').each((_, el) => {
      const chapterName = $(el).text().trim();
      const href = $(el).attr('href');
      if (!chapterName || !href) return;
      const path = this.relative(href);
      if (seen.has(path)) return;
      seen.add(path);
      chapters.push({ name: chapterName, path, chapterNumber: chapters.length + 1 });
    });

    return {
      path: novelPath,
      name,
      cover: this.absolute(cover),
      author,
      summary,
      status,
      genres: genres.join(', '),
      chapters,
    };
  }

  async parseChapter(chapterPath: string): Promise<string> {
    const $ = await this.getHTML(chapterPath);
    const content = $('.content').first();
    content.find('script, style, iframe, form, .ads, ins').remove();
    return content.html() || '';
  }
}

export default new CzbooksPlugin();
