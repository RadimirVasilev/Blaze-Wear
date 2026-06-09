document.addEventListener("DOMContentLoaded", async () => {
  const supabase = window.sb || window.supabaseClient;
  const grid = document.getElementById("blazeProductsGrid");
  const countEl = document.getElementById("blazeProductsCount");
  const searchInput = document.getElementById("blazeSearch");
  const filterWrap = document.getElementById("blazeAudienceFilters");

  if (!grid) return;

  const FALLBACK_IMAGE = "https://via.placeholder.com/700x900/321103/ffffff?text=Blaze+Wear";
  let products = [];
  let activeAudience = "all";
  let searchTerm = "";

  function normalize(value) {
    return String(value || "").trim().toLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatPrice(value) {
    return `€${Number(value || 0).toFixed(2)}`;
  }

  function getProductImage(product) {
    const image = String(product?.image_url || product?.image || product?.img || product?.photo_url || "").trim();
    return image || FALLBACK_IMAGE;
  }

  function getProductName(product) {
    return product?.name || product?.title || product?.product_name || "Blaze Wear продукт";
  }

  function isBlazeWearProduct(product) {
    const flag = String(product?.is_blaze_wear ?? "").trim().toLowerCase();
    const collection = normalize(product?.collection || product?.collection_slug || product?.tag || "");

    return product?.is_blaze_wear === true ||
      flag === "true" ||
      flag === "1" ||
      collection === "blaze-wear" ||
      collection === "blazewear";
  }

  function getAudience(product) {
    return normalize(product?.audience || product?.category || product?.gender || product?.for_gender || "men");
  }

  function getAudienceLabel(audience) {
    const a = normalize(audience);
    if (["women", "woman", "female", "womens", "жени", "жена", "дамски"].includes(a)) return "Жени";
    if (["kids", "kid", "child", "children", "деца", "дете", "детски"].includes(a)) return "Деца";
    return "Мъже";
  }

  function getProductUrl(product) {
    const id = encodeURIComponent(product?.id || product?.slug || "");
    const audience = getAudience(product);

    if (["women", "woman", "female", "womens", "жени", "жена", "дамски"].includes(audience)) {
      return `productWoman.html?id=${id}`;
    }

    if (["kids", "kid", "child", "children", "деца", "дете", "детски"].includes(audience)) {
      return `productKids.html?id=${id}`;
    }

    return `productMen.html?id=${id}`;
  }

  function productMatches(product) {
    const audience = getAudience(product);
    if (activeAudience !== "all" && audience !== activeAudience) return false;

    if (searchTerm) {
      const haystack = normalize([
        product.name,
        product.description,
        product.category,
        product.audience,
        product.product_type,
        product.main_category,
        product.subcategory,
      ].join(" "));

      const parts = normalize(searchTerm).split(/\s+/).filter(Boolean);
      if (!parts.every(part => haystack.includes(part))) return false;
    }

    return true;
  }

  function render() {
    const visible = products.filter(productMatches);

    if (countEl) {
      countEl.textContent = visible.length
        ? `Показани продукти: ${visible.length}`
        : "Няма продукти по тези филтри.";
    }

    if (!visible.length) {
      grid.innerHTML = `<p class="blaze-empty">Предстои да се добавят продукти.</p>`;
      return;
    }

    grid.innerHTML = visible.map(product => {
      const name = escapeHtml(getProductName(product));
      const image = escapeHtml(getProductImage(product));
      const url = escapeHtml(getProductUrl(product));
      const price = formatPrice(product.price);
      const tag = escapeHtml(getAudienceLabel(getAudience(product)));

      return `
        <article class="blaze-product-card">
          <span class="blaze-product-tag">${tag}</span>
          <a href="${url}" class="blaze-product-thumb">
            <img src="${image}" alt="${name}" loading="lazy">
          </a>
          <div class="blaze-product-meta">
            <h3 class="blaze-product-name">${name}</h3>
            <div class="blaze-product-price">${price}</div>
          </div>
        </article>
      `;
    }).join("");
  }

  function bindFilters() {
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchTerm = searchInput.value || "";
        render();
      });
    }

    if (filterWrap) {
      filterWrap.querySelectorAll("button[data-filter]").forEach(button => {
        button.addEventListener("click", () => {
          activeAudience = button.dataset.filter || "all";
          filterWrap.querySelectorAll("button[data-filter]").forEach(btn => btn.classList.remove("active"));
          button.classList.add("active");
          render();
        });
      });
    }
  }

  try {
    if (!supabase) {
      grid.innerHTML = `<p class="blaze-empty">Грешка: Supabase не е зареден.</p>`;
      return;
    }

    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      grid.innerHTML = `<p class="blaze-empty">Грешка при зареждане на продуктите.</p>`;
      if (countEl) countEl.textContent = "Възникна грешка.";
      return;
    }

    products = Array.isArray(data)
      ? data.filter(item => item && item.id && Number(item.price || 0) >= 0 && isBlazeWearProduct(item))
      : [];
    bindFilters();
    render();
  } catch (error) {
    console.error(error);
    grid.innerHTML = `<p class="blaze-empty">Възникна неочаквана грешка.</p>`;
    if (countEl) countEl.textContent = "Възникна грешка.";
  }
});
