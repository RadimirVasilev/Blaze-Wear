// cart.js — BlazeWear cart + payment + stock update
document.addEventListener('DOMContentLoaded', function () {
  try {
    var panel = document.getElementById('cartPanel');
    var cartContents = document.getElementById('cartContents');
    var cartTotalEl = document.getElementById('cartTotal');
    var cartClose = document.getElementById('cartClose');
    var openFloating = document.getElementById('openCartFloating');
    var headerCartBtn = document.getElementById('cartOpenBtn') || document.querySelector('.icon-btn[aria-label="cart"]');

    if (!panel) {
      console.warn('cart.js: #cartPanel липсва в DOM');
      return;
    }

    if (!cartContents) {
      cartContents = document.createElement('div');
      cartContents.id = 'cartContents';
      panel.insertBefore(cartContents, panel.querySelector('.cart-footer') || null);
    }

    if (!cartTotalEl) {
      var t = panel.querySelector('#cartTotal');
      if (!t) {
        t = document.createElement('strong');
        t.id = 'cartTotal';
        var footer = panel.querySelector('.cart-footer');
        if (footer) footer.insertBefore(t, footer.firstChild);
      }
      cartTotalEl = t;
    }

    var cart = {};
    var appliedCoupon = null;

    try {
      appliedCoupon = JSON.parse(localStorage.getItem('bw_coupon') || 'null');
    } catch (_) {
      appliedCoupon = null;
    }

    function getCartSubtotal() {
      var subtotal = 0;
      Object.keys(cart).forEach(function (id) {
        var it = cart[id];
        subtotal += (Number(it.price) || 0) * (Number(it.qty) || 0);
      });
      return subtotal;
    }

    function getCouponDiscount(subtotal) {
      if (!appliedCoupon || !appliedCoupon.discount_percent) return 0;
      return subtotal * (Number(appliedCoupon.discount_percent) || 0) / 100;
    }

    function getCartFinalTotal() {
      var subtotal = getCartSubtotal();
      return Math.max(0, subtotal - getCouponDiscount(subtotal));
    }

    function saveCoupon() {
      if (appliedCoupon) localStorage.setItem('bw_coupon', JSON.stringify(appliedCoupon));
      else localStorage.removeItem('bw_coupon');
    }

    function ensureCouponUi() {
      if (document.getElementById('cartCouponBox')) return;
      var footer = panel.querySelector('.cart-footer');
      if (!footer) return;

      var box = document.createElement('div');
      box.id = 'cartCouponBox';
      box.className = 'cart-coupon-box';
      box.innerHTML = ''
        + '<div class="cart-coupon-row">'
          + '<input id="cartCouponInput" type="text" placeholder="Код за отстъпка">'
          + '<button id="cartCouponApply" type="button">Приложи</button>'
        + '</div>'
        + '<div id="cartCouponMsg" class="cart-coupon-msg"></div>';
      footer.parentNode.insertBefore(box, footer);

      document.getElementById('cartCouponApply')?.addEventListener('click', applyCouponCode);
    }

    async function applyCouponCode() {
      var supabase = window.sb || window.supabaseClient;
      var input = document.getElementById('cartCouponInput');
      var msg = document.getElementById('cartCouponMsg');
      var code = String(input?.value || '').trim().toUpperCase();

      if (!code) {
        if (msg) msg.innerText = 'Въведете код за отстъпка.';
        return;
      }

      if (!supabase) {
        if (msg) msg.innerText = 'Supabase не е зареден.';
        return;
      }

      var user = null;
      try {
        var authRes = await supabase.auth.getUser();
        user = authRes && authRes.data ? authRes.data.user : null;
      } catch (_) {}

      if (user) {
        var personalRes = await supabase
          .from('user_coupons')
          .select('id, code, discount_percent, active, used_at, description')
          .eq('user_id', user.id)
          .eq('code', code)
          .eq('active', true)
          .is('used_at', null)
          .maybeSingle();

        if (!personalRes.error && personalRes.data) {
          appliedCoupon = Object.assign({}, personalRes.data, { source: 'user_coupons' });
          saveCoupon();
          if (msg) msg.innerText = 'Купонът е приложен: -' + personalRes.data.discount_percent + '%';
          renderCart();
          return;
        }
      }

      var res = await supabase
        .from('coupons')
        .select('id, code, discount_percent, active, description')
        .eq('code', code)
        .eq('active', true)
        .maybeSingle();

      if (res.error || !res.data) {
        appliedCoupon = null;
        saveCoupon();
        if (msg) msg.innerText = 'Невалиден, използван или неактивен купон.';
        renderCart();
        return;
      }

      appliedCoupon = Object.assign({}, res.data, { source: 'coupons' });
      saveCoupon();
      if (msg) msg.innerText = 'Купонът е приложен: -' + res.data.discount_percent + '%';
      renderCart();
    }


    function formatPrice(n) {
      var num = Number(n) || 0;
      return '€' + num.toFixed(2);
    }

    function safeImgData(uri) {
      if (!uri) {
        return 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"></svg>';
      }
      return uri;
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function flashCartButton() {
      var btn = headerCartBtn || document.getElementById('cartOpenBtn');
      if (!btn) return;

      btn.classList.remove('cart-flash');
      void btn.offsetWidth;
      btn.classList.add('cart-flash');

      setTimeout(function () {
        btn.classList.remove('cart-flash');
      }, 900);
    }

    function renderCart() {
      ensureCouponUi();
      cartContents.innerHTML = '';
      var ids = Object.keys(cart);

      if (ids.length === 0) {
        var p = document.createElement('p');
        p.className = 'cart-empty';
        p.innerText = 'В момента количката е празна';
        cartContents.appendChild(p);

        var oldDiscount = document.getElementById('cartDiscountLine');
        if (oldDiscount) oldDiscount.remove();
        if (cartTotalEl) cartTotalEl.innerText = formatPrice(0);
        updateBadge();
        return;
      }

      var total = 0;

      ids.forEach(function (id) {
        var it = cart[id];
        total += (Number(it.price) || 0) * (Number(it.qty) || 0);

        var item = document.createElement('div');
        item.className = 'cart-item';
        var imgSrc = safeImgData(it.img);

        item.innerHTML = ''
          + '<img src="' + imgSrc + '" alt="">'
          + '<div class="meta">'
            + '<h4>' + escapeHtml(it.name) + '</h4>'
            + (it.size ? '<div class="cart-size">Размер: ' + escapeHtml(it.size) + '</div>' : '')
            + '<div class="price">' + formatPrice(it.price) + '</div>'
            + '<div class="qty-controls">'
              + '<button class="dec" data-id="' + id + '">-</button>'
              + '<span class="qty">' + it.qty + '</span>'
              + '<button class="inc" data-id="' + id + '">+</button>'
            + '</div>'
          + '</div>'
          + '<button class="remove-item" data-id="' + id + '" title="Премахни">🗑</button>';

        cartContents.appendChild(item);
      });

      var subtotal = total;
      var discount = getCouponDiscount(subtotal);
      var finalTotal = Math.max(0, subtotal - discount);

      var footer = panel.querySelector('.cart-footer');
      var oldDiscount = document.getElementById('cartDiscountLine');
      if (oldDiscount) oldDiscount.remove();
      if (footer && appliedCoupon && discount > 0) {
        var d = document.createElement('div');
        d.id = 'cartDiscountLine';
        d.className = 'cart-discount-line';
        d.innerText = 'Купон ' + appliedCoupon.code + ': -' + formatPrice(discount);
        footer.insertBefore(d, footer.firstChild);
      }

      if (cartTotalEl) cartTotalEl.innerText = formatPrice(finalTotal);

      cartContents.querySelectorAll('.inc').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.dataset.id;
          if (cart[id]) {
            cart[id].qty++;
            saveCartToLocalStorage();
            renderCart();
          }
        });
      });

      cartContents.querySelectorAll('.dec').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.dataset.id;
          if (!cart[id]) return;

          if (cart[id].qty > 1) cart[id].qty--;
          else delete cart[id];

          saveCartToLocalStorage();
          renderCart();
        });
      });

      cartContents.querySelectorAll('.remove-item').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.dataset.id;
          if (cart[id]) {
            delete cart[id];
            saveCartToLocalStorage();
            renderCart();
          }
        });
      });

      updateBadge();
    }

    function saveCartToLocalStorage() {
      try {
        localStorage.setItem('cart', JSON.stringify(cart));
      } catch (e) {
        console.warn('cart.js: не мога да запаза в localStorage', e);
      }
    }

    function loadCartFromLocalStorage() {
      try {
        var saved = localStorage.getItem('cart');
        if (saved) cart = JSON.parse(saved);
      } catch (e) {
        console.warn('cart.js: не мога да заредя от localStorage', e);
      }
    }

    function updateBadge() {
      var badge = document.getElementById('cartBadge');
      if (!badge) return;

      var count = 0;
      Object.keys(cart).forEach(function (id) {
        var it = cart[id];
        if (it && it.qty) count += Number(it.qty) || 0;
      });

      if (count > 0) {
        badge.textContent = count;
        badge.classList.remove('is-hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('is-hidden');
      }
    }

    function getOrderBadgeCount() {
      return Math.max(0, Number(localStorage.getItem('bw_order_badge_count') || 0) || 0);
    }

    function setOrderBadgeCount(count) {
      var safeCount = Math.max(0, Number(count) || 0);
      localStorage.setItem('bw_order_badge_count', String(safeCount));

      if (safeCount > 0) {
        localStorage.setItem('bw_has_new_order', 'true');
      } else {
        localStorage.removeItem('bw_has_new_order');
      }

      updateOrderBadge(safeCount, true);
    }

    function updateOrderBadge(count, animate) {
      var badge = document.getElementById('profileOrderBadge');
      if (!badge) return;

      var value = Math.max(0, Number(count) || 0);

      if (value > 0) {
        badge.textContent = value > 99 ? '99+' : String(value);
        badge.classList.remove('is-hidden');

        if (animate) {
          badge.classList.remove('profile-badge-pop');
          void badge.offsetWidth;
          badge.classList.add('profile-badge-pop');
        }
      } else {
        badge.textContent = '';
        badge.classList.add('is-hidden');
      }
    }

    function addOrderNotification() {
      setOrderBadgeCount(getOrderBadgeCount() + 1);
    }

    function generateCouponCode(prefix) {
      var rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
      return prefix + '-' + rnd;
    }

    async function consumeAppliedCouponIfNeeded(userId) {
      if (!appliedCoupon || !userId) return;
      if (appliedCoupon.source !== 'user_coupons' || !appliedCoupon.id) return;

      var supabase = window.sb || window.supabaseClient;
      if (!supabase) return;

      await supabase
        .from('user_coupons')
        .update({ used_at: new Date().toISOString(), active: false })
        .eq('id', appliedCoupon.id)
        .eq('user_id', userId);
    }

    async function issueLoyaltyCouponIfNeeded(userId) {
      if (!userId) return;
      var supabase = window.sb || window.supabaseClient;
      if (!supabase) return;

      var countRes = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId);

      if (countRes.error) {
        console.warn('Не може да се изчислят поръчките за промо код:', countRes.error);
        return;
      }

      var orderCount = Number(countRes.count || 0);
      if (!orderCount || orderCount % 5 !== 0) return;

      var code = generateCouponCode('BW20-' + orderCount);
      var insertRes = await supabase.from('user_coupons').insert({
        user_id: userId,
        code: code,
        discount_percent: 20,
        description: 'Подарък за ' + orderCount + ' направени поръчки',
        active: true
      });

      if (insertRes.error) {
        console.warn('Промо кодът за лоялност не беше създаден:', insertRes.error);
        return;
      }

      try {
        localStorage.setItem('bw_last_loyalty_coupon', code);
      } catch (_) {}
    }

    function openPanel() {
      panel.classList.add('open');
      panel.setAttribute('aria-hidden', 'false');
      try { panel.style.right = '0px'; } catch (e) {}
    }

    function closePanel() {
      panel.classList.remove('open');
      panel.setAttribute('aria-hidden', 'true');
      try { panel.style.right = '-420px'; } catch (e) {}
    }

    function parseStockObject(value) {
      if (!value) return null;
      if (typeof value === 'object') return value;
      if (typeof value === 'string') {
        try {
          var parsed = JSON.parse(value);
          return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (_) {
          return null;
        }
      }
      return null;
    }

    function findSizeStockColumn(product, size) {
      var sizeKey = String(size || '').trim().toUpperCase();
      if (!sizeKey) return null;

      var names = [
        'stock_' + sizeKey.toLowerCase(),
        'stock_' + sizeKey,
        sizeKey.toLowerCase() + '_stock',
        sizeKey + '_stock',
        'qty_' + sizeKey.toLowerCase(),
        'quantity_' + sizeKey.toLowerCase(),
        'size_' + sizeKey.toLowerCase()
      ];

      for (var i = 0; i < names.length; i++) {
        if (Object.prototype.hasOwnProperty.call(product || {}, names[i])) return names[i];
      }

      return null;
    }

    function getSizeStockUpdate(product, size, qtyToBuy) {
      var sizeKey = String(size || '').trim().toUpperCase();

      if (!sizeKey) {
        throw new Error('Моля избери размер преди поръчка.');
      }

      // ВАЖНО:
      // Вече НЕ намаляваме общ stock.
      // Намаляваме само конкретния размер в products.size_stock.
      var sizeStock = parseStockObject(product.size_stock) || {};
      var key = null;

      if (Object.prototype.hasOwnProperty.call(sizeStock, sizeKey)) {
        key = sizeKey;
      } else if (Object.prototype.hasOwnProperty.call(sizeStock, sizeKey.toLowerCase())) {
        key = sizeKey.toLowerCase();
      } else {
        // Ако размерът липсва в JSON-а, приемаме 0 наличност.
        key = sizeKey;
        sizeStock[key] = 0;
      }

      var current = Number(sizeStock[key]) || 0;

      if (current < qtyToBuy) {
        throw new Error(
          'Няма достатъчна наличност за размер ' +
          sizeKey +
          ' на: ' +
          (product.name || 'продукт') +
          '. Налични: ' +
          current +
          ' бр.'
        );
      }

      var updatedSizeStock = Object.assign({}, sizeStock);
      updatedSizeStock[key] = current - qtyToBuy;

      return {
        size_stock: updatedSizeStock
      };
    }

    async function updateProductsStock(items) {
  var supabase = window.sb || window.supabaseClient;
  if (!supabase) throw new Error('Supabase не е зареден.');

  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    var qtyToBuy = Number(it.qty) || 1;

    var productRes = await supabase
      .from('products')
      .select('*')
      .eq('id', it.productId || it.id)
      .single();

    if (productRes.error) {
      console.error('Product check error:', productRes.error);
      throw new Error('Не може да се провери наличността за: ' + (it.name || 'продукт'));
    }

    var product = productRes.data || {};
    var updateObj = getSizeStockUpdate(product, it.size || '', qtyToBuy);

    var updateRes = await supabase
      .from('products')
      .update(updateObj)
      .eq('id', it.productId || it.id);

    if (updateRes.error) {
      console.error('Stock update error:', updateRes.error);
      throw new Error('Грешка при обновяване на наличността.');
    }
  }
}

    if (headerCartBtn) {
      headerCartBtn.addEventListener('click', function (e) {
        e.preventDefault();
        openPanel();
      });
    }

    if (openFloating) {
      openFloating.addEventListener('click', function (e) {
        e.preventDefault();
        openPanel();
      });
    }

    if (cartClose) {
      cartClose.addEventListener('click', function (e) {
        e.preventDefault();
        closePanel();
      });
    }

    var checkoutBtn = document.getElementById('checkoutBtn');
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', function (e) {
        var hasModal = document.getElementById('paymentModal');
        if (hasModal) return;

        e.preventDefault();

        if (!Object.keys(cart).length) {
          flashCartButton();
          return;
        }

        window.dispatchEvent(new CustomEvent('bw:order:success', {
          detail: { paymentMethod: 'cash-or-manual' }
        }));
      });
    }

    document.addEventListener('cart:add', function (e) {
      var detail = e.detail;
      if (!detail) return;

      var productId = String(detail.id);
      var size = detail.size || '';
      var id = size ? productId + '::' + size : productId;
      var name = detail.name;
      var price = parseFloat(detail.price) || 0;
      var img = detail.img || '';
      var qty = Number(detail.qty) || 1;

      if (!cart[id]) {
        cart[id] = { id: id, productId: productId, name: name, price: price, img: img, qty: qty, size: size };
      } else {
        cart[id].qty += qty;
      }

      saveCartToLocalStorage();
      renderCart();
      flashCartButton();
    });

    loadCartFromLocalStorage();
    renderCart();
    updateBadge();
    updateOrderBadge(getOrderBadgeCount(), false);
    document.body.classList.remove('cart-loading');

    window.addEventListener('bw:order:success', async function (event) {
      try {
        var supabase = window.sb || window.supabaseClient;

        if (!supabase) {
          console.error('Supabase не е зареден.');
          return;
        }

        var authRes = await supabase.auth.getUser();
        var user = authRes && authRes.data ? authRes.data.user : null;

        if (!user) {
          window.location.href = 'login.html';
          return;
        }

        var saved = localStorage.getItem('cart');
        var cartData = saved ? JSON.parse(saved) : {};
        var items = Object.values(cartData);

        if (!items.length) {
          flashCartButton();
          return;
        }

        var paymentMode = event && event.detail && event.detail.paymentMode ? event.detail.paymentMode : 'pay_on_site';
        var cardBrand = event && event.detail && event.detail.cardBrand ? event.detail.cardBrand : null;
        var isOnlineCardPayment = paymentMode === 'online_card';
        var isPayOnSite = paymentMode === 'pay_on_site';

        var subtotal = 0;
        items.forEach(function (it) {
          subtotal += (Number(it.price) || 0) * (Number(it.qty) || 0);
        });
        var total = Math.max(0, subtotal - getCouponDiscount(subtotal));
        var delivery = event && event.detail && event.detail.deliveryAddress ? event.detail.deliveryAddress : null;
        var couponPercent = appliedCoupon ? Number(appliedCoupon.discount_percent || 0) : 0;

        // Ако клиентът плаща директно през сайта с карта, поръчката се счита за потвърдена
        // и НЕ отива към мобилното приложение/ESP32. Затова тук намаляваме наличността.
        // Ако клиентът избере "Плащане на място", поръчката остава pending и се финализира
        // по-късно през мобилното приложение и ESP32 терминала.
        if (isOnlineCardPayment) {
          await updateProductsStock(items);
        }

        var orderPayload = {
          user_id: user.id,
          total_price: total,
          status: isOnlineCardPayment ? 'confirmed' : 'pending',
          coupon_code: appliedCoupon ? appliedCoupon.code : null,
          coupon_discount_percent: appliedCoupon ? couponPercent : null
        };

        // Разширените полета са нужни за разграничаване на онлайн платена поръчка
        // от поръчка за плащане на място. Ако някоя колона липсва, има fallback надолу.
        var orderPayloadForTerminal = Object.assign({}, orderPayload, {
          payment_status: isOnlineCardPayment ? 'paid' : 'waiting_terminal',
          payment_method: isOnlineCardPayment ? 'online_card' : 'esp32_terminal',
          card_type: isOnlineCardPayment ? cardBrand : null,
          card_name: isOnlineCardPayment ? cardBrand : null,
          subtotal_price: subtotal,
          final_total_price: total,
          discount_percent: couponPercent,
          completed_at: isOnlineCardPayment ? new Date().toISOString() : null
        });

        if (delivery) {
          var deliveryPayload = {
            delivery_full_name: delivery.full_name || null,
            delivery_phone: delivery.phone || null,
            delivery_city: delivery.city || null,
            delivery_address: delivery.address || null,
            delivery_extra_info: delivery.extra_info || null,
            delivery_postal_code: delivery.postal_code || null
          };

          Object.assign(orderPayload, deliveryPayload);
          Object.assign(orderPayloadForTerminal, deliveryPayload);
        }

        var orderRes = await supabase
          .from('orders')
          .insert([orderPayloadForTerminal])
          .select()
          .single();

        // Ако още не си добавил новите POS колони в orders,
        // Supabase ще върне грешка за липсваща колона.
        // За да не спре сайтът, правим втори опит със стария payload.
        if (orderRes.error) {
          console.warn('Extended POS order payload failed. Retrying with basic order payload:', orderRes.error);

          orderRes = await supabase
            .from('orders')
            .insert([orderPayload])
            .select()
            .single();
        }

        var order = orderRes.data;
        var orderError = orderRes.error;

        if (orderError) {
          console.error(orderError);
          return;
        }

        var orderItems = items.map(function (it) {
          return {
            order_id: order.id,
            product_id: it.productId || it.id,
            quantity: Number(it.qty) || 1,
            price: Number(it.price) || 0,
            size: it.size || null
          };
        });

        var itemsRes = await supabase
          .from('order_items')
          .insert(orderItems);

        if (itemsRes.error) {
          console.error(itemsRes.error);
          return;
        }

        if (isOnlineCardPayment) {
          await consumeAppliedCouponIfNeeded(user.id);
          await issueLoyaltyCouponIfNeeded(user.id);
        } else {
          // При плащане на място поръчката все още е pending.
          // Купонът/loyalty логиката трябва да се приложат при финализиране през ESP32.
        }

       try {
  console.log('Sending order email...');

  var emailRes = await supabase.functions.invoke('send-order-email', {
    body: {
      order: order,
      items: items,
      total: total,
      userEmail: user.email,
      deliveryAddress: delivery
    }
  });

  console.log('Email response:', emailRes);

  if (emailRes.error) {
    console.error('Email error:', emailRes.error);
  }
} catch (emailErr) {
  console.error('Email invoke failed:', emailErr);
}
        addOrderNotification();

        cart = {};
        appliedCoupon = null;
        saveCoupon();
        saveCartToLocalStorage();
        renderCart();
        updateBadge();
        closePanel();

        window.dispatchEvent(new CustomEvent('bw:cart:cleared'));

      } catch (e) {
        console.error(e);

        var pmMessage = document.getElementById('pmMessage');
        if (pmMessage) {
          pmMessage.innerText = e.message || 'Нещо се обърка.';
          pmMessage.classList.remove('pm-success');
        }
      }
    });

  } catch (err) {
    console.error('cart.js error:', err);
  }
});


// ==========================
// PAYMENT MODAL
// ==========================
document.addEventListener('DOMContentLoaded', function () {
  var modal = document.getElementById('paymentModal');
  if (!modal) return;

  var openButtons = document.querySelectorAll('#checkoutBtn');
  var closeBtns = modal.querySelectorAll('.pm-close, .payment-modal-backdrop');
  var form = document.getElementById('paymentForm');
  var pmethod = document.getElementById('pmethod');
  var cardNumber = document.getElementById('cardNumber');
  var expMonth = document.getElementById('expMonth');
  var expYear = document.getElementById('expYear');
  var cardCvc = document.getElementById('cardCvc');
  var saveBtn = document.getElementById('saveCardBtn');
  var msg = document.getElementById('pmMessage');

  var savedWrapper = document.getElementById('pmSavedWrapper');
  var savedLabel = document.getElementById('pmSavedLabel');
  var useSavedBtn = document.getElementById('useSavedCardBtn');

  var addressSelect = document.getElementById('pmAddressSelect');
  var addressSavedBox = document.getElementById('pmAddressSavedBox');
  var addressNewBox = document.getElementById('pmAddressNewBox');
  var deliveryFullName = document.getElementById('deliveryFullName');
  var deliveryPhone = document.getElementById('deliveryPhone');
  var deliveryCity = document.getElementById('deliveryCity');
  var deliveryPostalCode = document.getElementById('deliveryPostalCode');
  var deliveryAddress = document.getElementById('deliveryAddress');
  var deliveryExtraInfo = document.getElementById('deliveryExtraInfo');
  var saveDeliveryAddress = document.getElementById('saveDeliveryAddress');
  var deliveryAddresses = [];

  var suppressResetOnMethodChange = false;

  function escapePaymentHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeDeliveryAddress(row, source) {
    row = row || {};
    return {
      id: String(row.id || source || Date.now()),
      source: source || 'saved',
      full_name: String(row.full_name || '').trim(),
      phone: String(row.phone || '').trim(),
      city: String(row.city || '').trim(),
      address: String(row.address || '').trim(),
      extra_info: String(row.extra_info || row.extraInfo || '').trim(),
      postal_code: String(row.postal_code || row.postalCode || '').trim()
    };
  }

  function formatDeliveryAddressLabel(address) {
    var parts = [];
    if (address.full_name) parts.push(address.full_name);
    if (address.city) parts.push(address.city);
    if (address.address) parts.push(address.address);
    if (address.phone) parts.push('тел. ' + address.phone);
    return parts.join(' · ') || 'Запазен адрес';
  }

  async function loadDeliveryAddresses() {
    deliveryAddresses = [];

    var supabase = window.sb || window.supabaseClient;
    if (!supabase) return [];

    var authRes = await supabase.auth.getUser();
    var user = authRes && authRes.data ? authRes.data.user : null;
    if (!user) return [];

    var profileRes = await supabase
      .from('profiles')
      .select('full_name, phone, address')
      .eq('id', user.id)
      .maybeSingle();

    if (profileRes && profileRes.data && profileRes.data.address) {
      deliveryAddresses.push(normalizeDeliveryAddress({
        id: 'profile-address',
        full_name: profileRes.data.full_name || '',
        phone: profileRes.data.phone || '',
        city: '',
        address: profileRes.data.address || '',
        extra_info: '',
        postal_code: ''
      }, 'profile'));
    }

    var savedRes = await supabase
      .from('user_addresses')
      .select('id, full_name, phone, city, address, extra_info, postal_code, is_default, created_at')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false });

    if (!savedRes.error && Array.isArray(savedRes.data)) {
      savedRes.data.forEach(function (row) {
        if (row && row.address) deliveryAddresses.push(normalizeDeliveryAddress(row, 'saved'));
      });
    }

    return deliveryAddresses;
  }

  async function updateDeliveryUi() {
    if (!addressSelect) return;

    addressSelect.innerHTML = '<option value="">Зареждане на адреси...</option>';

    try {
      await loadDeliveryAddresses();
    } catch (err) {
      console.warn('Неуспешно зареждане на адресите:', err);
      deliveryAddresses = [];
    }

    var options = [];

    if (deliveryAddresses.length) {
      options.push('<option value="">Добави нов адрес...</option>');
      deliveryAddresses.forEach(function (address, index) {
        options.push('<option value="' + index + '">' + escapePaymentHtml(formatDeliveryAddressLabel(address)) + '</option>');
      });
      addressSelect.innerHTML = options.join('');
      addressSelect.value = '0';
      if (addressSavedBox) addressSavedBox.style.display = 'block';
      if (addressNewBox) addressNewBox.style.display = 'none';
    } else {
      addressSelect.innerHTML = '<option value="">Няма запазен адрес — въведи нов</option>';
      if (addressSavedBox) addressSavedBox.style.display = 'block';
      if (addressNewBox) addressNewBox.style.display = 'block';
    }
  }

  function toggleNewAddressFields() {
    if (!addressNewBox || !addressSelect) return;
    addressNewBox.style.display = addressSelect.value === '' ? 'block' : 'none';
  }

  function clearDeliveryValidation() {
    [addressSelect, deliveryFullName, deliveryPhone, deliveryCity, deliveryAddress, deliveryPostalCode].forEach(function (el) {
      if (el) el.classList.remove('invalid');
    });
  }

  async function saveNewDeliveryAddressIfNeeded(address) {
    if (!saveDeliveryAddress || !saveDeliveryAddress.checked) return;

    var supabase = window.sb || window.supabaseClient;
    if (!supabase) return;

    var authRes = await supabase.auth.getUser();
    var user = authRes && authRes.data ? authRes.data.user : null;
    if (!user) return;

    await supabase.from('user_addresses').insert({
      user_id: user.id,
      full_name: address.full_name || null,
      phone: address.phone || null,
      city: address.city || null,
      address: address.address,
      extra_info: address.extra_info || null,
      postal_code: address.postal_code || null,
      is_default: false
    });
  }

  async function getSelectedDeliveryAddress() {
    clearDeliveryValidation();

    if (addressSelect && addressSelect.value !== '') {
      var selected = deliveryAddresses[Number(addressSelect.value)];
      if (selected && selected.address) return selected;
    }

    var address = normalizeDeliveryAddress({
      full_name: deliveryFullName ? deliveryFullName.value : '',
      phone: deliveryPhone ? deliveryPhone.value : '',
      city: deliveryCity ? deliveryCity.value : '',
      postal_code: deliveryPostalCode ? deliveryPostalCode.value : '',
      address: deliveryAddress ? deliveryAddress.value : '',
      extra_info: deliveryExtraInfo ? deliveryExtraInfo.value : ''
    }, 'new');

    var ok = true;
    if (!address.full_name) { if (deliveryFullName) deliveryFullName.classList.add('invalid'); ok = false; }
    if (!address.phone) { if (deliveryPhone) deliveryPhone.classList.add('invalid'); ok = false; }
    if (!address.city) { if (deliveryCity) deliveryCity.classList.add('invalid'); ok = false; }
    if (!address.address) { if (deliveryAddress) deliveryAddress.classList.add('invalid'); ok = false; }
    if (address.postal_code && !/^\d{4}$/.test(address.postal_code)) { if (deliveryPostalCode) deliveryPostalCode.classList.add('invalid'); ok = false; }

    if (!ok) throw new Error('Моля попълнете правилно адреса за доставка.');

    await saveNewDeliveryAddressIfNeeded(address);
    return address;
  }

  (function populateExpirySelects() {
    if (expMonth && expMonth.options.length === 1) {
      for (var m = 1; m <= 12; m++) {
        var mm = (m < 10 ? '0' : '') + m;
        var optM = document.createElement('option');
        optM.value = mm;
        optM.textContent = mm;
        expMonth.appendChild(optM);
      }
    }

    if (expYear && expYear.options.length === 1) {
      var now = new Date();
      var year = now.getFullYear();
      for (var i = 0; i < 12; i++) {
        var y = year + i;
        var optY = document.createElement('option');
        optY.value = String(y);
        optY.textContent = y;
        expYear.appendChild(optY);
      }
    }
  })();

  function isPayOnSiteMethod() {
    return pmethod && (pmethod.value || '').toLowerCase() === 'pay_on_site';
  }

  function setCardFieldsVisible(visible) {
    [cardNumber, expMonth, expYear, cardCvc].forEach(function (el) {
      if (!el) return;
      var row = el.closest('.pm-row');
      var parent = el.parentElement;
      var label = modal.querySelector('label[for="' + el.id + '"]');

      if (el === expMonth || el === expYear || el === cardCvc) {
        if (row) row.style.display = visible ? '' : 'none';
      } else {
        if (label) label.style.display = visible ? '' : 'none';
        if (el) el.style.display = visible ? '' : 'none';
      }

      if (parent && parent.classList && parent.classList.contains('pm-col')) {
        parent.style.display = visible ? '' : 'none';
      }
    });

    if (savedWrapper) {
      savedWrapper.style.display = visible && savedWrapper.dataset.hasSaved === 'true' ? 'flex' : 'none';
    }

    if (!visible) {
      if (cardNumber) cardNumber.value = '';
      if (expMonth) expMonth.value = '';
      if (expYear) expYear.value = '';
      if (cardCvc) cardCvc.value = '';
    }
  }

  function updatePaymentMethodUi() {
    var payOnSite = isPayOnSiteMethod();
    setCardFieldsVisible(!payOnSite);
    setCvcRules();
  }

  function setCvcRules() {
    if (!cardCvc || !pmethod) return;
    var method = (pmethod.value || '').toLowerCase();

    if (method === 'amex' || method === 'american express') {
      cardCvc.maxLength = 4;
      cardCvc.placeholder = '1234';
    } else {
      cardCvc.maxLength = 3;
      cardCvc.placeholder = '123';
    }
  }

  function resetCardFields() {
    if (pmethod) pmethod.value = '';

    if (cardNumber) {
      cardNumber.value = '';
      cardNumber.readOnly = false;
      cardNumber.dataset.savedCard = '';
      cardNumber.dataset.cardId = '';
      cardNumber.placeholder = '1234 5678 9012 3456';
    }

    if (expMonth) expMonth.value = '';
    if (expYear) expYear.value = '';
    if (cardCvc) cardCvc.value = '';
  }

  async function openModal() {
    modal.setAttribute('aria-hidden', 'false');
    modal.style.display = 'block';
    clearValidation();
    setCvcRules();
    updateSavedUi();
    updatePaymentMethodUi();
    await updateDeliveryUi();
    toggleNewAddressFields();
    if (pmethod) pmethod.focus();
  }

  function closeModal() {
    modal.setAttribute('aria-hidden', 'true');
    modal.style.display = 'none';
    clearValidation();
  }

  openButtons.forEach(function (b) {
    b.addEventListener('click', function (e) {
      e.preventDefault();

      try {
        var saved = localStorage.getItem('cart');
        var cartData = saved ? JSON.parse(saved) : {};

        if (!Object.keys(cartData).length) {
          var cartBtn = document.getElementById('cartOpenBtn');
          if (cartBtn) {
            cartBtn.classList.remove('cart-flash');
            void cartBtn.offsetWidth;
            cartBtn.classList.add('cart-flash');
          }
          return;
        }
      } catch (e) {}

      openModal();
    });
  });

  closeBtns.forEach(function (c) {
    c.addEventListener('click', function () {
      if (c.dataset && c.dataset.close === 'true') {
        closeModal();
        return;
      }

      if (c.classList.contains('pm-close')) {
        closeModal();
      }
    });
  });

  function clearValidation() {
    [pmethod, cardNumber, expMonth, expYear, cardCvc, addressSelect, deliveryFullName, deliveryPhone, deliveryCity, deliveryAddress, deliveryPostalCode].forEach(function (el) {
      if (!el) return;
      el.classList.remove('invalid');
    });

    if (msg) {
      msg.innerText = '';
      msg.classList.remove('pm-success');
    }
  }

  if (addressSelect) {
    addressSelect.addEventListener('change', function () {
      toggleNewAddressFields();
      clearDeliveryValidation();
      if (msg) msg.innerText = '';
    });
  }

  if (expMonth) {
    expMonth.addEventListener('change', function () {
      if (msg) msg.innerText = '';
      if (expMonth) expMonth.classList.remove('invalid');
      if (expYear) expYear.classList.remove('invalid');
    });
  }

  if (expYear) {
    expYear.addEventListener('change', function () {
      if (msg) msg.innerText = '';
      if (expMonth) expMonth.classList.remove('invalid');
      if (expYear) expYear.classList.remove('invalid');
    });
  }

  function validateAll() {
    clearValidation();
    var ok = true;

    if (!pmethod || !pmethod.value) {
      if (pmethod) pmethod.classList.add('invalid');
      ok = false;
    }

    if (ok && isPayOnSiteMethod()) {
      return true;
    }

    var num = cardNumber ? cardNumber.value.replace(/\s+/g, '') : '';
    if (!/^\d{16}$/.test(num)) {
      if (cardNumber) cardNumber.classList.add('invalid');
      ok = false;
    }

    if (!expMonth || !expYear || !expMonth.value || !expYear.value) {
      if (expMonth) expMonth.classList.add('invalid');
      if (expYear) expYear.classList.add('invalid');
      ok = false;
    } else {
      var mm = parseInt(expMonth.value, 10);
      var yy = parseInt(expYear.value.slice(-2), 10);

      var now = new Date();
      var thisYY = parseInt(String(now.getFullYear()).slice(-2), 10);
      var thisMM = now.getMonth() + 1;

      if (yy < thisYY || (yy === thisYY && mm <= thisMM)) {
        if (expMonth) expMonth.classList.add('invalid');
        if (expYear) expYear.classList.add('invalid');
        if (msg) {
          msg.innerText = 'Датата трябва да е в бъдещето';
          msg.classList.remove('pm-success');
        }
        ok = false;
      }
    }

    var method = (pmethod && pmethod.value) ? pmethod.value.toLowerCase() : '';
    var cvcVal = cardCvc ? cardCvc.value.replace(/\s+/g, '') : '';

    if (method === 'amex') {
      if (!/^\d{4}$/.test(cvcVal)) {
        if (cardCvc) cardCvc.classList.add('invalid');
        ok = false;
      }
    } else {
      if (!/^\d{3}$/.test(cvcVal)) {
        if (cardCvc) cardCvc.classList.add('invalid');
        ok = false;
      }
    }

    try {
      var saved = JSON.parse(localStorage.getItem('bw_saved_card'));
      if (saved && saved.cvc) {
        var enteredNumber = cardNumber ? cardNumber.value.replace(/\s+/g, '') : '';
        if (pmethod && pmethod.value === saved.method && enteredNumber === saved.number) {
          if (cardCvc && cardCvc.value !== saved.cvc) {
            cardCvc.classList.add('invalid');
            if (msg) {
              msg.innerText = 'Грешно CVC за запазената карта.';
              msg.classList.remove('pm-success');
            }
            ok = false;
          }
        }
      }
    } catch (e) {}

    return ok;
  }

  function setCardNumberFormatted(raw) {
    if (!cardNumber) return;
    var v = String(raw || '').replace(/\D/g, '').slice(0, 16);
    var groups = [];
    for (var i = 0; i < v.length; i += 4) groups.push(v.slice(i, i + 4));
    cardNumber.value = groups.join(' ');
  }

  if (cardNumber) {
    cardNumber.addEventListener('input', function () {
      setCardNumberFormatted(cardNumber.value);
    });
  }

  if (pmethod) {
    pmethod.addEventListener('change', function () {
      setCvcRules();
      updatePaymentMethodUi();
      if (!suppressResetOnMethodChange && !isPayOnSiteMethod()) {
        if (cardNumber) {
          cardNumber.value = '';
          cardNumber.readOnly = false;
          cardNumber.dataset.savedCard = '';
          cardNumber.dataset.cardId = '';
          cardNumber.placeholder = '1234 5678 9012 3456';
        }

        if (expMonth) expMonth.value = '';
        if (expYear) expYear.value = '';
        if (cardCvc) cardCvc.value = '';
        clearValidation();
      }
    });
  }

  if (cardCvc) {
    cardCvc.addEventListener('input', function () {
      cardCvc.value = cardCvc.value.replace(/\D/g, '').slice(0, cardCvc.maxLength || 4);
    });
  }

  function updateSavedUi() {
    try {
      var saved = JSON.parse(localStorage.getItem('bw_saved_card'));
      if (saved && saved.masked) {
        if (savedWrapper) {
          savedWrapper.dataset.hasSaved = 'true';
          savedWrapper.style.display = isPayOnSiteMethod() ? 'none' : 'flex';
        }
        if (savedLabel) savedLabel.innerText = 'Запазена карта: ' + saved.masked;

        if (useSavedBtn) {
          useSavedBtn.onclick = function () {
            suppressResetOnMethodChange = true;
            if (pmethod) pmethod.value = saved.method || '';
            setCvcRules();
            suppressResetOnMethodChange = false;

            setCardNumberFormatted(saved.number || '');

            if (saved.exp && expMonth && expYear) {
              var parts = saved.exp.split('/');
              if (parts.length === 2) {
                var sm = parts[0];
                var sy = parts[1];

                for (var i = 0; i < expYear.options.length; i++) {
                  var opt = expYear.options[i];
                  if (opt.value && opt.value.slice(-2) === sy) {
                    expYear.value = opt.value;
                    break;
                  }
                }

                expMonth.value = sm;
              }
            }

            if (cardCvc) cardCvc.value = '';
            clearValidation();
            if (cardCvc) cardCvc.focus();
          };
        }
      } else {
        if (savedWrapper) {
          savedWrapper.dataset.hasSaved = 'false';
          savedWrapper.style.display = 'none';
        }
      }
    } catch (e) {
      if (savedWrapper) savedWrapper.style.display = 'none';
    }
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', async function (e) {
      e.preventDefault();

      if (isPayOnSiteMethod()) {
        if (msg) {
          msg.innerText = 'При плащане на място не се запазва карта.';
          msg.classList.remove('pm-success');
        }
        return;
      }

      if (!validateAll()) {
        if (msg && !msg.innerText) {
          msg.innerText = 'Попълнете правилно полетата преди запис.';
          msg.classList.remove('pm-success');
        }
        return;
      }

      var numRaw = cardNumber.value.replace(/\s+/g, '');
      var expStr = (expMonth.value || '').padStart(2, '0') + '/' + String(expYear.value || '').slice(-2);

      var saved = {
        method: pmethod.value,
        masked: '•••• ' + numRaw.slice(-4),
        number: numRaw,
        exp: expStr,
        cvc: cardCvc.value
      };

      try {
        localStorage.setItem('bw_saved_card', JSON.stringify(saved));

        var supabase = window.sb || window.supabaseClient;
        if (supabase) {
          var authRes = await supabase.auth.getUser();
          var user = authRes && authRes.data ? authRes.data.user : null;
          if (user) {
            await supabase.from('payment_methods').insert({
              user_id: user.id,
              type: saved.method,
              last4: numRaw.slice(-4)
            });
          }
        }

        if (msg) {
          msg.innerText = 'Картата е запазена в профила.';
          msg.classList.add('pm-success');
        }
        updateSavedUi();
      } catch (err) {
        if (msg) {
          msg.innerText = 'Неуспешно записване.';
          msg.classList.remove('pm-success');
        }
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      if (!validateAll()) {
        if (msg && !msg.innerText) {
          msg.innerText = 'Моля попълнете всички полета правилно.';
          msg.classList.remove('pm-success');
        }
        return;
      }

      var selectedDeliveryAddress = null;
      try {
        selectedDeliveryAddress = await getSelectedDeliveryAddress();
      } catch (addressErr) {
        if (msg) {
          msg.innerText = addressErr.message || 'Моля попълнете адрес за доставка.';
          msg.classList.remove('pm-success');
        }
        return;
      }

      var selectedMethod = (pmethod && pmethod.value) ? pmethod.value.toLowerCase() : '';
      var isPayOnSite = selectedMethod === 'pay_on_site';

      if (msg) {
        msg.innerText = isPayOnSite
          ? 'Изпращане на поръчката за плащане на място...'
          : 'Потвърждаване на онлайн плащане с карта...';
        msg.classList.add('pm-success');
      }

      try {
        var ev = new CustomEvent('bw:order:success', {
          detail: {
            paymentMode: isPayOnSite ? 'pay_on_site' : 'online_card',
            paymentMethod: isPayOnSite ? 'pay_on_site' : 'online_card',
            cardBrand: isPayOnSite ? null : selectedMethod,
            savedCard: !isPayOnSite && !!localStorage.getItem('bw_saved_card'),
            deliveryAddress: selectedDeliveryAddress
          }
        });
        window.dispatchEvent(ev);
      } catch (e) {}

      setTimeout(function () {
        resetCardFields();
        clearValidation();
        closeModal();
      }, 900);
    });
  }

  window.addEventListener('bw:cart:cleared', function () {
    resetCardFields();
    clearValidation();
  });

  updateSavedUi();
});