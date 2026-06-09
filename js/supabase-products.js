window.blazeProductsReady = (async () => {
  const sb = window.sb || window.supabaseClient;

  if (!sb) {
    console.error("supabase-products.js: window.sb not found.");
    window.BLAZE_PRODUCTS = [];
    return false;
  }

  function getStock(row) {
    const sizeStock = row.size_stock || row.stock_by_size || null;

    if (sizeStock && typeof sizeStock === "object") {
      return Object.values(sizeStock).reduce((sum, value) => sum + (Number(value) || 0), 0);
    }

    if (typeof sizeStock === "string") {
      try {
        const parsed = JSON.parse(sizeStock);
        if (parsed && typeof parsed === "object") {
          return Object.values(parsed).reduce((sum, value) => sum + (Number(value) || 0), 0);
        }
      } catch (_) {}
    }

    return Number(row.stock || row.quantity || 0) || 0;
  }

  try {
    // ВАЖНО: select("*") е нарочно.
    // Преди тук се избираше колоната "stock". Ако в таблицата няма такава колона,
    // Supabase връща грешка и window.BLAZE_PRODUCTS остава празен.
    const { data, error } = await sb
      .from("products")
      .select("*")
      .order("id", { ascending: true });

    if (error) {
      console.error("supabase-products.js fetch error:", error);
      window.BLAZE_PRODUCTS = [];
      return false;
    }

    window.BLAZE_PRODUCTS = (data || []).map((row) => ({
      id: row.id,
      name: row.name || "",
      description: row.description || "",
      price: Number(row.price || 0),
      image_url: row.image_url || row.image || row.img || "",
      video_url: row.video_url || row.video || row.model_url || row.three_d_url || row.threeDUrl || row["3d_url"] || "",
      category: row.category || "",
      audience: row.audience || row.category || "",
      product_type: row.product_type || row.type || "",
      main_category: row.main_category || row.mainCategory || "",
      subcategory: row.subcategory || row.sub_category || "",
      size_stock: row.size_stock || row.stock_by_size || null,
      stock: getStock(row)
    }));

    console.log("BLAZE_PRODUCTS loaded:", window.BLAZE_PRODUCTS.length, window.BLAZE_PRODUCTS);
    return true;
  } catch (err) {
    console.error("supabase-products.js unexpected error:", err);
    window.BLAZE_PRODUCTS = [];
    return false;
  }
})();
