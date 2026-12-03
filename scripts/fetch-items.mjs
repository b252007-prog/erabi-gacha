// 楽天APIからガチャの中身を取ってきて public/data/*.json に保存するスクリプト
// GitHub Actions から毎日実行される（ローカルでも環境変数を入れれば動く）
//
// 必要な環境変数:
//   RAKUTEN_APP_ID        楽天ウェブサービスのアプリケーションID（UUID形式）
//   RAKUTEN_ACCESS_KEY    アクセスキー（pk_ で始まる）
//   RAKUTEN_AFFILIATE_ID  楽天アフィリエイトID（これがないと報酬リンクにならない）
//   SITE_URL              アプリ登録時に許可したサイトURL（Refererとして送る）

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const { RAKUTEN_APP_ID, RAKUTEN_ACCESS_KEY, RAKUTEN_AFFILIATE_ID, SITE_URL } = process.env;

for (const [k, v] of Object.entries({ RAKUTEN_APP_ID, RAKUTEN_ACCESS_KEY, RAKUTEN_AFFILIATE_ID, SITE_URL })) {
  if (!v) {
    console.error(`環境変数 ${k} がありません。GitHubのSecretsに登録してください。`);
    process.exit(1);
  }
}

const ENDPOINTS = {
  ichiba: "https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701",
  books: "https://openapi.rakuten.co.jp/services/api/BooksBook/Search/20170404",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(api, params, tries = 3) {
  const url = new URL(ENDPOINTS[api]);
  const all = {
    applicationId: RAKUTEN_APP_ID,
    affiliateId: RAKUTEN_AFFILIATE_ID,
    format: "json",
    formatVersion: 2,
    ...params,
  };
  for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));

  for (let i = 1; i <= tries; i++) {
    const res = await fetch(url, { headers: { accessKey: RAKUTEN_ACCESS_KEY, Referer: SITE_URL } });
    if (res.ok) return res.json();
    const body = await res.text();
    if ((res.status === 429 || res.status >= 500) && i < tries) {
      console.warn(`  ${res.status} → ${i * 5}秒待って再試行`);
      await sleep(i * 5000);
      continue;
    }
    throw new Error(`${api} ${res.status}: ${body.slice(0, 300)}`);
  }
}

// 楽天の画像URLは ?_ex=128x128 で縮小されているので大きめに差し替える
const bigger = (u) => (u ? u.replace(/\?_ex=\d+x\d+/, "?_ex=400x400") : "");

function fromIchiba(it, cat) {
  const img = (it.mediumImageUrls || [])[0];
  return {
    id: it.itemCode,
    cat,
    name: it.itemName,
    price: it.itemPrice,
    url: it.affiliateUrl || it.itemUrl,
    image: bigger(typeof img === "string" ? img : img && img.imageUrl),
    review: it.reviewAverage || 0,
    reviewCount: it.reviewCount || 0,
    shop: it.shopName || "",
  };
}

function fromBooks(it, cat) {
  return {
    id: it.isbn || it.itemUrl,
    cat,
    name: it.title,
    author: it.author || "",
    price: it.itemPrice,
    url: it.affiliateUrl || it.itemUrl,
    image: it.largeImageUrl || "",
    review: Number(it.reviewAverage) || 0,
    reviewCount: it.reviewCount || 0,
  };
}

async function build(id, conf) {
  const seen = new Set();
  const items = [];
  for (const c of conf.categories) {
    let got = 0;
    for (let page = 1; page <= (conf.pages || 1); page++) {
      const params =
        conf.api === "books"
          ? { booksGenreId: c.booksGenreId, sort: conf.sort, hits: 30, page }
          : {
              keyword: c.keyword,
              NGKeyword: conf.ngKeyword,
              minPrice: conf.minPrice,
              maxPrice: conf.maxPrice,
              sort: conf.sort,
              hits: 30,
              page,
              imageFlag: 1,
              hasReviewFlag: 1,
            };
      const data = await call(conf.api, params);
      const list = (data.items || data.Items || []).map((x) => x.item || x.Item || x);
      for (const raw of list) {
        const it = conf.api === "books" ? fromBooks(raw, c.id) : fromIchiba(raw, c.id);
        if (!it.id || !it.image || !it.url || seen.has(it.id)) continue;
        seen.add(it.id);
        items.push(it);
        got++;
      }
      await sleep(1500); // 連続アクセスで止められないように間隔をあける
      if (list.length < 30) break;
    }
    console.log(`  ${id}/${c.id}: ${got}件`);
    if (got === 0) console.warn(`  ⚠ ${id}/${c.id} が0件でした。キーワードやジャンルIDを見直してください。`);
  }
  return items;
}

const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config/gachas.json"), "utf8"));
fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });

let failed = false;
for (const [id, conf] of Object.entries(config)) {
  console.log(`▶ ${conf.title}`);
  try {
    const items = await build(id, conf);
    if (items.length === 0) throw new Error("1件も取れませんでした");
    fs.writeFileSync(
      path.join(ROOT, "data", `${id}.json`),
      JSON.stringify({ updatedAt: new Date().toISOString(), items }, null, 0)
    );
    console.log(`  → data/${id}.json に${items.length}件保存`);
  } catch (e) {
    // 失敗したガチャは前回のデータをそのまま残す
    failed = true;
    console.error(`  ✗ ${id}: ${e.message}`);
  }
}
if (failed) process.exitCode = 1;
