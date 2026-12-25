Object.defineProperty(exports, "__esModule", { value: true });
const { fetchApi } = require("@libs/fetch");
const { load } = require("cheerio");
const { NovelStatus } = require("@libs/novelStatus");

// Contoh orisinal untuk web fiktif. Ganti site dan selector sesuai web tujuan
// yang halaman publiknya memang boleh diakses. Jangan lewati login/paywall.
class ContohFiktifPlugin {
  constructor() {
    this.id = "contohfiktif";
    this.name = "Contoh Fiktif";
    this.icon = "src/id/contohfiktif/icon.png";
    this.site = "https://contoh-fiktif.example/";
    this.version = "1.0.0";
  }

  absolute(path) {
    return new URL(path, this.site).href;
  }

  relative(url) {
    const u = new URL(url, this.site);
    return u.pathname + u.search;
  }

  async getHTML(path) {
    const res = await fetchApi(this.absolute(path));
    if (!res.ok) throw new Error("Contoh Fiktif: HTTP " + res.status);
    return load(await res.text());
  }

  parseList($) {
    const novels = [];
    $(".novel-item").each((_, el) => {
      const a = $(el).find("a.novel-title").first();
      const name = a.text().trim();
      const href = a.attr("href");
      if (!name || !href) return;
      const cover = $(el).find("img").first().attr("src");
      novels.push({
        name,
        path: this.relative(href),
        cover: cover ? this.absolute(cover) : undefined,
      });
    });
    return novels;
  }

  async popularNovels(pageNo) {
    const $ = await this.getHTML("/novel?page=" + pageNo);
    return this.parseList($);
  }

  async searchNovels(searchTerm, pageNo) {
    const q = encodeURIComponent(searchTerm);
    const $ = await this.getHTML("/search?q=" + q + "&page=" + pageNo);
    return this.parseList($);
  }

  async parseNovel(novelPath) {
    const $ = await this.getHTML(novelPath);
    const chapters = [];
    $(".chapter-list a").each((_, el) => {
      const name = $(el).text().trim();
      const href = $(el).attr("href");
      if (name && href) chapters.push({ name, path: this.relative(href) });
    });
    const cover = $(".novel-cover img").first().attr("src");
    return {
      path: novelPath,
      name: $("h1.novel-title").first().text().trim(),
      cover: cover ? this.absolute(cover) : undefined,
      author: $(".novel-author").first().text().trim() || undefined,
      summary: $(".novel-summary").first().text().trim() || undefined,
      status: NovelStatus.Unknown,
      genres: $(".novel-genres a").map((_, el) => $(el).text().trim()).get(),
      chapters,
    };
  }

  async parseChapter(chapterPath) {
    const $ = await this.getHTML(chapterPath);
    const content = $(".chapter-content").first();
    content.find("script, style, iframe, form, .ads").remove();
    return content.html() || "";
  }
}

exports.default = new ContohFiktifPlugin();
