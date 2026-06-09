// ============================================================
// register.js — BlazeWear Register Page
// Регистрация с имейл + парола, без OTP код.
// ============================================================
document.addEventListener("DOMContentLoaded", async () => {
  const sb = window.sb || window.supabaseClient;

  const form = document.getElementById("registerForm");
  if (!form || !sb) return;

  const emailInput = document.getElementById("regEmail");
  const passInput = document.getElementById("regPassword");
  const pass2Input = document.getElementById("regPassword2");
  const agreeTerms = document.getElementById("agreeTerms");

  const emailError = document.getElementById("regEmailError");
  const passError = document.getElementById("regPassError");
  const pass2Error = document.getElementById("regPass2Error");
  const regMessage = document.getElementById("regMessage");
  const registerBtn = document.getElementById("registerBtn");

  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session) {
      location.href = "profile.html";
      return;
    }
  } catch (_) {}

  function clearErrors() {
    if (emailError) emailError.textContent = "";
    if (passError) passError.textContent = "";
    if (pass2Error) pass2Error.textContent = "";
    if (regMessage) {
      regMessage.textContent = "";
      regMessage.className = "";
    }
  }

  function showMessage(text, type = "error") {
    if (!regMessage) return;
    regMessage.textContent = text;
    regMessage.className = type === "success" ? "auth-success" : "auth-error";
    regMessage.style.marginBottom = "10px";
  }

  function setRegisterButton(isLoading, text = "Регистрация") {
    if (!registerBtn) return;
    registerBtn.disabled = isLoading;
    registerBtn.textContent = text;
  }


  async function grantWelcomeCoupon(userId) {
    if (!userId) return;

    try {
      await sb.from("user_coupons").upsert({
        user_id: userId,
        code: "WELCOME15",
        discount_percent: 15,
        description: "Welcome отстъпка за нов профил",
        active: true
      }, {
        onConflict: "user_id,code"
      });
    } catch (couponErr) {
      console.warn("Welcome coupon was not created. Check user_coupons table:", couponErr);
    }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();

    const email = (emailInput?.value || "").trim().toLowerCase();
    const password = passInput?.value || "";
    const password2 = pass2Input?.value || "";

    if (!email) {
      if (emailError) emailError.textContent = "Въведи имейл.";
      return;
    }

    if (password.length < 6) {
      if (passError) passError.textContent = "Паролата трябва да е поне 6 символа.";
      return;
    }

    if (password !== password2) {
      if (pass2Error) pass2Error.textContent = "Паролите не съвпадат.";
      return;
    }

    if (agreeTerms && !agreeTerms.checked) {
      showMessage("Трябва да приемеш условията.");
      return;
    }

    setRegisterButton(true, "Регистрация...");

    try {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
      });

      if (error) throw error;

      await grantWelcomeCoupon(data?.user?.id);

      // Когато Confirm email е изключено, Supabase връща активна сесия веднага.
      if (data?.session) {
        showMessage("Регистрацията е успешна. Пренасочване...", "success");
        setTimeout(() => {
          location.href = "profile.html";
        }, 500);
        return;
      }

      // Ако някога пак включиш Confirm email, тук ще се покаже това съобщение.
      showMessage("Регистрацията е успешна. Провери имейла си за потвърждение.", "success");
    } catch (error) {
      console.error(error);

      const msg = (error.message || "").toLowerCase();

      if (msg.includes("already registered") || msg.includes("already been registered") || msg.includes("user already registered")) {
        if (emailError) emailError.textContent = "Този имейл вече е регистриран.";
      } else if (msg.includes("password")) {
        if (passError) passError.textContent = error.message;
      } else {
        showMessage(error.message || "Възникна грешка при регистрацията.");
      }
    } finally {
      setRegisterButton(false, "Регистрация");
    }
  });
});
