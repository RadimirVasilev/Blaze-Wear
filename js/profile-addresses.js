/* profile-addresses.js — Supabase delivery addresses for BlazeWear */
(() => {
  function getSupabase() {
    return window.sb || window.supabaseClient;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function showMessage(message, isError = false) {
    const msg = document.getElementById("bwAddressMsg");
    if (!msg) return;

    msg.textContent = message;
    msg.style.color = isError ? "#ff6b6b" : "#ffb36b";

    if (message) {
      window.setTimeout(() => {
        if (msg.textContent === message) msg.textContent = "";
      }, 3000);
    }
  }

  async function getCurrentUser() {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return data?.user || null;
  }

  async function fetchAddresses() {
    const supabase = getSupabase();
    const user = await getCurrentUser();
    if (!supabase || !user) return { profile: null, addresses: [] };

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, phone, address")
      .eq("id", user.id)
      .maybeSingle();

    const { data: addresses, error } = await supabase
      .from("user_addresses")
      .select("id, full_name, phone, city, address, extra_info, postal_code, is_default, created_at")
      .eq("user_id", user.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw error;

    return { profile, addresses: addresses || [] };
  }

  function renderAddressRows(profile, addresses) {
    const tbody = document.getElementById("bwAddressesTableBody");
    if (!tbody) return;

    const profileAddress = profile?.address ? {
      id: "profile",
      full_name: profile.full_name || "—",
      phone: profile.phone || "—",
      city: "—",
      address: profile.address,
      extra_info: "Основен адрес от профила",
      postal_code: "—",
      isProfile: true
    } : null;

    const allRows = [
      ...(profileAddress ? [profileAddress] : []),
      ...(addresses || [])
    ];

    if (!allRows.length) {
      tbody.innerHTML = `
        <tr>
          <td class="bw-address-empty" colspan="7">Все още няма запазени адреси.</td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = allRows.map((item) => `
      <tr>
        <td>${escapeHtml(item.full_name || "—")}</td>
        <td>${escapeHtml(item.phone || "—")}</td>
        <td>${escapeHtml(item.city || "—")}</td>
        <td>${escapeHtml(item.address || "—")}</td>
        <td>${escapeHtml(item.extra_info || "—")}</td>
        <td>${escapeHtml(item.postal_code || "—")}</td>
        <td>
          ${item.isProfile
            ? `<span class="bw-address-tag">Профил</span>`
            : `<button class="bw-address-delete" type="button" data-address-id="${escapeHtml(item.id)}">Изтрий</button>`
          }
        </td>
      </tr>
    `).join("");
  }

  async function renderAddressView() {
    const profileView = document.getElementById("profileView");
    const breadcrumbCurrent = document.getElementById("breadcrumbCurrent");

    if (!profileView) return;
    if (breadcrumbCurrent) breadcrumbCurrent.textContent = "Адреси";

    profileView.innerHTML = `
      <div class="profile-card profile-card-left bw-address-page">
        <div class="section-head">
          <h2 class="section-title">Адреси за доставка</h2>
          <p class="section-subtitle">
            Запази един или повече адреси. При поръчка ще можеш да избереш адрес от този списък или да въведеш нов.
          </p>
        </div>

        <form class="bw-address-form" id="bwAddressForm">
          <div class="bw-address-grid">
            <div class="bw-address-field">
              <label for="bwAddressFullName">Име и фамилия</label>
              <input id="bwAddressFullName" type="text" placeholder="Име и фамилия" autocomplete="name">
            </div>

            <div class="bw-address-field">
              <label for="bwAddressPhone">Телефон</label>
              <input id="bwAddressPhone" type="tel" placeholder="08X XXX XXXX" autocomplete="tel">
            </div>

            <div class="bw-address-field">
              <label for="bwAddressCity">Град</label>
              <input id="bwAddressCity" type="text" placeholder="Например: Сливен" autocomplete="address-level2">
            </div>

            <div class="bw-address-field">
              <label for="bwAddressText">Адрес</label>
              <input id="bwAddressText" type="text" placeholder="ул. Примерна 12, вх. А, ет. 2" autocomplete="street-address">
            </div>

            <div class="bw-address-field">
              <label for="bwAddressExtra">Допълнение</label>
              <input id="bwAddressExtra" type="text" placeholder="Блок, вход, етаж, апартамент">
            </div>

            <div class="bw-address-field">
              <label for="bwAddressPostal">Пощенски код</label>
              <input id="bwAddressPostal" type="text" inputmode="numeric" maxlength="4" placeholder="8800" autocomplete="postal-code">
            </div>
          </div>

          <div class="bw-address-actions">
            <button class="bw-address-save" type="submit">Запази адреса</button>
            <span class="bw-address-msg" id="bwAddressMsg"></span>
          </div>
        </form>

        <div class="bw-address-table-wrap">
          <table class="bw-address-table">
            <thead>
              <tr>
                <th>Получател</th>
                <th>Телефон</th>
                <th>Град</th>
                <th>Адрес</th>
                <th>Допълнение</th>
                <th>ПК</th>
                <th>Действие</th>
              </tr>
            </thead>
            <tbody id="bwAddressesTableBody">
              <tr><td class="bw-address-empty" colspan="7">Зареждане...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    try {
      const { profile, addresses } = await fetchAddresses();
      renderAddressRows(profile, addresses);
    } catch (error) {
      const tbody = document.getElementById("bwAddressesTableBody");
      if (tbody) {
        tbody.innerHTML = `<tr><td class="bw-address-empty" colspan="7">Грешка: ${escapeHtml(error.message)}</td></tr>`;
      }
    }
  }

  async function saveAddressFromForm(event) {
    event.preventDefault();

    const supabase = getSupabase();
    const user = await getCurrentUser();

    if (!supabase || !user) {
      showMessage("Трябва да си влязъл в профила си.", true);
      return;
    }

    const fullName = document.getElementById("bwAddressFullName")?.value.trim() || "";
    const phone = document.getElementById("bwAddressPhone")?.value.trim() || "";
    const city = document.getElementById("bwAddressCity")?.value.trim() || "";
    const address = document.getElementById("bwAddressText")?.value.trim() || "";
    const extraInfo = document.getElementById("bwAddressExtra")?.value.trim() || "";
    const postalCode = document.getElementById("bwAddressPostal")?.value.trim() || "";

    if (!fullName || !phone || !city || !address) {
      showMessage("Моля, въведи име, телефон, град и адрес.", true);
      return;
    }

    if (postalCode && !/^\d{4}$/.test(postalCode)) {
      showMessage("Пощенският код трябва да е 4 цифри.", true);
      return;
    }

    const { error } = await supabase.from("user_addresses").insert({
      user_id: user.id,
      full_name: fullName,
      phone,
      city,
      address,
      extra_info: extraInfo || null,
      postal_code: postalCode || null,
      is_default: false
    });

    if (error) {
      showMessage("Грешка: " + error.message, true);
      return;
    }

    document.getElementById("bwAddressForm")?.reset();
    showMessage("Адресът е запазен успешно.");
    await renderAddressView();
  }

  document.addEventListener("submit", (event) => {
    if (event.target?.id === "bwAddressForm") saveAddressFromForm(event);
  });

  document.addEventListener("click", async (event) => {
    const deleteButton = event.target.closest("[data-address-id]");
    if (deleteButton) {
      const supabase = getSupabase();
      const user = await getCurrentUser();
      const id = deleteButton.dataset.addressId;

      if (!supabase || !user || !id) return;
      if (!confirm("Да изтрия ли този адрес?")) return;

      const { error } = await supabase
        .from("user_addresses")
        .delete()
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) {
        showMessage("Грешка: " + error.message, true);
        return;
      }

      showMessage("Адресът е изтрит.");
      await renderAddressView();
      return;
    }

    const addressNavButton = event.target.closest('[data-view="addresses"]');
    if (addressNavButton) window.setTimeout(renderAddressView, 0);
  });

  document.addEventListener("DOMContentLoaded", () => {
    const activeAddressButton = document.querySelector('.aside-link.is-active[data-view="addresses"]');
    if (activeAddressButton) renderAddressView();
  });

  window.BlazeWearAddresses = {
    render: renderAddressView,
    getAll: fetchAddresses
  };
})();
