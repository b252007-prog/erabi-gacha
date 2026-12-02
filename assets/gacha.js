// えらびガチャ 共通スクリプト
// <div id="gacha" data-gacha="furusato" data-root=".."></div> を置いたページで動く
(function () {
  const box = document.getElementById("gacha");
  if (!box) return;

  const gachaId = box.dataset.gacha;
  const root = box.dataset.root || ".";
  const yen = (n) => Number(n).toLocaleString("ja-JP") + "円";
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const state = { cat: "all", budget: 0, recent: [] };
  let conf = null;
  let items = [];

  Promise.all([
    fetch(root + "/config/gachas.json").then((r) => r.json()),
    fetch(root + "/data/" + gachaId + ".json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : { items: [] })),
  ])
    .then(([allConf, data]) => {
      conf = allConf[gachaId];
      items = Array.isArray(data.items) ? data.items : [];
      render(data.updatedAt);
    })
    .catch(() => {
      box.innerHTML = '<p class="empty">読み込みに失敗しました。時間をおいて再読み込みしてください。</p>';
    });

  function pool() {
    return items.filter(
      (it) => (state.cat === "all" || it.cat === state.cat) && (!state.budget || it.price <= state.budget)
    );
  }

  function chipGroup(key, label, options) {
    const chips = options
      .map(
        (o) =>
          `<button type="button" class="chip" data-key="${key}" data-value="${o.value}" aria-pressed="${
            String(state[key]) === String(o.value)
          }">${esc(o.label)}</button>`
      )
      .join("");
    return `<div class="filter"><div class="filter-label">${esc(label)}</div><div class="chips">${chips}</div></div>`;
  }

  function render(updatedAt) {
    const catOpts = [{ value: "all", label: "ぜんぶ" }].concat(
      conf.categories.map((c) => ({ value: c.id, label: c.label }))
    );
    let filters = chipGroup("cat", conf.categoryLabel || "ジャンル", catOpts);
    if (conf.budgets && conf.budgets.length) {
      const budgetOpts = [{ value: 0, label: "こだわらない" }].concat(
        conf.budgets.map((b) => ({ value: b, label: "〜" + (b >= 10000 ? b / 10000 + "万円" : yen(b)) }))
      );
      filters += chipGroup("budget", conf.priceLabel ? conf.priceLabel + "の上限" : "予算", budgetOpts);
    }

    box.innerHTML = `
      <section class="panel">${filters}</section>
      <section class="panel machine">
        <div class="capsule" aria-hidden="true"></div>
        <button type="button" class="spin-btn">ガチャを回す！</button>
        <div class="count"></div>
      </section>
      <section class="panel result" hidden aria-live="polite"></section>
      ${updatedAt ? `<p class="count" style="text-align:right">商品データ更新: ${esc(updatedAt.slice(0, 10))}</p>` : ""}
    `;

    box.querySelectorAll(".chip").forEach((btn) =>
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        state[key] = key === "budget" ? Number(btn.dataset.value) : btn.dataset.value;
        box
          .querySelectorAll(`.chip[data-key="${key}"]`)
          .forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
        updateCount();
      })
    );
    box.querySelector(".spin-btn").addEventListener("click", spin);
    updateCount();
  }

  function updateCount() {
    const n = pool().length;
    const btn = box.querySelector(".spin-btn");
    btn.disabled = n === 0;
    box.querySelector(".count").textContent =
      n === 0 ? (items.length === 0 ? "商品を準備中です。もう少しお待ちください。" : "この条件だと0件です。条件をゆるめてみてください。") : `中身は${n}種類`;
  }

  function pick() {
    const list = pool();
    let fresh = list.filter((it) => !state.recent.includes(it.id));
    if (fresh.length === 0) {
      state.recent = [];
      fresh = list;
    }
    const it = fresh[Math.floor(Math.random() * fresh.length)];
    state.recent.push(it.id);
    if (state.recent.length > 20) state.recent.shift();
    return it;
  }

  function spin() {
    const list = pool();
    if (!list.length) return;
    const btn = box.querySelector(".spin-btn");
    const cap = box.querySelector(".capsule");
    const result = box.querySelector(".result");
    btn.disabled = true;
    result.hidden = true;
    cap.classList.remove("spin");
    void cap.offsetWidth;
    cap.classList.add("spin");
    setTimeout(() => {
      showResult(pick());
      btn.disabled = false;
      btn.textContent = "もう一回まわす";
    }, 900);
  }

  function showResult(it) {
    const result = box.querySelector(".result");
    const priceText = (conf.priceLabel ? conf.priceLabel + " " : "") + yen(it.price);
    const meta = [it.author, it.shop].filter(Boolean).map(esc).join(" ／ ");
    const review = it.reviewCount
      ? `<div class="item-meta">★${Number(it.review).toFixed(1)}（${Number(it.reviewCount).toLocaleString()}件）</div>`
      : "";
    const shortName = it.name.length > 32 ? it.name.slice(0, 32) + "…" : it.name;
    const shareText = conf.shareText.replace("{name}", shortName);
    const shareUrl =
      "https://x.com/intent/tweet?text=" +
      encodeURIComponent(shareText) +
      "&url=" +
      encodeURIComponent(location.origin + location.pathname);

    result.innerHTML = `
      <div class="result-head">🎉 出てきたのは…</div>
      <div class="item">
        <img src="${esc(it.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        <div>
          <div class="item-name">${esc(it.name)}</div>
          ${meta ? `<div class="item-meta">${meta}</div>` : ""}
          ${review}
          <div class="price">${priceText}</div>
        </div>
      </div>
      <div class="actions">
        <a class="btn btn-buy" href="${esc(it.url)}" target="_blank" rel="sponsored noopener">楽天で詳しく見る</a>
        <a class="btn btn-share" href="${shareUrl}" target="_blank" rel="noopener">結果をXでシェア</a>
      </div>
    `;
    result.hidden = false;
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
})();
