document.addEventListener("DOMContentLoaded", () => {
  const sb = window.sb || window.supabaseClient;

  const form = document.getElementById("loginForm");
  const emailInput = document.getElementById("email");
  const passInput = document.getElementById("password");
  const emailError = document.getElementById("emailError");
  const passError = document.getElementById("passwordError");
  const loginBtn = document.getElementById("loginBtn");
  const loginMessage = document.getElementById("loginMessage");
  const forgotPasswordLink = document.getElementById("forgotPasswordLink");

  const forgotModal = document.getElementById("forgotModal");
  const forgotForm = document.getElementById("forgotForm");
  const forgotEmail = document.getElementById("forgotEmail");
  const forgotEmailError = document.getElementById("forgotEmailError");
  const forgotMessage = document.getElementById("forgotMessage");
  const forgotSendBtn = document.getElementById("forgotSendBtn");
  const forgotCloseBtn = document.getElementById("forgotCloseBtn");

  function clearErrors() {
    if (emailError) emailError.textContent = "";
    if (passError) passError.textContent = "";
    if (loginMessage) {
      loginMessage.textContent = "";
      loginMessage.className = "";
    }
  }

  function showMessage(text, isSuccess = false) {
    if (!loginMessage) return;
    loginMessage.textContent = text;
    loginMessage.className = isSuccess ? "auth-success" : "auth-error";
  }

  function setLoginButton(isLoading, text = "Вход") {
    if (!loginBtn) return;
    loginBtn.disabled = isLoading;
    loginBtn.textContent = text;
  }

  function clearForgotErrors() {
    if (forgotEmailError) forgotEmailError.textContent = "";
    if (forgotMessage) {
      forgotMessage.textContent = "";
      forgotMessage.className = "";
    }
  }

  function showForgotMessage(text, isSuccess = false) {
    if (!forgotMessage) return;
    forgotMessage.textContent = text;
    forgotMessage.className = isSuccess ? "auth-success" : "auth-error";
  }

  function openForgotModal() {
    if (!forgotModal) return;
    forgotModal.classList.add("is-open");
    forgotModal.setAttribute("aria-hidden", "false");
    clearForgotErrors();
    if (forgotEmail) {
      forgotEmail.value = (emailInput?.value || "").trim();
      forgotEmail.focus();
    }
  }

  function closeForgotModal() {
    if (!forgotModal) return;
    forgotModal.classList.remove("is-open");
    forgotModal.setAttribute("aria-hidden", "true");
  }

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();

    if (!sb) {
      showMessage("Supabase не е зареден. Провери js/supabaseClient.js.");
      return;
    }

    const email = (emailInput?.value || "").trim().toLowerCase();
    const password = passInput?.value || "";

    if (!email) {
      if (emailError) emailError.textContent = "Въведи имейл.";
      return;
    }

    if (!password) {
      if (passError) passError.textContent = "Въведи парола.";
      return;
    }

    setLoginButton(true, "Влизане...");

    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });

      if (error || !data?.session) {
        if (passError) passError.textContent = "Грешен имейл или парола.";
        return;
      }

      showMessage("Успешен вход. Пренасочване...", true);
      setTimeout(() => {
        location.href = "profile.html";
      }, 400);
    } catch (error) {
      console.error(error);
      showMessage(error.message || "Възникна грешка при вход.");
    } finally {
      setLoginButton(false, "Вход");
    }
  });

  forgotPasswordLink?.addEventListener("click", (e) => {
    e.preventDefault();
    openForgotModal();
  });

  forgotCloseBtn?.addEventListener("click", closeForgotModal);

  forgotModal?.addEventListener("click", (e) => {
    const target = e.target;
    if (target?.dataset?.closeForgot === "true") closeForgotModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeForgotModal();
  });

  forgotForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearForgotErrors();

    const email = (forgotEmail?.value || "").trim().toLowerCase();

    if (!email) {
      if (forgotEmailError) forgotEmailError.textContent = "Въведи имейла си!";
      return;
    }

    if (forgotSendBtn) {
      forgotSendBtn.disabled = true;
      forgotSendBtn.textContent = "Изпращане...";
    }

    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/updatePassword.html"
    });

    if (forgotSendBtn) {
      forgotSendBtn.disabled = false;
      forgotSendBtn.textContent = "Изпрати линк";
    }

    if (error) {
      showForgotMessage("Грешка: " + error.message);
      return;
    }

    showForgotMessage("Изпратихме ти имейл за смяна на паролата!", true);
  });
});
