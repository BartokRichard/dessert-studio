"use strict";
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const dispatch = (type, id) =>
    document.dispatchEvent(
      new CustomEvent("dessert:" + type, { detail: { id } }),
    );
  const money = (n) =>
    new Intl.NumberFormat("hu-HU", { maximumFractionDigits: 2 }).format(n) +
    " RON";
  const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const modulo = (i, n) => ((i % n) + n) % n;
  const flavors = [
    {
      key: "raspberry",
      name: "Málnás sajttorta",
      cake: "PROM-009",
      menu: "MB-3678",
      word: "málna.",
      eyebrow: "GYÜMÖLCSÖS. SELYMES. SZERETHETŐ.",
      note: "Üde málna.<br>Selymes krém.<br>Az a bizonyos első falat.",
      price: 14,
      background: "#542b3a",
      paper: "#f1ded9",
      gap: 72,
      layers: [
        ["Málnás topping", "A gyümölcsös, üde első találkozás."],
        ["Mascarponés krém", "Krémsajt, mascarpone és tejszínhab."],
        ["Vajas kekszalap", "A finom roppanás a végén."],
      ],
      detail:
        "Kekszes alap, mascarpone, krémsajt, tejszín és málna. Glutén-, laktóz- és cukormentes receptváltozat külön egyeztethető.",
    },
    {
      key: "pistachio",
      name: "Pisztácia–fehércsoki",
      cake: "PROM-008",
      menu: "MB-3672",
      word: "pisztácia.",
      eyebrow: "EGY CSIPET LUXUS. EGY NAGY KEDVENC.",
      note: "Valódi pisztácia.<br>Lágy fehércsoki.<br>Nehéz ellenállni.",
      price: 20,
      background: "#3f4b36",
      paper: "#e3e6d0",
      gap: 55,
      layers: [
        ["Pisztáciás mousse", "Pisztáciapasztával, selymesen."],
        ["Pisztáciás tortalap", "A jellegzetes, diós karakter."],
        ["Fehércsoki mousse", "Lágy fehér csokoládés krém."],
        ["Kakaós tortalap", "Kakaós alap, tökéletes ellenpont."],
      ],
      detail:
        "Pisztáciás és kakaós tortalap, fehér csokoládé mousse, pisztáciapasztás mousse. A tejtermékeket és dióféléket is ellenőrizd az allergénlapon.",
    },
    {
      key: "chocolate",
      name: "Tripla csokoládé",
      cake: "PROM-005",
      menu: "MB-2269",
      word: "csokoládé.",
      eyebrow: "HÁROMSZOR CSOKI. VÉGTELEN ÖRÖM.",
      note: "Ét. Tej. Fehér.<br>Három csokoládé.<br>Egy tökéletes pillanat.",
      price: 17,
      background: "#3b2824",
      paper: "#ecded1",
      gap: 46,
      layers: [
        ["Csokoládéglazúr", "A csokoládés befejezés."],
        ["Fehércsoki mousse", "A lágy, világos réteg."],
        ["Tejcsokoládé mousse", "Selymes, krémes csokoládé."],
        ["Étcsokoládé mousse", "A mélyebb csokoládés íz."],
        ["Kakaós tortalap", "A három mousse közös alapja."],
      ],
      detail:
        "Kakaós tortalap, ét-, tej- és fehér csokoládé mousse, csokoládéglazúr. Egy szeletben három különböző csokoládés világ.",
    },
  ];
  let flavorIndex = 0,
    heroProgress = 0,
    anatomyProgress = 0,
    lastSwipe = 0;
  const activeFlavor = () => flavors[flavorIndex];
  function renderPhoto(target, flavor, progress = 0, kind = "anatomy") {
    target.dataset.flavor = flavor.key;
    target.dataset.volumeKind = kind;
    target.dataset.volumeProgress = String(progress);
    if (!target.querySelector(".intact-slice"))
      target.innerHTML =
        '<img class="intact-slice" alt="" draggable="false" width="1254" height="1254"><div class="cake-volume-host"></div>';
    target.querySelector(".intact-slice").src =
      `assets/slice-${flavor.key}.webp`;
    window.DessertCakeVolumes?.mount(target, flavor.key, progress, kind);
    target.setAttribute(
      "aria-label",
      flavor.name + " — " + flavor.layers.map((l) => l[0]).join(", "),
    );
    target.setAttribute("role", "img");
  }
  function volumeProgress(target, value) {
    target.dataset.volumeProgress = String(value);
    window.DessertCakeVolumes?.progress(target, value);
  }
  function openHero(value) {
    heroProgress = value;
    volumeProgress($("#hero-slice"), value);
    $("#experience-hero").classList.toggle("is-exploded", value > 30);
    $("#hero-layer-callouts").setAttribute("aria-hidden", String(value <= 30));
    $("#hero-explode").setAttribute("aria-pressed", String(value > 30));
    $("#hero-explode").innerHTML =
      `<span class="expand-icon">${value > 30 ? "↙" : "↗"}</span><span>${value > 30 ? "Újra egy falat" : "Nézz a rétegek közé"}<small>${value > 30 ? "ÉRINTSD MEG ÚJRA" : "ÉRINTSD MEG A SZELETET"}</small></span>`;
  }
  function openAnatomy(value, scrub = false) {
    anatomyProgress = value;
    $("#anatomy-slice").classList.toggle("scrubbing", scrub);
    volumeProgress($("#anatomy-slice"), value);
    $("#anatomy-scene").classList.toggle("is-exploded", value > 20);
    $("#anatomy-labels").setAttribute("aria-hidden", String(value <= 20));
    $$("#anatomy-labels button").forEach(
      (b) => (b.tabIndex = value > 20 ? 0 : -1),
    );
    $("#anatomy-range").value = value;
    $("#anatomy-open").setAttribute("aria-pressed", String(value > 30));
    $("#anatomy-open").innerHTML =
      `<span>${value > 30 ? "↙" : "↗"}</span> ${value > 30 ? "Újra egy ellenállhatatlan szelet" : "Nyisd szét a szeletet"}`;
  }
  function renderFlavor(direction = 0) {
    const f = activeFlavor();
    $("#experience-hero").dataset.flavor = f.key;
    $("#experience-hero").style.setProperty("--flavor", f.background);
    $("#hero-flavor-name").textContent = f.name;
    $("#hero-flavor-eyebrow").textContent = f.eyebrow;
    $("#hero-flavor-price").textContent = money(f.price) + " / szelet";
    $("#hero-counter").innerHTML =
      String(flavorIndex + 1).padStart(2, "0") + " <i>/ 03</i>";
    $("#hero-taste-note").innerHTML = f.note;
    renderPhoto($("#hero-slice"), f, 0, "hero");
    const left = flavors[modulo(flavorIndex - 1, 3)],
      right = flavors[modulo(flavorIndex + 1, 3)];
    $("#hero-slide-prev").innerHTML =
      `<img src="assets/slice-${left.key}.webp" alt="${esc(left.name)}" draggable="false"><span>${esc(left.name)}</span>`;
    $("#hero-slide-next").innerHTML =
      `<img src="assets/slice-${right.key}.webp" alt="${esc(right.name)}" draggable="false"><span>${esc(right.name)}</span>`;
    if (direction) {
      $("#hero-slice").style.setProperty("--entry", direction * 80 + "px");
      $("#hero-slice").classList.remove("slice-arriving");
      void $("#hero-slice").offsetWidth;
      $("#hero-slice").classList.add("slice-arriving");
    }
    openHero(0);
    $("#hero-layer-callouts").innerHTML = f.layers
      .map(
        (l, i) =>
          `<span style="--label-i:${i};--label-count:${f.layers.length}"><b>0${i + 1}</b>${esc(l[0])}</span>`,
      )
      .join("");
    $("#anatomy-flavors").innerHTML = flavors
      .map(
        (x, i) =>
          `<button class="${i === flavorIndex ? "active" : ""}" data-flavor-choice="${i}" aria-pressed="${i === flavorIndex}"><img src="assets/slice-${x.key}.webp" alt="" draggable="false"><span>${esc(x.name)}</span></button>`,
      )
      .join("");
    $(".photo-anatomy").style.setProperty("--anatomy-bg", f.paper);
    $("#anatomy-word").textContent = f.word;
    renderPhoto($("#anatomy-slice"), f, anatomyProgress);
    $("#anatomy-labels").innerHTML = f.layers
      .map(
        (l, i) =>
          `<button class="anatomy-layer-label side-${i % 2 ? "right" : "left"}" style="--label-i:${i};--label-count:${f.layers.length}" data-anatomy-layer="${i}"><span>0${i + 1}</span><strong>${esc(l[0])}</strong><small>${esc(l[1])}</small></button>`,
      )
      .join("");
    $("#anatomy-description").innerHTML =
      `<div><span>EZT REJTI A ${f.name.toLocaleUpperCase("hu")}</span><p>${esc(f.detail)}</p></div><button data-anatomy-product="${f.cake}">Részletek & rendelés <span>↗</span></button>`;
    openAnatomy(anatomyProgress);
  }
  function chooseFlavor(i, direction = 1) {
    flavorIndex = modulo(i, 3);
    renderFlavor(direction);
  }
  function swipe(element, onSwipe) {
    let start = null;
    element.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    element.addEventListener("pointermove", (e) => {
      if (!start) return;
      const dx = e.clientX - start.x,
        dy = e.clientY - start.y;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12)
        element.style.setProperty(
          "--drag",
          Math.max(-90, Math.min(90, dx * 0.35)) + "px",
        );
    });
    const finish = (e) => {
      if (!start) return;
      const dx = e.clientX - start.x,
        dy = e.clientY - start.y;
      start = null;
      element.style.setProperty("--drag", "0px");
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        lastSwipe = Date.now();
        onSwipe(dx < 0 ? 1 : -1);
      }
    };
    element.addEventListener("pointerup", finish);
    element.addEventListener("pointercancel", () => {
      start = null;
      element.style.setProperty("--drag", "0px");
    });
    element.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        onSwipe(e.key === "ArrowRight" ? 1 : -1);
      }
    });
  }
  $("#hero-prev").addEventListener("click", () =>
    chooseFlavor(flavorIndex - 1, -1),
  );
  $("#hero-next").addEventListener("click", () =>
    chooseFlavor(flavorIndex + 1, 1),
  );
  $("#hero-slide-prev").addEventListener("click", () => {
    if (Date.now() - lastSwipe > 350) chooseFlavor(flavorIndex - 1, -1);
  });
  $("#hero-slide-next").addEventListener("click", () => {
    if (Date.now() - lastSwipe > 350) chooseFlavor(flavorIndex + 1, 1);
  });
  $("#hero-explode").addEventListener("click", () =>
    openHero(heroProgress > 30 ? 0 : 100),
  );
  $("#hero-slice").addEventListener("click", () => {
    if (Date.now() - lastSwipe > 350) openHero(heroProgress > 30 ? 0 : 100);
  });
  $("#hero-add").addEventListener("click", () =>
    dispatch("add", activeFlavor().menu),
  );
  $("#hero-order").addEventListener("click", () =>
    dispatch("order", activeFlavor().cake),
  );
  $("#anatomy-open").addEventListener("click", () =>
    openAnatomy(anatomyProgress > 30 ? 0 : 100),
  );
  $("#anatomy-slice").addEventListener("click", () =>
    openAnatomy(anatomyProgress > 30 ? 0 : 100),
  );
  $("#anatomy-range").addEventListener("input", (e) =>
    openAnatomy(Number(e.target.value), true),
  );
  $("#anatomy-range").addEventListener("change", () =>
    $("#anatomy-slice").classList.remove("scrubbing"),
  );
  swipe($("#slice-carousel"), (direction) =>
    chooseFlavor(flavorIndex + direction, direction),
  );

  // An infinite photo carousel: five neighboring cakes move on a shallow circular arc.
  const cakes = window.DESSERT_CAKES;
  let cakeIndex = cakes.findIndex((c) => c.id === $("#order-cake").value);
  if (cakeIndex < 0) cakeIndex = 8;
  const shortName = (c) => c.nameHu.replace(" (vörös bársony torta)", "");
  function updateOrderChoices() {
    const c = cakes.find((c) => c.id === $("#order-cake").value);
    if (!c) return;
    $("#order-selected-name").textContent = shortName(c);
    $("#size-choices").innerHTML = [...$("#order-size").options]
      .map(
        (o, i) =>
          `<button type="button" data-size-choice="${esc(o.value)}" aria-pressed="${o.selected}" class="${o.selected ? "active" : ""}"><strong>${esc(o.text.split(" · ")[0])}</strong><span>${esc(o.text.split(" · ")[1] || "")}</span><i>${i === 0 ? "EGY KISEBB ÜNNEP" : i === 1 ? "MEGOSZTANI JÓ" : "MINDENKI KAP BELŐLE"}</i></button>`,
      )
      .join("");
    $("#diet-choices").innerHTML = [...$("#order-diet").options]
      .map(
        (o, i) =>
          `<button type="button" data-recipe-choice="${i}" aria-pressed="${o.selected}" class="${o.selected ? "active" : ""}">${esc(o.text)}</button>`,
      )
      .join("");
  }
  function renderCakeCarousel() {
    const c = cakes[cakeIndex];
    if (!$("#cake-carousel").children.length)
      $("#cake-carousel").innerHTML = cakes
        .map(
          (cake, idx) =>
            `<button class="cake-orbit-card offstage" data-carousel-cake="${idx}" aria-label="${esc(shortName(cake))} rendelése" aria-haspopup="dialog" tabindex="-1"><span class="cake-card-disk"><img src="${esc(cake.image)}" alt="${esc(shortName(cake))}" draggable="false" loading="lazy"><span class="cake-card-order-hint">Megtervezem az ünnepet <span>↗</span></span></span><span class="cake-card-name">${esc(shortName(cake))}</span></button>`,
        )
        .join("");
    $$(".cake-orbit-card").forEach((card, idx) => {
      const distance =
        modulo(idx - cakeIndex + Math.floor(cakes.length / 2), cakes.length) -
        Math.floor(cakes.length / 2);
      const offset = Math.max(-3, Math.min(3, distance));
      card.style.setProperty("--offset", offset);
      card.style.setProperty("--abs", Math.abs(offset));
      card.classList.toggle("selected", distance === 0);
      card.classList.toggle("offstage", Math.abs(distance) > 2);
      card.setAttribute("aria-pressed", String(distance === 0));
      card.setAttribute("aria-hidden", String(Math.abs(distance) > 2));
      card.tabIndex = Math.abs(distance) < 2 ? 0 : -1;
    });
    $("#cake-carousel-counter").textContent =
      String(cakeIndex + 1).padStart(2, "0") + " / " + cakes.length;
    $("#cake-carousel-name").textContent = shortName(c);
    $("#cake-carousel-meta").textContent =
      c.catHu + " · " + c.prepHours + " óra elkészítés";
    $("#cake-carousel-dots").innerHTML = Array.from({ length: 7 }, (_, i) => {
      const delta = i - 3,
        idx = modulo(cakeIndex + delta, cakes.length);
      return `<button class="${delta === 0 ? "active" : ""}" data-carousel-cake="${idx}" aria-label="${esc(shortName(cakes[idx]))}" aria-current="${delta === 0 ? "true" : "false"}"></button>`;
    }).join("");
    updateOrderChoices();
  }
  function chooseCake(index) {
    cakeIndex = modulo(index, cakes.length);
    dispatch("choose-cake", cakes[cakeIndex].id);
    renderCakeCarousel();
  }
  $("#cake-prev").addEventListener("click", () => chooseCake(cakeIndex - 1));
  $("#cake-next").addEventListener("click", () => chooseCake(cakeIndex + 1));
  swipe($("#cake-carousel"), (direction) => chooseCake(cakeIndex + direction));
  $("#change-cake").addEventListener("click", () => {
    $("#cake-order-dialog").close();
    openCakePicker();
  });
  function renderPicker(search = "") {
    const n = (s) =>
      s
        .toLocaleLowerCase("hu")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    const filtered = cakes.filter((c) =>
      n(c.nameHu + " " + c.descHu + " " + c.labels.join(" ")).includes(
        n(search),
      ),
    );
    $("#cake-picker-grid").innerHTML =
      filtered
        .map(
          (c) =>
            `<button data-picker-cake="${cakes.indexOf(c)}" class="${c.id === cakes[cakeIndex].id ? "active" : ""}"><img src="${esc(c.image)}" alt="${esc(shortName(c))}" loading="lazy"><span>${esc(shortName(c))}</span><small>${c.prepHours} óra · ${esc(c.catHu)}</small></button>`,
        )
        .join("") || "<p>Erre az ízre most nincs találat.</p>";
  }
  function openCakePicker() {
    $("#cake-picker-search").value = "";
    renderPicker();
    $("#cake-picker-dialog").showModal();
  }
  $("#all-cakes-open").addEventListener("click", openCakePicker);
  $("#cake-picker-search").addEventListener("input", (e) =>
    renderPicker(e.target.value),
  );
  document.addEventListener("dessert:order-updated", (e) => {
    const i = cakes.findIndex((c) => c.id === e.detail.id);
    if (i >= 0) {
      cakeIndex = i;
      renderCakeCarousel();
    }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.flavorChoice !== undefined)
      chooseFlavor(Number(b.dataset.flavorChoice));
    if (b.dataset.anatomyLayer !== undefined) {
      openAnatomy(100);
      $$(".anatomy-layer-label").forEach((x) =>
        x.classList.toggle("focused", x === b),
      );
      window.DessertCakeVolumes?.focus(
        $("#anatomy-slice"),
        Number(b.dataset.anatomyLayer),
      );
    }
    if (b.dataset.anatomyProduct) dispatch("product", b.dataset.anatomyProduct);
    if (b.dataset.carouselCake !== undefined && Date.now() - lastSwipe > 350) {
      const index = Number(b.dataset.carouselCake);
      chooseCake(index);
      if (b.classList.contains("cake-orbit-card"))
        dispatch("order", cakes[cakeIndex].id);
    }
    if (b.dataset.pickerCake !== undefined) {
      chooseCake(Number(b.dataset.pickerCake));
      $("#cake-picker-dialog").close();
      dispatch("order", cakes[cakeIndex].id);
    }
    if (b.dataset.sizeChoice) {
      $("#order-size").value = b.dataset.sizeChoice;
      $("#order-size").dispatchEvent(new Event("change", { bubbles: true }));
      updateOrderChoices();
    }
    if (b.dataset.recipeChoice !== undefined) {
      $("#order-diet").selectedIndex = Number(b.dataset.recipeChoice);
      $("#order-diet").dispatchEvent(new Event("change", { bubbles: true }));
      updateOrderChoices();
    }
  });
  const heroObserver = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      $(".header").classList.toggle("hero-header", entry.isIntersecting);
    },
    { threshold: 0.1 },
  );
  heroObserver.observe($("#experience-hero"));
  let anatomyEntered = false;
  const anatomyObserver = new IntersectionObserver(
    (entries) => {
      if (!anatomyEntered && entries.some((e) => e.isIntersecting)) {
        anatomyEntered = true;
        $(".photo-anatomy").classList.add("entered");
        if (!reduced) setTimeout(() => openAnatomy(100), 1000);
        anatomyObserver.disconnect();
      }
    },
    { threshold: 0.3 },
  );
  anatomyObserver.observe($("#anatomy-scene"));
  renderFlavor();
  renderCakeCarousel();
})();
