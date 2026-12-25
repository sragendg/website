Object.defineProperty(exports, "__esModule", { value: true });
const { fetchApi } = require("@libs/fetch");
const { load } = require("cheerio");
const { NovelStatus } = require("@libs/novelStatus");

// Plugin LNReader orisinal untuk halaman publik czbooks.net (小說狂人).
// Hanya membaca halaman publik. Tidak melewati paywall, login, atau captcha.
class CzbooksPlugin {
  constructor() {
    this.id = "czbooks";
    this.name = "Czbooks 小說狂人";
    this.icon = "src/cn/czbooks/icon.png";
    this.site = "https://czbooks.net/";
    this.version = "1.1.0";
  }

  absolute(path) {
    if (!path) return undefined;
    return new URL(path, this.site).href;
  }

  relative(url) {
    const u = new URL(url, this.site);
    return u.pathname + u.search;
  }

  async getHTML(path) {
    const res = await fetchApi(this.absolute(path));
    if (!res.ok) throw new Error("Czbooks: HTTP " + res.status);
    return load(await res.text());
  }

  parseList($) {
    const novels = [];
    const seen = new Set();
    $(".container .novel-item, .novel-item").each((_, el) => {
      const item = $(el);
      const titleEl = item.find(".novel-item-title").first();
      const linkEl = titleEl.is("a") ? titleEl : item.find("a[href*='/n/']").first();
      const name = (titleEl.text() || linkEl.text()).trim();
      const href = linkEl.attr("href") || item.find("a").first().attr("href");
      if (!name || !href) return;
      const path = this.relative(href);
      if (!/^\/n\/[^/]+\/?$/.test(path) || seen.has(path)) return;
      seen.add(path);
      const cover =
        item.find(".novel-item-thumbnail img").first().attr("src") ||
        item.find("img").first().attr("src");
      novels.push({ name, path, cover: this.absolute(cover) });
    });
    return novels;
  }

  async popularNovels(pageNo) {
    const $ = await this.getHTML("/c/xuanhuan/" + pageNo);
    return this.parseList($);
  }

  async searchNovels(searchTerm, pageNo) {
    const term = encodeURIComponent(searchTerm.trim());
    const $ = await this.getHTML("/s/" + term + "/" + pageNo);
    return this.parseList($);
  }

  async parseNovel(novelPath) {
    const $ = await this.getHTML(novelPath);
    const detail = $(".novel-detail").first();
    const name = detail
      .find(".title")
      .first()
      .text()
      .replace(/[《》]/g, "")
      .trim();
    const author =
      detail.find(".author > a").first().text().trim() ||
      detail.find(".author").first().text().replace(/作者[:：]?/, "").trim() ||
      undefined;
    const cover =
      $(".thumbnail img").first().attr("src") ||
      detail.find("img").first().attr("src");
    const summary =
      detail.find(".description").first().text().trim() || undefined;
    const stateText = detail.find(".state").first().text();
    let status = NovelStatus.Unknown;
    if (/已完結|已完结|完結|完结/.test(stateText)) status = NovelStatus.Completed;
    else if (/連載中|连载中|連載|连载/.test(stateText)) status = NovelStatus.Ongoing;
    const genres = [];
    detail.find(".state a[href*='/c/']").each((_, el) => {
      const g = $(el).text().trim();
      if (g && !genres.includes(g)) genres.push(g);
    });

    const chapters = [];
    const seen = new Set();
    $("#chapter-list li > a").each((_, el) => {
      const chapterName = $(el).text().trim();
      const href = $(el).attr("href");
      if (!chapterName || !href) return;
      const path = this.relative(href);
      if (seen.has(path)) return;
      seen.add(path);
      chapters.push({ name: chapterName, path });
    });

    return {
      path: novelPath,
      name,
      cover: this.absolute(cover),
      author,
      summary,
      status,
      genres: genres.join(", "),
      chapters,
    };
  }

  async parseChapter(chapterPath) {
    const $ = await this.getHTML(chapterPath);
    const content = $(".content").first();
    content.find("script, style, iframe, form, .ads, ins").remove();
    return content.html() || "";
  }
}

exports.default = new CzbooksPlugin();
