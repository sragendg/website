var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
var fenrirealm_exports = {};
__export(fenrirealm_exports, {
  default: () => fenrirealm_default
});
module.exports = __toCommonJS(fenrirealm_exports);
var import_fetch = require("@libs/fetch");
var import_cheerio = require("cheerio");
var import_novelStatus = require("@libs/novelStatus");
var import_pluginError = require("@libs/pluginError");
class FenriRealmPlugin {
  constructor() {
    __publicField(this, "id", "fenrirealm");
    __publicField(this, "name", "FenriRealm");
    __publicField(this, "icon", "src/en/fenrirealm/icon.png");
    __publicField(this, "site", "https://fenrirealm.com/");
    __publicField(this, "version", "1.0.0");
    __publicField(this, "imageRequestInit", {
      headers: { Referer: "https://fenrirealm.com/" }
    });
  }
  resolveUrl(path) {
    return new URL(path, this.site).href;
  }
  absolute(path) {
    if (!path) return void 0;
    return new URL(path, this.site).href;
  }
  relative(url) {
    const parsed = new URL(url, this.site);
    return parsed.pathname + parsed.search;
  }
  async getHTML(path) {
    const url = this.absolute(path);
    const res = (0, import_pluginError.checkResponse)(
      await (0, import_fetch.fetchApi)(url, { headers: { Referer: this.site } })
    );
    const html = await res.text();
    (0, import_pluginError.assertNoChallenge)(html, url, res.url);
    return (0, import_cheerio.load)(html);
  }
  parseList($) {
    const novels = [];
    const seen = /* @__PURE__ */ new Set();
    $("a[href*='/series/']").each((_, el) => {
      var _a;
      const link = $(el);
      const href = link.attr("href");
      if (!href) return;
      const path = this.relative(href).replace(/\/$/, "");
      if (!/^\/series\/[^/?#]+$/.test(path) || seen.has(path)) return;
      const card = link.closest("article, li, div");
      const img = link.find("img").first().length ? link.find("img").first() : card.find("img").first();
      const name = (link.find("h1, h2, h3, h4").first().text() || card.find("h1, h2, h3, h4").first().text() || img.attr("alt") || link.attr("title") || link.text()).replace(/\s+/g, " ").trim();
      if (!name || name.length < 2) return;
      seen.add(path);
      const cover = img.attr("src") || img.attr("data-src") || ((_a = img.attr("srcset")) == null ? void 0 : _a.split(" ")[0]);
      novels.push({ name, path, cover: this.absolute(cover) });
    });
    return novels;
  }
  async popularNovels(pageNo, options) {
    void options;
    const $ = await this.getHTML("/series?page=" + pageNo);
    return this.parseList($);
  }
  async searchNovels(searchTerm, pageNo) {
    const term = encodeURIComponent(searchTerm.trim());
    const attempts = [
      "/series?search=" + term + "&page=" + pageNo,
      "/series?q=" + term + "&page=" + pageNo,
      "/search?q=" + term + "&page=" + pageNo
    ];
    for (const path of attempts) {
      try {
        const $ = await this.getHTML(path);
        const results = this.parseList($).filter(
          (novel) => novel.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
        );
        if (results.length) return results;
        const all = this.parseList($);
        if (all.length && path.startsWith("/search")) return all;
      } catch (e) {
      }
    }
    return [];
  }
  async parseNovel(novelPath) {
    const $ = await this.getHTML(novelPath);
    const slug = novelPath.replace(/\/$/, "").split("/").pop() || "";
    const name = $("h1").first().text().replace(/\s+/g, " ").trim() || $("title").first().text().split("-")[0].trim();
    const bodyText = $("body").text().replace(/\s+/g, " ");
    const authorMatch = bodyText.match(/\bby\s+([A-Za-z0-9_.-]{2,40})\b/);
    const cover = $("meta[property='og:image']").attr("content") || $("main img, article img, img").first().attr("src");
    const summary = $("meta[property='og:description']").attr("content") || $('h2:contains("Synopsis")').nextAll("p").first().text().trim() || void 0;
    let status = import_novelStatus.NovelStatus.Unknown;
    if (/\bCompleted\b/i.test(bodyText)) status = import_novelStatus.NovelStatus.Completed;
    else if (/\bOngoing\b/i.test(bodyText)) status = import_novelStatus.NovelStatus.Ongoing;
    const chapters = [];
    const seen = /* @__PURE__ */ new Set();
    $("a[href*='/series/']").each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;
      const path = this.relative(href).replace(/\/$/, "");
      const match = path.match(
        new RegExp("^/series/" + slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/(\\d+)$")
      );
      if (!match || seen.has(path)) return;
      seen.add(path);
      const number = parseInt(match[1], 10);
      const label = $(el).text().replace(/\s+/g, " ").trim();
      chapters.push({
        name: label && label.length <= 120 ? label : "Chapter " + number,
        path,
        chapterNumber: number
      });
    });
    chapters.sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0));
    return {
      path: novelPath,
      name,
      cover: this.absolute(cover),
      author: authorMatch ? authorMatch[1] : void 0,
      summary,
      status,
      chapters
    };
  }
  async parseChapter(chapterPath) {
    const $ = await this.getHTML(chapterPath);
    const content = $(
      'div.content-area, [id^="reader-area-"], .reader-area, article'
    ).first();
    content.find("script, style, iframe, form, button, nav, .ads, ins").remove();
    const html = content.html() || "";
    const text = content.text().replace(/\s+/g, " ").trim();
    if (!text || /verifying access|confirm you'?re human|just a moment/i.test(text)) {
      throw new Error(
        "FenriRealm meminta verifikasi akses untuk chapter ini. Buka chapter di situs resmi fenrirealm.com."
      );
    }
    return html;
  }
}
var fenrirealm_default = new FenriRealmPlugin();
