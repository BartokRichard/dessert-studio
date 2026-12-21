"use strict";
(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [
    ...root.querySelectorAll(selector),
  ];
  const esc = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[char],
    );
  const money = (value) =>
    new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 2 }).format(value) +
    " RON";
  const num = (value) => parseFloat(String(value).replace(",", ".")) || 0;
  const normalize = (text) =>
    text
      .toLocaleLowerCase("hu")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem("dessert-" + key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem("dessert-" + key, JSON.stringify(value));
    } catch {
      toast("A böngésző nem engedi a helyi mentést.");
    }
  };
  let overrides = read("catalog", {});
  if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
    overrides = {};
  let favorites = read("favorites", []);
  if (!Array.isArray(favorites)) favorites = [];
  let cart = read("cart", []);
  if (!Array.isArray(cart)) cart = [];
  let state = {
    mode: "slice",
    diet: "all",
    category: "all",
    sort: "featured",
    favorites: false,
  };
  const sortLabels = {
    featured: "Ajánlott sorrend",
    "price-asc": "Ár: növekvő",
    "price-desc": "Ár: csökkenő",
    name: "Név szerint",
  };
  const menuIcon = (name) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24"><use href="assets/menu-icons.svg#${name}"/></svg>`;
  let toastTimer,
    pairTimer,
    currentSummary = null,
    currentDetail = null,
    detailMode = "slice",
    detailTab = "ingredients";
  let quizStep = 0,
    quizAnswers = [],
    studioSelected = "PROM-009";
  const cakes = (window.DESSERT_CAKES || []).map((c) => ({
    ...c,
    name: c.nameHu,
    category: c.catHu,
    description: c.descHu,
    kind: "cake",
    diets: c.labels.filter(
      (label) => !(c.id === "PROM-015" && label === "cukormentes"),
    ),
    source: "#" + c.slug + "/",
  }));
  const cakeMap = Object.fromEntries(cakes.map((c) => [c.id, c]));
  const menuCakeMap = {
    "MB-2269": "PROM-005",
    "MB-3668": "PROM-012",
    "MB-2388": "PROM-016",
    "MB-3669": "PROM-007",
    "MB-3670": "PROM-006",
    "MB-3672": "PROM-008",
    "MB-3673": "PROM-010",
    "MB-3674": "PROM-002",
    "MB-3675": "PROM-004",
    "MB-3676": "PROM-014",
    "MB-3677": "PROM-013",
    "MB-3678": "PROM-009",
    "MB-3679": "PROM-011",
    "MB-3680": "PROM-003",
    "MB-3683": "PROM-001",
    "MB-2391": "PROM-028",
  };
  const menu = (window.DESSERT_MENU || []).map((m) => {
    const cake = cakeMap[menuCakeMap[m.id]];
    const diets = [];
    ["cukormentes", "gluténmentes", "laktózmentes", "vegán"].forEach((d) => {
      if (normalize(m.name).includes(normalize(d))) diets.push(d);
    });
    return {
      ...m,
      kind: m.category === "Desszert" ? "slice" : "drink",
      cakeId: cake?.id,
      cakeCategory: cake?.category,
      description: m.description || cake?.description || "",
      diets,
      source:
        "#" +
        (m.textSource ? "" : "#modal-menu-item-" + m.id.replace("MB-", "")),
    };
  });
  const allProducts = [...cakes, ...menu];
  const productMap = Object.fromEntries(allProducts.map((p) => [p.id, p]));
  const featured = [
    "MB-3672",
    "MB-3678",
    "MB-2269",
    "MB-3669",
    "MB-3676",
    "MB-3675",
    "MB-3677",
    "MB-3674",
  ];
  const cakeFeatured = [
    "PROM-008",
    "PROM-009",
    "PROM-005",
    "PROM-015",
    "PROM-007",
    "PROM-014",
  ];
  const drinkFeatured = ["MB-2267", "MB-3686", "MB-2237", "MB-2289"];
  const current = (product) => ({
    ...product,
    ...(overrides[product.id] || {}),
  });
  const available = (product) => current(product).available !== false;
  const minCakePrice = (cake) =>
    cake.priceType === "kg"
      ? num(cake.pricePerKg)
      : Math.min(
          ...cake.variants.map((v) => num(v.piecePrice)).filter(Boolean),
        );
  const priceFor = (cake, variant) =>
    cake.priceType === "kg"
      ? num(cake.pricePerKg) * num(variant.weight)
      : num(variant.piecePrice);
  const priceValue = (product) => {
    const p = current(product);
    return typeof p.priceOverride === "number"
      ? p.priceOverride
      : p.kind === "cake"
        ? minCakePrice(p)
        : p.price;
  };
  const priceLabel = (product) => {
    const p = current(product);
    if (p.kind !== "cake") return money(priceValue(p));
    return money(priceValue(p)) + (p.priceType === "kg" ? " / kg" : "-tól");
  };
  const variantPrice = (cake, variant) =>
    typeof current(cake).priceOverride === "number"
      ? current(cake).priceOverride *
        (cake.priceType === "kg"
          ? num(variant.weight)
          : priceFor(cake, variant) / minCakePrice(cake))
      : priceFor(cake, variant);
  const dietText = (p, d) =>
    p.kind === "cake" && p.id === "PROM-009" ? d + " változat kérhető" : d;
  function toast(message) {
    $("#toast").textContent = message;
    $("#toast").classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(
      () => $("#toast").classList.remove("visible"),
      3500,
    );
  }
  function openDialog(dialog) {
    $("#pair-toast").hidden = true;
    if (!dialog.open) dialog.showModal();
  }
  function scrollTo(selector) {
    $(selector).scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function saveCart() {
    write("cart", cart);
    updateCartCount();
  }
  function updateCartCount() {
    $("#cart-count").textContent = cart.reduce(
      (total, p) => total + p.quantity,
      0,
    );
  }
  const productsForMode = (mode) =>
    mode === "whole"
      ? cakes
      : menu.filter((p) =>
          mode === "slice" ? p.kind === "slice" : p.kind === "drink",
        );
  const categoryFor = (p) =>
    p.kind === "slice" ? p.cakeCategory || "Különlegességek" : p.category;
  function categoryIcon(category) {
    if (category === "all") return "spark";
    if (/vegán/i.test(category)) return "leaf";
    if (/sajt/i.test(category)) return "berry";
    if (/mousse/i.test(category)) return "chocolate";
    if (/tort|különleg|habcsók/i.test(category)) return "slice";
    if (/kávé|frappé|forró\s?csoki/i.test(category)) return "cup";
    if (/tea/i.test(category)) return "tea";
    if (/bor/i.test(category)) return "wine";
    if (/koktél/i.test(category)) return "cocktail";
    if (/sör|szeszes/i.test(category)) return "bottle";
    return /rágcsál/i.test(category) ? "chocolate" : "glass";
  }
  const allCategoryLabel = () =>
    state.mode === "coffee"
      ? "Teljes itallap & falatok"
      : state.mode === "whole"
        ? "Minden egész torta"
        : "Minden tortaszelet";
  function menuCategories() {
    const base = productsForMode(state.mode),
      filtered = base.filter(
        (p) =>
          (state.diet === "all" || p.diets.includes(state.diet)) &&
          (!state.favorites || favorites.includes(p.id)),
      );
    return [
      { key: "all", label: allCategoryLabel(), count: filtered.length },
      ...[...new Set(base.map(categoryFor))].map((key) => ({
        key,
        label: key,
        count: filtered.filter((p) => categoryFor(p) === key).length,
      })),
    ];
  }
  function categoryButton(category) {
    const on = state.category === category.key;
    return `<button class="menu-category-tile ${on ? "active" : ""}" data-menu-category="${esc(category.key)}" aria-label="${esc(category.label)}, ${category.count} tétel" aria-pressed="${on}">${menuIcon(categoryIcon(category.key))}<span>${esc(category.label)}</span><small>${category.count}</small>${menuIcon(on ? "check" : "right")}</button>`;
  }
  function renderMenuControls() {
    const active = document.activeElement,
      categoryKey = active?.dataset.menuCategory,
      categories = menuCategories();
    $("#menu-categories").innerHTML = categories.map(categoryButton).join("");
    $("#menu-category-grid").innerHTML = categories
      .map(categoryButton)
      .join("");
    $$("[data-menu-mode]").forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.menuMode === state.mode),
      ),
    );
    if (categoryKey !== undefined)
      $("#menu-categories")
        .querySelector(`[data-menu-category="${CSS.escape(categoryKey)}"]`)
        ?.focus({ preventScroll: true });
    $$(".menu-mode-tabs [data-mode]").forEach((button, index) => {
      const on = button.dataset.mode === state.mode;
      button.tabIndex = on ? 0 : -1;
      if (on) {
        $(".menu-mode-tabs").style.setProperty("--mode-index", index);
        $("#products").setAttribute("aria-labelledby", button.id);
      }
    });
    for (const mode of ["slice", "coffee", "whole"])
      $(`#mode-count-${mode}`).textContent =
        productsForMode(mode).length +
        (mode === "coffee"
          ? " tétel"
          : mode === "whole"
            ? " torta"
            : " szelet");
    $("#filter-favorites").setAttribute(
      "aria-pressed",
      String(state.favorites),
    );
    $("#filter-favorites").classList.toggle("active", state.favorites);
    $("#menu-favorite-count").textContent = productsForMode(state.mode).filter(
      (p) => favorites.includes(p.id),
    ).length;
    $("#menu-favorite-count").hidden =
      Number($("#menu-favorite-count").textContent) === 0;
    $("#filter-favorites").setAttribute(
      "aria-label",
      "Kedvenceim, " +
        $("#menu-favorite-count").textContent +
        " mentett finomság",
    );
    $("#menu-diet-open").hidden = state.mode === "coffee";
    $("#menu-diet-open").classList.toggle("active", state.diet !== "all");
    $("#menu-diet-count").hidden = state.diet === "all";
    $("#menu-diet-open").setAttribute(
      "aria-label",
      state.diet === "all"
        ? "Mentes kínálat szűrése"
        : "Mentes kínálat: " + state.diet,
    );
    $$("#menu-diets [data-diet]").forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.diet === state.diet),
      ),
    );
    $("#menu-sort-label").textContent =
      state.sort === "featured" ? "Rendezés" : sortLabels[state.sort];
    $("#menu-sort-open").classList.toggle("active", state.sort !== "featured");
    $("#menu-sort-open").setAttribute(
      "aria-label",
      "Rendezés: " + sortLabels[state.sort],
    );
    $$("[data-menu-sort]").forEach((button) =>
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.menuSort === state.sort),
      ),
    );
    const filters = [];
    if (state.diet !== "all")
      filters.push([
        "diet",
        state.diet === "cukormentes" ? "Cukormentes változat" : state.diet,
      ]);
    if (state.favorites) filters.push(["favorites", "Kedvenceim"]);
    $("#menu-active-filters").hidden = !filters.length;
    $("#menu-active-filters").innerHTML = filters
      .map(
        ([key, label]) =>
          `<button data-menu-clear="${key}" aria-label="${esc(label)} szűrő törlése">${esc(label)}${menuIcon("close")}</button>`,
      )
      .join("");
    $("#menu-result-title").textContent =
      state.category !== "all" ? state.category : allCategoryLabel();
    $("#menu-index-label").textContent =
      state.mode === "coffee"
        ? "Mit innál?"
        : state.mode === "whole"
          ? "Mivel ünnepeltek?"
          : "Melyik csábít?";
    $("#menu-category-title").textContent =
      state.mode === "coffee"
        ? "Mit innál?"
        : state.mode === "whole"
          ? "Mivel ünnepeltek?"
          : "Melyik csábít?";
    $("#menu").dataset.mode = state.mode;
  }
  function browseMenu() {
    scrollTo("#menu-browse-bar");
    $("#menu-result-title").focus({ preventScroll: true });
  }
  function chooseMenuCategory(category) {
    state.category = category;
    if ($("#menu-category-dialog").open) $("#menu-category-dialog").close();
    renderProducts();
    browseMenu();
  }
  function clearMenuFilter(key = "all") {
    if (key === "all" || key === "category") state.category = "all";
    if (key === "all" || key === "diet") state.diet = "all";
    if (key === "all" || key === "favorites") state.favorites = false;
    renderProducts();
  }
  function setMode(mode) {
    state.mode = mode;
    state.category = "all";
    state.diet = "all";
    state.favorites = false;
    $$(".segmented [data-mode]").forEach((b) => {
      const on = b.dataset.mode === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    $("#menu-notice").textContent =
      mode === "whole"
        ? "Elkészítés: 48–72 óra. A pontos árat és az átvételt egyeztetjük veled."
        : "A Desszertműhely Menubox-étlapjának árai. A napi elérhetőséget a kávézóban egyeztetjük.";
    renderProducts();
  }
  function setDiet(diet) {
    state.diet = diet;
    state.category = "all";
    renderProducts();
  }
  function renderProducts() {
    const focused = document.activeElement,
      focusKey = focused?.dataset.favorite;
    let products =
      state.mode === "whole"
        ? [...cakes]
        : menu.filter((p) =>
            state.mode === "slice" ? p.kind === "slice" : p.kind === "drink",
          );
    if (state.diet !== "all")
      products = products.filter((p) => p.diets.includes(state.diet));
    if (state.category !== "all")
      products = products.filter((p) => categoryFor(p) === state.category);
    if (state.favorites)
      products = products.filter((p) => favorites.includes(p.id));
    const order =
      state.mode === "slice"
        ? featured
        : state.mode === "whole"
          ? cakeFeatured
          : drinkFeatured;
    if (state.sort === "price-asc")
      products.sort((a, b) => priceValue(a) - priceValue(b));
    else if (state.sort === "price-desc")
      products.sort((a, b) => priceValue(b) - priceValue(a));
    else if (state.sort === "name")
      products.sort((a, b) => a.name.localeCompare(b.name, "hu"));
    else
      products.sort(
        (a, b) =>
          (order.indexOf(a.id) < 0 ? 100 : order.indexOf(a.id)) -
          (order.indexOf(b.id) < 0 ? 100 : order.indexOf(b.id)),
      );
    $("#results-count").textContent =
      products.length +
      (state.mode === "coffee"
        ? " tétel"
        : state.mode === "whole"
          ? " torta"
          : " szelet");
    $("#products").classList.toggle("menu-drinks", state.mode === "coffee");
    if (state.mode === "coffee" && products.length) {
      const categories =
        state.category === "all"
          ? [...new Set(productsForMode("coffee").map(categoryFor))]
          : [state.category];
      $("#products").innerHTML = categories
        .map((category) => {
          const items = products.filter((p) => categoryFor(p) === category);
          if (!items.length) return "";
          return `<section class="menu-drink-group" aria-label="${esc(category)}"><div class="menu-group-heading"><h4>${menuIcon(categoryIcon(category))}${esc(category)} <small>${items.length}</small></h4>${state.category === "all" ? `<button data-menu-category="${esc(category)}" aria-label="Csak ${esc(category)} mutatása">Csak ezt nézem ${menuIcon("arrow")}</button>` : ""}</div><div class="menu-drink-list">${items.map(menuDrinkRow).join("")}</div></section>`;
        })
        .join("");
    } else
      $("#products").innerHTML = products.length
        ? products.map(productCard).join("")
        : `<div class="empty-state">${menuIcon(state.favorites ? "heart" : "leaf")}<h3>${state.favorites ? "Melyik lesz a kedvenced?" : "Találjunk neked egy finomságot."}</h3><p>${state.favorites ? "A kis szívvel elmentheted azt, ami megtetszik. A kedvenceidet itt találod majd." : state.mode === "slice" && ["vegán", "laktózmentes"].includes(state.diet) ? "Az étlapon nincs így jelölt szelet. Egész tortaként találsz rendelhető mentes változatokat." : "Ebben a kategóriában nincs így jelölt finomság. Nézd meg a többi lehetőséget is."}</p><button class="button outline" data-reset-filters>Teljes kínálat ${menuIcon("right")}</button>${state.mode === "slice" && !state.favorites ? '<button class="button dark" data-whole-filter>Egész torták ↗</button>' : ""}</div>`;
    renderMenuControls();
    if (focusKey)
      $("#products")
        .querySelector(`[data-favorite="${CSS.escape(focusKey)}"]`)
        ?.focus({ preventScroll: true });
  }
  function menuDrinkRow(product) {
    const p = current(product),
      fav = favorites.includes(p.id);
    return `<article class="menu-item"><button class="menu-item-image" data-detail="${esc(p.id)}" aria-label="${esc(p.name)} részletei"><img src="${esc(p.image)}" alt="" loading="lazy" width="90" height="100"></button><div class="menu-item-copy"><h5><button data-detail="${esc(p.id)}">${esc(p.name)}</button></h5>${p.info ? `<span class="menu-item-size">${esc(p.info)}</span>` : ""}${p.description ? `<p>${esc(p.description)}</p>` : ""}<strong>${esc(priceLabel(p))}</strong>${!available(p) ? '<small class="menu-unavailable">Most nem elérhető</small>' : ""}</div><div class="menu-item-actions"><button class="menu-item-heart ${fav ? "active" : ""}" data-favorite="${esc(p.id)}" aria-pressed="${fav}" aria-label="${esc(p.name)} ${fav ? "eltávolítása a kedvencekből" : "mentése a kedvencekhez"}">${menuIcon("heart")}</button><button class="add-product" data-add="${esc(p.id)}" ${!available(p) ? "disabled" : ""} aria-label="${esc(p.name)} hozzáadása">${menuIcon("plus")}</button></div></article>`;
  }
  function productCard(product, index = 0) {
    const p = current(product),
      fav = favorites.includes(p.id);
    const badge = !available(p)
      ? "MOST NEM ELÉRHETŐ"
      : p.diets.length
        ? p.id === "PROM-009"
          ? "MENTESEN IS KÉRHETŐ"
          : p.diets[0].toLocaleUpperCase("hu")
        : p.id === "MB-3672" || p.id === "PROM-008"
          ? "EGY KIS LUXUS"
          : "";
    const category =
      p.kind === "cake"
        ? p.category
        : p.kind === "slice"
          ? "KÉZMŰVES DESSZERT"
          : p.category;
    return `<article class="product-card" style="--card-i:${Math.min(index, 7)}"><div class="product-photo"><button class="product-image-button" data-detail="${esc(p.id)}" aria-label="${esc(p.name)} ${p.kind === "cake" ? "rendelése" : "részletei"}"><img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" width="400" height="450"></button>${badge ? `<span class="product-badge ${p.diets.length ? "green" : ""}">${esc(badge)}</span>` : ""}<button class="favorite ${fav ? "active" : ""}" data-favorite="${esc(p.id)}" aria-pressed="${fav}" aria-label="${esc(p.name)} ${fav ? "eltávolítása a kedvencekből" : "mentése a kedvencekhez"}">${menuIcon("heart")}</button><span class="photo-cta">${p.kind === "cake" ? "Megrendelem" : "Részletek"} ${menuIcon("arrow")}</span></div><div class="product-text"><div class="product-meta">${esc(category)}${p.info && p.id !== "MB-3680" ? " · " + esc(p.info) : ""}</div><h3><button data-detail="${esc(p.id)}">${esc(p.name)}</button></h3><p class="product-description">${esc(p.description)}</p><div class="product-foot"><strong>${esc(priceLabel(p))} <small>${p.kind === "slice" ? "/ szelet" : ""}</small></strong><button class="add-product" ${!available(p) ? "disabled" : ""} ${p.kind === "cake" ? "data-order" : "data-add"}="${esc(p.id)}" aria-label="${esc(p.name)} ${p.kind === "cake" ? "rendelése" : "hozzáadása"}">${menuIcon(p.kind === "cake" ? "arrow" : "plus")}</button></div></div></article>`;
  }
  function toggleFavorite(id) {
    favorites = favorites.includes(id)
      ? favorites.filter((x) => x !== id)
      : [...favorites, id];
    write("favorites", favorites);
    renderProducts();
    toast(
      favorites.includes(id)
        ? "Elmentettük a kedvenceid közé."
        : "Eltávolítva a kedvencek közül.",
    );
  }
  const defaultCoffee = () => menu.find((p) => p.id === "MB-2267");
  function pairFor(product, dietary = "all") {
    if (product.kind === "drink") {
      let id = /espresso|americano|ristretto/i.test(product.name)
        ? "MB-2269"
        : /tea|limonádé|smoothie/i.test(product.category)
          ? "MB-3677"
          : "MB-3672";
      if (dietary === "cukormentes") id = "MB-3669";
      else if (dietary === "gluténmentes") id = "MB-3677";
      let match = productMap[id];
      if (dietary !== "all" && !match.diets.includes(dietary))
        match = menu.find(
          (p) =>
            p.kind === "slice" && p.diets.includes(dietary) && available(p),
        );
      if (!match || !available(match)) return null;
      return {
        product: match,
        reason: /espresso|americano|ristretto/i.test(product.name)
          ? "A karakteres kávé szépen ellenpontozza a desszert krémes édességét."
          : "A lágyabb kortyok mellett a desszert saját ízei is érvényesülnek.",
      };
    }
    const chocolate = /csoki|csokoládé|karamell/i.test(product.name);
    let match = productMap[chocolate ? "MB-2237" : "MB-2267"];
    if (["vegán", "laktózmentes"].includes(dietary))
      match = productMap["MB-2237"];
    if (!available(match))
      match = menu.find(
        (p) =>
          p.category === "Kávé" &&
          /espresso|americano/i.test(p.name) &&
          available(p),
      );
    return match
      ? {
          product: match,
          reason: chocolate
            ? "Az espresso intenzitása egyensúlyt ad a csokoládés, karamelles ízeknek."
            : "A cappuccino lágy, tejes íze finoman kíséri a desszert gyümölcsös vagy diós karakterét.",
        }
      : null;
  }
  function addProduct(id, showPair = true) {
    const p = productMap[id];
    if (!p || !available(p)) {
      toast("Ez a finomság most nem elérhető.");
      return;
    }
    if (p.kind === "cake") {
      selectOrder(id);
      return;
    }
    const line = cart.find((c) => c.id === id);
    if (line && line.quantity >= 20) {
      toast("Egy termékből legfeljebb 20 választható.");
      return;
    }
    if (line) line.quantity++;
    else cart.push({ id, quantity: 1 });
    saveCart();
    toast(p.name + " a választásodhoz adva.");
    if ($("#cart-dialog").open) renderCart();
    if (showPair && !document.querySelector("dialog[open]")) {
      const pair = pairFor(p, state.diet);
      if (pair && !cart.some((c) => c.id === pair.product.id)) {
        $("#pair-toast").innerHTML =
          `<button class="dismiss" data-dismiss-pair aria-label="Ajánlat bezárása">×</button><div class="eyebrow">EZEK KETTEN JÓL MEGVANNAK</div><h3>${esc(pair.product.name)} is jöhet?</h3><p>${esc(pair.reason)}</p><button data-pair-add="${esc(pair.product.id)}">Jöhet mellé · ${esc(money(priceValue(pair.product)))} ↗</button>`;
        $("#pair-toast").hidden = false;
        clearTimeout(pairTimer);
        pairTimer = setTimeout(() => ($("#pair-toast").hidden = true), 15000);
      }
    }
  }
  function renderCart() {
    cart = cart.filter(
      (c) =>
        productMap[c.id] &&
        productMap[c.id].kind !== "cake" &&
        Number.isInteger(c.quantity) &&
        c.quantity > 0 &&
        c.quantity <= 20,
    );
    updateCartCount();
    if (!cart.length) {
      $("#cart-content").innerHTML =
        '<div class="empty-cart"><span>✳</span><h3>Melyik lesz az első?</h3><p>Egy kis kávé, egy szelet torta…<br>A kedvenceid itt várnak majd együtt.</p><button class="button dark" data-close-menu>Mutasd az étlapot ↗</button></div>';
      return;
    }
    const total = cart.reduce(
      (t, c) => t + priceValue(productMap[c.id]) * c.quantity,
      0,
    );
    const first = productMap[cart[0].id],
      pair = pairFor(first, state.diet);
    $("#cart-content").innerHTML =
      cart
        .map((c) => {
          const p = productMap[c.id];
          return `<div class="cart-item"><img src="${esc(p.image)}" alt="${esc(p.name)}"><div><h3>${esc(p.name)}</h3><p>${esc(p.kind === "slice" ? "Tortaszelet" : p.category)} · ${money(priceValue(p))}${!available(p) ? " · Most nem elérhető" : ""}</p><div class="cart-quantity"><button data-quantity="${esc(c.id)}" data-diff="-1" aria-label="Egy ${esc(p.name)} eltávolítása">−</button><span>${c.quantity}</span><button data-quantity="${esc(c.id)}" data-diff="1" aria-label="Még egy ${esc(p.name)}">+</button><span class="cart-price">${money(priceValue(p) * c.quantity)}</span></div></div><button class="cart-remove" data-remove="${esc(c.id)}" aria-label="${esc(p.name)} törlése">×</button></div>`;
        })
        .join("") +
      (pair && !cart.some((c) => c.id === pair.product.id)
        ? `<div class="cart-pair"><div class="eyebrow">A FINOM RÁADÁS</div><h3>${esc(pair.product.name)}</h3><p>${esc(pair.reason)}</p><button data-add="${esc(pair.product.id)}">Hozzáadom · ${money(priceValue(pair.product))} ↗</button></div>`
        : "") +
      `<div class="cart-total"><span>A választásod összesen</span><strong>${money(total)}</strong></div><div class="cart-footer"><label class="cart-table">Asztalszám <span class="optional">opcionális</span><input id="table-number" inputmode="numeric" type="text" maxlength="5" placeholder="Például: 4" aria-label="Asztalszám"></label><button class="button dark full" id="cart-summary">Választás áttekintése <span>↗</span></button><p class="small-note">Az összeállítás nincs elküldve. Az összesítőt megmutathatod a pultnál; az asztali rendelés éles összekötést igényel.</p><button class="text-link" data-close-order>Egész tortát is szeretnék ↗</button></div>`;
  }
  function showProduct(id) {
    currentDetail = productMap[id];
    if (!currentDetail) return;
    if (currentDetail.kind === "cake") {
      selectOrder(id);
      return;
    }
    detailMode = currentDetail.kind === "cake" ? "whole" : "slice";
    detailTab = "ingredients";
    renderDetail();
    openDialog($("#product-dialog"));
  }
  function renderDetail() {
    const p = current(currentDetail),
      cake = p.kind === "cake" ? p : cakeMap[p.cakeId],
      pair = pairFor(p, state.diet);
    const allergens = p.allergens || cake?.allergens || [];
    const variantNote =
      p.id === "PROM-009"
        ? "<p>A standard recept kekszet és tejtermékeket tartalmaz. A mentes változatot külön válaszd a rendelőben; az árát egyeztetjük.</p>"
        : "";
    const ingredients = `<p>${esc(p.description || "A részletes összetevőkről érdeklődj a pultnál.")}</p>${variantNote}`;
    const allergy = `<p>Jelzett allergének:</p><div class="allergen-pills">${allergens.length ? allergens.map((a) => `<span>${esc(a)}</span>`).join("") : "<span>Nincs részletes adat</span>"}</div><p class="small-note" style="margin-top:10px">Az összetételt és a keresztszennyeződés lehetőségét a kávézóval egyeztesd. A dióféléket az összetevők között is ellenőrizd.</p>`;
    const nutrition = current(p).nutrition;
    const nutritionPanel =
      nutrition &&
      ["kcal", "protein", "carbs", "fat"].some(
        (k) => nutrition[k] !== undefined && nutrition[k] !== "",
      )
        ? `<p>Ellenőrzött tápértékadatok, 100 g / 100 ml:</p><div class="nutrition-values">${[
            ["kcal", "Energia", "kcal"],
            ["protein", "Fehérje", "g"],
            ["carbs", "Szénhidrát", "g"],
            ["fat", "Zsír", "g"],
          ]
            .map(
              ([key, label, unit]) =>
                `<span>${label}<strong>${nutrition[key] === "" || nutrition[key] == null ? "—" : esc(nutrition[key]) + " " + unit}</strong></span>`,
            )
            .join(
              "",
            )}</div><p class="small-note">A tulajdonosi felületen rögzített receptadatok.</p>`
        : "<p>A hitelesített tápértékadatok még feltöltésre várnak. Itt az energia-, fehérje-, szénhidrát- és zsírtartalom jelenik majd meg 100 grammra vagy 100 ml-re.</p>";
    $("#product-detail").innerHTML =
      `<div class="product-detail-grid"><img class="detail-photo" src="${esc(p.image)}" alt="${esc(p.name)}"><div class="detail-copy"><div class="eyebrow">${esc(p.category)}${p.kind === "cake" ? " · " + p.prepHours + " ÓRA" : p.info && p.id !== "MB-3680" ? " · " + esc(p.info) : ""}</div><h2>${esc(p.name)}</h2><div class="detail-tags">${p.diets.map((d) => `<span>${esc(dietText(p, d))}</span>`).join("")}</div><div class="detail-tabs" role="tablist" aria-label="Termékinformációk">${[
        ["ingredients", "Mi van benne?"],
        ["allergens", "Allergének"],
        ["nutrition", "Tápérték"],
      ]
        .map(
          ([key, label]) =>
            `<button role="tab" data-detail-tab="${key}" aria-selected="${key === detailTab}" class="${key === detailTab ? "active" : ""}">${label}</button>`,
        )
        .join(
          "",
        )}</div><div class="detail-panel" role="tabpanel">${detailTab === "ingredients" ? ingredients : detailTab === "allergens" ? allergy : nutritionPanel}</div>${cake && p.kind !== "cake" ? `<div class="detail-options"><div class="segmented"><button class="${detailMode === "slice" ? "active" : ""}" data-detail-mode="slice">Egy szeletre</button><button class="${detailMode === "whole" ? "active" : ""}" data-detail-mode="whole">Egy egész ünnepre</button></div></div>` : ""}<div class="order-price"><span>${detailMode === "whole" && cake ? "Egész torta · " + cake.prepHours + " óra" : "Egy finom pillanat"}</span><strong>${esc(priceLabel(detailMode === "whole" && cake ? cake : p))}</strong></div>${pair ? `<div class="detail-pair"><span>✳ AMI MÉG JÓL ÁLL NEKI</span><p>${esc(pair.product.name)} — ${esc(pair.reason)}</p><button data-detail-pair="${esc(pair.product.id)}">Hozzáadom mellé · ${money(priceValue(pair.product))} ↗</button></div>` : ""}<button class="button dark full" ${!available(p) ? "disabled" : ""} ${detailMode === "whole" && cake ? 'data-detail-order="' + esc(cake.id) + '"' : 'data-add="' + esc(p.id) + '"'}>${!available(p) ? "Most nem elérhető" : detailMode === "whole" && cake ? "Összeállítom a tortámat" : "Hozzáadom a választásomhoz"} <span>↗</span></button><a class="text-link small-note" href="${esc(p.source)}" target="_blank" rel="noopener">Eredeti termékadatok ↗</a></div></div>`;
  }

  const quizQuestions = [
    {
      title: "Melyik ízbe szeretnél bele?",
      subtitle: "Az első megérzésedre hallgass.",
      kind: "flavors",
      options: [
        {
          value: "fruit",
          label: "Friss & gyümölcsös",
          note: "Üde, könnyed, egy picit játékos.",
          image: "assets/slice-raspberry.webp",
        },
        {
          value: "chocolate",
          label: "Csokoládés & mély",
          note: "Telt ízek, lassan elolvadó pillanatok.",
          image: "assets/slice-chocolate.webp",
        },
        {
          value: "nutty",
          label: "Diós & krémes",
          note: "Selymes krém, izgalmas karakter.",
          image: "assets/slice-pistachio.webp",
        },
      ],
    },
    {
      title: "És mi kerüljön a csészédbe?",
      subtitle: "A jó kísérőből lesz az igazi páros.",
      kind: "drinks",
      options: [
        {
          value: "strong",
          label: "Karakteres kávé",
          note: "Rövid, intenzív, tele élettel.",
          image: "assets/illustrations/coffee.svg",
        },
        {
          value: "soft",
          label: "Lágy & tejes",
          note: "Krémesen, kényelmesen kortyolva.",
          image: "assets/menu-2267.jpg",
        },
        {
          value: "fresh",
          label: "Kávé nélkül",
          note: "Egy illatos tea is szép társaság.",
          image: "assets/illustrations/tea.svg",
        },
      ],
    },
    {
      title: "Úgy legyen, ahogy neked jó.",
      subtitle: "Egy utolsó apróság, és mutatjuk a párosod.",
      kind: "diets",
      options: [
        {
          value: "all",
          label: "Jöhet minden",
          note: "Ma csak az ízlésem dönt.",
          icon: "spark",
        },
        {
          value: "gluténmentes",
          label: "Gluténmentes",
          note: "Így jelölt finomságot keresek.",
          icon: "wheat",
        },
        {
          value: "cukormentes",
          label: "Cukormentes",
          note: "A jelölt változatokból választok.",
          icon: "sugar",
        },
        {
          value: "vegán",
          label: "Vegán / tej nélkül",
          note: "Növényi receptet szeretnék.",
          icon: "leaf",
        },
      ],
    },
  ];
  function quizResult() {
    let cakeId =
      quizAnswers[0] === "chocolate"
        ? "MB-2269"
        : quizAnswers[0] === "nutty"
          ? "MB-3672"
          : "MB-3678";
    if (quizAnswers[2] === "gluténmentes") cakeId = "MB-3677";
    if (quizAnswers[2] === "cukormentes") cakeId = "MB-3669";
    const vegan = quizAnswers[2] === "vegán";
    if (vegan) cakeId = "PROM-015";
    const drinkIds =
      quizAnswers[1] === "fresh"
        ? vegan
          ? ["MB-3698"]
          : ["MB-3698", "MB-15735", "MB-13834"]
        : quizAnswers[1] === "strong" || vegan
          ? ["MB-2237", "MB-2241", "MB-754", "MB-2239", "MB-2240"]
          : ["MB-2267", "MB-3686", "MB-3685"];
    const drink = drinkIds
      .map((id) => productMap[id])
      .find((p) => p && available(p));
    let cake = productMap[cakeId];
    if (!available(cake))
      cake = (vegan ? cakes : menu.filter((p) => p.kind === "slice")).find(
        (p) =>
          available(p) &&
          (quizAnswers[2] === "all" || p.diets.includes(quizAnswers[2])),
      );
    return { cake, drink, vegan };
  }
  function openPairing() {
    $$("#navigation").forEach((nav) => nav.classList.remove("open"));
    $("#nav-toggle").setAttribute("aria-expanded", "false");
    $$("dialog[open]").forEach((dialog) => dialog.close());
    renderQuiz();
    openDialog($("#pairing-dialog"));
  }
  function renderQuiz() {
    const progress = `<ol class="tasting-progress" aria-label="${quizStep < 3 ? quizStep + 1 + ". kérdés a háromból" : "Mindhárom választás kész"}">${["Ízvilág", "Egy jó korty", "Ahogy neked jó"].map((label, i) => `<li class="${i === quizStep ? "current" : i < quizStep ? "complete" : ""}"><span>${i < quizStep ? menuIcon("check") : "0" + (i + 1)}</span><small>${label}</small></li>`).join("")}</ol>`;
    if (quizStep < 3) {
      const q = quizQuestions[quizStep];
      $("#quiz").innerHTML =
        `${progress}<div class="tasting-screen"><div class="tasting-question-heading"><span class="tasting-step-number" aria-hidden="true">0${quizStep + 1}</span><div><h2 id="quiz-question" tabindex="-1">${q.title}</h2><p>${q.subtitle}</p></div></div><div class="tasting-options ${q.kind}">${q.options.map((o, i) => `<button data-quiz-answer="${o.value}" aria-pressed="${quizAnswers[quizStep] === o.value}" style="--option-index:${i}"><span class="tasting-option-art">${o.image ? `<img src="${esc(o.image)}" alt="" width="260" height="260">` : menuIcon(o.icon)}</span><span class="tasting-option-copy"><strong>${o.label}</strong><small>${o.note}</small></span><span class="tasting-option-arrow" aria-hidden="true">${menuIcon("arrow")}</span></button>`).join("")}</div><div class="tasting-footer">${quizStep ? `<button data-quiz-back>${menuIcon("left")}Előző választás</button>` : "<span>A JÓ PÁROS EGY MEGÉRZÉSSEL KEZDŐDIK.</span>"}<span>${quizStep + 1} / 3</span></div></div>`;
    } else {
      const { cake, drink, vegan } = quizResult();
      const explanation = vegan
        ? `A vegán torta egészben rendelhető. ${drink?.category === "Tea" ? "Egy illatos teát ajánlunk mellé." : "A feketekávé tej nélkül kíséri."} A pontos étrendi igényeket egyeztetjük.`
        : quizAnswers[0] === "chocolate"
          ? "A csokoládé telt íze mellé egy korty ellenpont. Ketten egy kicsit többet adnak."
          : "Egy kis kontraszt, egy kis harmónia. Ez a két íz most a te pillanatodhoz talál egymásra.";
      $("#quiz").innerHTML =
        `${progress}<div class="tasting-screen tasting-result"><span class="tasting-result-kicker">EGY SZELET. EGY KORTY. A TE PILLANATOD.</span><h2 id="quiz-question" tabindex="-1">Szerintünk ti<br><em>jól meglesztek.</em></h2>${!cake || !drink ? '<p>Most nincs elérhető páros ezekkel a választásokkal. Az étlapon találsz további finomságokat.</p><button class="tasting-result-cta" data-quiz-menu>Felfedezem az étlapot ↗</button>' : `<div class="tasting-result-pair"><button class="tasting-result-product cake" data-quiz-detail="${esc(cake.id)}"><span><img src="${esc(cake.image)}" alt="${esc(cake.name)}" width="300" height="300"></span><small>${vegan ? "EGY EGÉSZ ÜNNEPRE" : "EGY SZELET ÖRÖM"}</small><strong>${esc(cake.name)}</strong></button><span class="tasting-result-and" aria-hidden="true">&</span><button class="tasting-result-product drink" data-quiz-detail="${esc(drink.id)}"><span><img src="${esc(drink.image)}" alt="${esc(drink.name)}" width="300" height="300"></span><small>A FINOM KÍSÉRŐ</small><strong>${esc(drink.name)}</strong></button></div><p class="tasting-result-explanation">${explanation}</p><button class="tasting-result-cta" data-quiz-add><span>${vegan ? "Összeállítom a vegán tortát" : "Jöhet a páros"}<small>${vegan ? "48–72 óra · az átvételt egyeztetjük" : money(priceValue(cake) + priceValue(drink)) + " · a két finomság együtt"}</small></span>${menuIcon("arrow")}</button>`}<div class="tasting-selections" aria-label="Választásaid módosítása">${quizQuestions.map((q, i) => `<button data-quiz-edit="${i}">${esc(q.options.find((o) => o.value === quizAnswers[i])?.label || "Választás")}${menuIcon("arrow")}</button>`).join("")}</div><div class="tasting-footer"><span>ÍZJEGYEK ALAPJÁN AJÁNLVA</span><button data-quiz-restart>Új párost keresek ${menuIcon("spark")}</button></div></div>`;
    }
    if ($("#pairing-dialog").open)
      $("#quiz-question").focus({ preventScroll: true });
    $("#pairing-dialog").scrollTop = 0;
  }

  // All dates are calculated in the café's timezone, including the preparation time on the first eligible day.
  function bucharestNow(instant = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Bucharest",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(instant);
    const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return new Date(
      Date.UTC(
        Number(v.year),
        Number(v.month) - 1,
        Number(v.day),
        Number(v.hour),
        Number(v.minute),
      ),
    );
  }
  const dateStr = (date) => date.toISOString().slice(0, 10);
  const hoursFor = (date) => {
    const d = new Date(date + "T12:00:00Z").getUTCDay();
    return d === 0 ? [11, 22] : d === 6 ? [9, 23] : [8, 23];
  };
  function earliestPickup(cake) {
    let t = bucharestNow(new Date(Date.now() + cake.prepHours * 3600000));
    t.setUTCSeconds(0, 0);
    if (t.getUTCMinutes() % 30)
      t.setUTCMinutes(Math.ceil(t.getUTCMinutes() / 30) * 30);
    let [open, close] = hoursFor(dateStr(t));
    if (t.getUTCHours() >= close) {
      t.setUTCDate(t.getUTCDate() + 1);
      [open] = hoursFor(dateStr(t));
      t.setUTCHours(open, 0, 0, 0);
    }
    if (t.getUTCHours() < open) t.setUTCHours(open, 0, 0, 0);
    return t;
  }
  function fillTimes() {
    const cake = cakeMap[$("#order-cake").value];
    if (!cake) return;
    const earliest = earliestPickup(cake),
      date = $("#order-date").value || dateStr(earliest),
      previous = $("#order-time").value;
    const [open, close] = hoursFor(date);
    let options = [];
    for (let hour = open; hour < close; hour++)
      for (const minute of [0, 30]) {
        const time =
          String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
        if (new Date(date + "T" + time + ":00Z") >= earliest)
          options.push(time);
      }
    $("#order-time").innerHTML = options
      .map((t) => `<option>${t}</option>`)
      .join("");
    if (options.includes(previous)) $("#order-time").value = previous;
  }
  function updateOrder() {
    const cake = cakeMap[$("#order-cake").value];
    if (!cake) return;
    $("#order-image").src = cake.image;
    $("#order-image").alt = cake.name;
    $("#order-preview-title").textContent = cake.name;
    $("#order-lead").textContent = cake.prepHours + " óra elkészítési idő";
    $("#order-description").textContent = cake.description;
    $("#order-allergens").innerHTML = (cake.allergens || [])
      .map((a) => `<span>${esc(a)}</span>`)
      .join("");
    $("#order-size").innerHTML = cake.variants
      .map(
        (v) =>
          `<option value="${esc(v.id)}">${esc(v.slicesHu)} · ${esc(v.weight)}</option>`,
      )
      .join("");
    const options =
      cake.id === "PROM-009"
        ? [
            "Standard recept",
            "Gluténmentes változat",
            "Laktózmentes változat",
            "Cukormentes változat",
            "Többféle mentes igény",
          ]
        : [
            cake.diets.includes("vegán")
              ? "Vegán recept"
              : cake.diets.includes("cukormentes")
                ? "Eritrittel édesített recept"
                : "Standard recept",
          ];
    $("#order-diet").innerHTML = options
      .map((d) => `<option>${esc(d)}</option>`)
      .join("");
    const earliest = earliestPickup(cake);
    $("#order-date").min = dateStr(earliest);
    if (!$("#order-date").value || $("#order-date").value < dateStr(earliest))
      $("#order-date").value = dateStr(earliest);
    $("#earliest-date").textContent =
      "Legkorábbi átvétel: " +
      new Intl.DateTimeFormat("hu-HU", {
        timeZone: "UTC",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(earliest) +
      " · " +
      cake.prepHours +
      " órás elkészítés.";
    updateOrderPrice();
    fillTimes();
    document.dispatchEvent(
      new CustomEvent("dessert:order-updated", { detail: { id: cake.id } }),
    );
  }
  function updateOrderPrice() {
    const cake = cakeMap[$("#order-cake").value],
      variant = cake?.variants.find((v) => v.id === $("#order-size").value);
    if (!variant) return;
    const custom = cake.id === "PROM-009" && $("#order-diet").selectedIndex > 0;
    $("#order-price").innerHTML =
      `<span>${custom ? "A mentes recept árát egyeztetjük" : "Tájékoztató tortaár"}<small>${custom ? "Standard változat: " + money(variantPrice(cake, variant)) : esc(variant.weight) + " · " + esc(variant.slicesHu)}</small></span><strong>${custom ? "Egyedi ár" : money(variantPrice(cake, variant))}</strong>`;
  }
  function selectOrder(id) {
    if (!cakeMap[id]) return;
    $$("dialog[open]").forEach((d) => d.close());
    $("#order-cake").value = id;
    updateOrder();
    openDialog($("#cake-order-dialog"));
    $("#cake-order-dialog").scrollTop = 0;
  }
  $("#order-cake").innerHTML = cakes
    .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`)
    .join("");
  $("#order-cake").value = "PROM-009";
  $("#order-cake").addEventListener("change", updateOrder);
  $("#order-size").addEventListener("change", updateOrderPrice);
  $("#order-diet").addEventListener("change", updateOrderPrice);
  $("#order-date").addEventListener("change", fillTimes);
  $("#cake-order").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const cake = cakeMap[data.cake],
      variant = cake.variants.find((v) => v.id === data.size);
    if (!available(cake)) {
      toast("Ez a torta most nem rendelhető. Válassz másik finomságot.");
      return;
    }
    if (new Date(data.date + "T" + data.time + ":00Z") < earliestPickup(cake)) {
      updateOrder();
      toast("Az átvételhez legalább " + cake.prepHours + " óra szükséges.");
      return;
    }
    const custom = cake.id === "PROM-009" && $("#order-diet").selectedIndex > 0;
    currentSummary = {
      type: "cake",
      cake: cake.name,
      variant: variant.slicesHu + " · " + variant.weight,
      diet: data.diet,
      date: data.date,
      time: data.time,
      name: data.name,
      phone: data.phone,
      message: data.message,
      notes: data.notes,
      price: custom ? null : variantPrice(cake, variant),
      createdAt: new Date().toISOString(),
      sent: false,
    };
    showSummary();
  });
  function summaryText(s) {
    if (s.type === "menu")
      return (
        "DESSZERTMŰHELY — ÉTLAPVÁLASZTÁS\n" +
        (s.table ? "Asztal: " + s.table + "\n" : "") +
        s.items
          .map(
            (p) =>
              p.quantity +
              " × " +
              p.name +
              " — " +
              money(p.unitPrice * p.quantity),
          )
          .join("\n") +
        "\nÖsszesen: " +
        money(s.total) +
        "\nAz elérhetőséget a pultnál egyeztetjük."
      );
    return (
      "DESSZERTMŰHELY — TORTARENDELÉSI IGÉNY\nTorta: " +
      s.cake +
      "\nMéret: " +
      s.variant +
      "\nVáltozat: " +
      s.diet +
      "\nÁtvétel: " +
      s.date +
      " " +
      s.time +
      "\nNév: " +
      s.name +
      "\nTelefon: " +
      s.phone +
      "\nFelirat: " +
      (s.message || "nincs") +
      "\nMegjegyzés: " +
      (s.notes || "nincs") +
      "\nTájékoztató ár: " +
      (s.price === null ? "egyeztetendő" : money(s.price)) +
      "\nÁtvétel: Desszertműhely, Bemutató, Bemutató.\nA rendelés a kávézó visszaigazolásával válik véglegessé."
    );
  }
  function showSummary() {
    const s = currentSummary;
    if (!s) return;
    if (s.type === "cake") $("#cake-order-dialog").close();
    const details =
      s.type === "cake"
        ? [
            ["Torta", s.cake],
            ["Méret", s.variant],
            ["Változat", s.diet],
            ["Átvétel", s.date + " · " + s.time],
            ["Név", s.name],
            ["Telefon", s.phone],
            [
              "Tájékoztató ár",
              s.price === null ? "Egyeztetendő" : money(s.price),
            ],
          ]
        : s.items
            .map((p) => [
              p.quantity + " × " + p.name,
              money(p.quantity * p.unitPrice),
            ])
            .concat([["Összesen", money(s.total)]]);
    $("#summary-content").innerHTML =
      `<div class="eyebrow">MÉG EGY PILLANTÁS</div><h2>${s.type === "cake" ? "Kezdődhet az ünnep." : "Egy jó választás."}</h2><p>${s.type === "cake" ? "Az igényed elkészült, de még nincs elküldve. Másold ki, töltsd le, vagy nézd át a bemutató rendelését." : "Ezt az összesítőt megmutathatod a pultnál. A választásod nincs elküldve a személyzetnek."}</p><div class="summary-data">${details.map(([label, value]) => `<div><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join("")}</div><textarea readonly aria-label="Másolható összesítő">${esc(summaryText(s))}</textarea><div class="summary-actions"><button class="button outline" data-copy-summary>Összesítő másolása ↗</button><button class="button outline" data-download-summary>Letöltés ↗</button></div><p class="small-note">${s.type === "cake" ? "Ez egy portfóliódemó. Nem küldünk rendelést." : "A rendeléshez szólj a személyzetnek. Online fizetés nincs bekötve."}</p>`;
    if (s.type === "cake")
      $("#summary-content").insertAdjacentHTML(
        "beforeend",
        `<button class="summary-edit-order" data-edit-cake-order>${menuIcon("left")}Vissza az adatokhoz</button>`,
      );
    openDialog($("#summary-dialog"));
  }
  function download(name, data, type = "application/json") {
    const blob = new Blob([data], { type }),
      url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderStudio() {
    $("#studio-content").innerHTML =
      `<div class="studio-stats"><div><strong>${cakes.length}</strong><span>EGÉSZ TORTA A KATALÓGUSBAN</span></div><div><strong>${menu.length}</strong><span>ÉTLAPTERMÉK</span></div><div><strong>${allProducts.filter((p) => !available(p)).length}</strong><span>IDEIGLENESEN SZÜNETELTETVE</span></div></div><div class="studio-layout"><div><h3>A kínálatod</h3><label class="search" style="width:100%;margin-bottom:15px"><input id="studio-search" type="search" placeholder="Termék keresése…" aria-label="Tulajdonosi termékkeresés"></label><div class="studio-list" id="studio-list"></div></div><div id="studio-editor" class="studio-editor"></div></div><div class="studio-actions"><button class="button outline" data-export-catalog>Katalógus exportálása JSON-ként ↗</button><button class="studio-reset" data-reset-studio>Próbamódosítások visszaállítása</button></div>`;
    renderStudioList("");
    renderStudioEditor();
  }
  function renderStudioList(search) {
    $("#studio-list").innerHTML = allProducts
      .filter((p) => normalize(p.name).includes(normalize(search)))
      .map(
        (p) =>
          `<button data-studio-product="${esc(p.id)}" class="${p.id === studioSelected ? "active" : ""}"><img src="${esc(p.image)}" alt=""><span>${esc(p.name)}<br><small style="margin:0;color:var(--muted)">${p.kind === "cake" ? "Egész torta" : esc(p.category)}</small></span><small>${available(p) ? esc(priceLabel(p)) : "Szünetel"}</small></button>`,
      )
      .join("");
  }
  function renderStudioEditor() {
    const p = current(productMap[studioSelected]);
    if (!p) return;
    const n = p.nutrition || {};
    $("#studio-editor").innerHTML =
      `<h3>${esc(p.name)}</h3><form id="studio-form"><label>Ár ${p.kind === "cake" && p.priceType === "kg" ? "(RON / kg)" : p.kind === "cake" ? "(legkisebb torta ára, RON)" : "(RON)"}<input type="number" min="0" max="10000" step="0.01" name="price" value="${priceValue(p)}" required></label><label class="checkbox-label"><input name="available" type="checkbox" ${available(p) ? "checked" : ""}>Elérhető a kínálatban</label><h4>Ellenőrzött tápértékek / 100 g vagy 100 ml</h4><p class="small-note">Csak hitelesített receptadatot adj meg. Az üresen hagyott érték nem jelenik meg számként.</p><div class="form-row">${[
        ["kcal", "Energia (kcal)"],
        ["protein", "Fehérje (g)"],
        ["carbs", "Szénhidrát (g)"],
        ["fat", "Zsír (g)"],
      ]
        .map(
          ([key, label]) =>
            `<label>${label}<input type="number" name="${key}" min="0" max="${key === "kcal" ? 1000 : 100}" step="0.1" value="${esc(n[key] ?? "")}"></label>`,
        )
        .join(
          "",
        )}</div><button class="button dark full" type="submit">Módosítás mentése helyben <span>↗</span></button><p class="small-note">A változás azonnal megjelenik a vendégoldalon ebben a böngészőben. Más eszközre nem szinkronizálódik.</p></form>`;
  }

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button,a");
    if (!b) return;
    const d = b.dataset;
    if (d.close !== undefined) {
      b.closest("dialog").close();
      return;
    }
    if (d.openPairing !== undefined) openPairing();
    if (d.editCakeOrder !== undefined) {
      $("#summary-dialog").close();
      openDialog($("#cake-order-dialog"));
    }
    if (d.mode) setMode(d.mode);
    if (d.menuMode) {
      setMode(d.menuMode);
      scrollTo("#menu-browse-bar");
    }
    if (d.menuCategory !== undefined) chooseMenuCategory(d.menuCategory);
    if (d.menuSort) {
      state.sort = d.menuSort;
      $("#menu-sort-dialog").close();
      renderProducts();
    }
    if (d.menuClear) clearMenuFilter(d.menuClear);
    if (d.diet) {
      $("#menu-diet-dialog").close();
      setDiet(d.diet);
      browseMenu();
    }
    if (d.jumpDiet) {
      setMode("whole");
      setDiet(d.jumpDiet);
      browseMenu();
    }
    if (d.favorite) toggleFavorite(d.favorite);
    if (d.detail) showProduct(d.detail);
    if (d.add) addProduct(d.add);
    if (d.order) selectOrder(d.order);
    if (d.detailOrder) selectOrder(d.detailOrder);
    if (d.detailMode) {
      detailMode = d.detailMode;
      renderDetail();
    }
    if (d.detailTab) {
      detailTab = d.detailTab;
      renderDetail();
    }
    if (d.detailPair) {
      addProduct(d.detailPair, false);
    }
    if (d.pairAdd) {
      addProduct(d.pairAdd, false);
      $("#pair-toast").hidden = true;
    }
    if (d.dismissPair !== undefined) $("#pair-toast").hidden = true;
    if (d.quantity) {
      const c = cart.find((x) => x.id === d.quantity);
      if (c) {
        c.quantity = Math.min(20, c.quantity + Number(d.diff));
        cart = cart.filter((x) => x.quantity > 0);
        saveCart();
        renderCart();
      }
    }
    if (d.remove) {
      cart = cart.filter((x) => x.id !== d.remove);
      saveCart();
      renderCart();
    }
    if (d.closeMenu !== undefined) {
      $("#cart-dialog").close();
      scrollTo("#menu");
    }
    if (d.closeOrder !== undefined) {
      $("#cart-dialog").close();
      scrollTo("#order");
    }
    if (d.resetFilters !== undefined) clearMenuFilter();
    if (d.wholeFilter !== undefined) {
      const diet = state.diet;
      setMode("whole");
      setDiet(diet);
      browseMenu();
    }
    if (
      d.quizAnswer &&
      quizQuestions[quizStep]?.options.some((o) => o.value === d.quizAnswer)
    ) {
      quizAnswers[quizStep] = d.quizAnswer;
      quizStep++;
      renderQuiz();
    }
    if (d.quizBack !== undefined) {
      quizStep = Math.max(0, quizStep - 1);
      renderQuiz();
    }
    if (d.quizRestart !== undefined) {
      quizStep = 0;
      quizAnswers = [];
      renderQuiz();
    }
    if (d.quizEdit !== undefined) {
      quizStep = Number(d.quizEdit);
      renderQuiz();
    }
    if (d.quizMenu !== undefined) {
      $("#pairing-dialog").close();
      scrollTo("#menu");
    }
    if (d.quizDetail) {
      $("#pairing-dialog").close();
      showProduct(d.quizDetail);
    }
    if (d.quizAdd !== undefined) {
      const r = quizResult();
      if (!r.cake || !r.drink) return;
      if (r.vegan) selectOrder(r.cake.id);
      else {
        if (
          [r.cake, r.drink].some(
            (p) => (cart.find((c) => c.id === p.id)?.quantity || 0) >= 20,
          )
        ) {
          toast("Egy termékből legfeljebb 20 választható.");
          return;
        }
        $("#pairing-dialog").close();
        addProduct(r.cake.id, false);
        addProduct(r.drink.id, false);
        renderCart();
        openDialog($("#cart-dialog"));
      }
    }
    if (d.copySummary !== undefined) {
      try {
        await navigator.clipboard.writeText(summaryText(currentSummary));
        toast("Az összesítőt a vágólapra másoltuk.");
      } catch {
        const area = $("#summary-content textarea");
        area.focus();
        area.select();
        toast("Jelöld ki és másold az összesítőt.");
      }
    }
    if (d.downloadSummary !== undefined)
      download(
        "dessert-igeny.txt",
        summaryText(currentSummary),
        "text/plain;charset=utf-8",
      );
    if (d.studioProduct) {
      studioSelected = d.studioProduct;
      $$("#studio-list button").forEach((x) =>
        x.classList.toggle(
          "active",
          x.dataset.studioProduct === studioSelected,
        ),
      );
      renderStudioEditor();
    }
    if (d.exportCatalog !== undefined)
      download(
        "dessert-katalogus.json",
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            cakes: cakes.map(current),
            menu: menu.map(current),
          },
          null,
          2,
        ),
      );
    if (d.resetStudio !== undefined) {
      overrides = {};
      write("catalog", overrides);
      renderStudio();
      renderProducts();
      updateOrder();
      toast("A forrásadatokat visszaállítottuk.");
    }
    if (b.id === "cart-summary") {
      if (cart.some((c) => !available(productMap[c.id]))) {
        toast(
          "Van nem elérhető termék a választásodban. Töröld az összesítéshez.",
        );
        return;
      }
      currentSummary = {
        type: "menu",
        table: $("#table-number")?.value || "",
        items: cart.map((c) => ({
          name: productMap[c.id].name,
          quantity: c.quantity,
          unitPrice: priceValue(productMap[c.id]),
        })),
        total: cart.reduce(
          (t, c) => t + priceValue(productMap[c.id]) * c.quantity,
          0,
        ),
        sent: false,
      };
      $("#cart-dialog").close();
      showSummary();
    }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id === "studio-search") renderStudioList(e.target.value);
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "studio-form") return;
    e.preventDefault();
    const f = new FormData(e.target),
      nutrition = {};
    ["kcal", "protein", "carbs", "fat"].forEach((k) => {
      nutrition[k] = f.get(k) === "" ? "" : Number(f.get(k));
    });
    overrides[studioSelected] = {
      priceOverride: Number(f.get("price")),
      available: f.has("available"),
      nutrition,
    };
    write("catalog", overrides);
    renderProducts();
    updateOrderPrice();
    renderStudioList($("#studio-search").value);
    toast("A próbamódosítás helyben elmentve.");
  });
  $("#menu-sort-open").addEventListener("click", () =>
    openDialog($("#menu-sort-dialog")),
  );
  $("#menu-categories-open").addEventListener("click", () =>
    openDialog($("#menu-category-dialog")),
  );
  $("#menu-diet-open").addEventListener("click", () =>
    openDialog($("#menu-diet-dialog")),
  );
  $("#menu-back-categories").addEventListener("click", () => {
    scrollTo("#menu-category-index");
    $("#menu-categories button").focus({ preventScroll: true });
  });
  $(".menu-mode-tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const buttons = $$("[data-mode]", $(".menu-mode-tabs")),
      index = buttons.indexOf(e.target);
    if (index < 0) return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : (index + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) %
            buttons.length;
    setMode(buttons[next].dataset.mode);
    buttons[next].focus();
  });
  $("#menu-sort-dialog").addEventListener("keydown", (e) => {
    if (!["ArrowUp", "ArrowDown"].includes(e.key)) return;
    const buttons = $$("[data-menu-sort]"),
      index = buttons.indexOf(e.target);
    if (index < 0) return;
    e.preventDefault();
    buttons[
      (index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) %
        buttons.length
    ].focus();
  });
  const favoritesToggle = () => {
    state.favorites = !state.favorites;
    state.category = "all";
    renderProducts();
    browseMenu();
  };
  $("#filter-favorites").addEventListener("click", favoritesToggle);
  $(".favorites-toggle").addEventListener("click", favoritesToggle);
  $("#cart-open").addEventListener("click", () => {
    renderCart();
    openDialog($("#cart-dialog"));
  });
  $("#privacy-open").addEventListener("click", () =>
    openDialog($("#privacy-dialog")),
  );
  $("#studio-open").addEventListener("click", () => {
    renderStudio();
    openDialog($("#studio-dialog"));
  });
  $("#clear-local").addEventListener("click", () => {
    ["favorites", "cart", "catalog"].forEach((k) =>
      localStorage.removeItem("dessert-" + k),
    );
    favorites = [];
    cart = [];
    overrides = {};
    state.favorites = false;
    $("#filter-favorites").classList.remove("active");
    renderProducts();
    updateCartCount();
    updateOrderPrice();
    toast("A helyi adatokat töröltük.");
  });
  $("#nav-toggle").addEventListener("click", () => {
    const on = $("#navigation").classList.toggle("open");
    $("#nav-toggle").setAttribute("aria-expanded", String(on));
  });
  $$("#navigation a").forEach((a) =>
    a.addEventListener("click", () => {
      $("#navigation").classList.remove("open");
      $("#nav-toggle").setAttribute("aria-expanded", "false");
    }),
  );
  $$("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          dialog.close();
      }
    });
    dialog.addEventListener("close", () => {
      if (dialog.id === "summary-dialog") {
        currentSummary = null;
        $("#summary-content").innerHTML = "";
      }
    });
  });
  const syncModalScroll = () =>
    document.body.classList.toggle(
      "has-modal",
      !!document.querySelector("dialog[open]"),
    );
  const modalObserver = new MutationObserver(syncModalScroll);
  $$("dialog").forEach((dialog) =>
    modalObserver.observe(dialog, {
      attributes: true,
      attributeFilter: ["open"],
    }),
  );
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      }),
    { threshold: 0.08 },
  );
  $$(
    ".section-heading,.freefrom-intro,.freefrom-copy,.story-art,.story-copy,.visit>div,.pairing-layout>div:first-child",
  ).forEach((el) => {
    el.classList.add("reveal");
    observer.observe(el);
  });
  document.addEventListener("dessert:choose-cake", (e) => {
    const id = e.detail.id;
    if (cakeMap[id]) {
      $("#order-cake").value = id;
      updateOrder();
    }
  });
  document.addEventListener("dessert:order", (e) => selectOrder(e.detail.id));
  document.addEventListener("dessert:add", (e) => addProduct(e.detail.id));
  document.addEventListener("dessert:product", (e) => showProduct(e.detail.id));
  cart = cart.filter(
    (c) =>
      productMap[c.id] &&
      Number.isInteger(c.quantity) &&
      c.quantity > 0 &&
      c.quantity <= 20,
  );
  setMode("slice");
  renderQuiz();
  updateOrder();
  updateCartCount();
})();
